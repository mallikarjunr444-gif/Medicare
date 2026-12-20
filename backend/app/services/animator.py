import asyncio
import hashlib
import json
import logging
import os
import platform
import shutil
import sys
import tempfile
from pathlib import Path
from typing import Optional

import torch

from app.config import settings

TMPDIR = Path(tempfile.gettempdir())

logger = logging.getLogger(__name__)


class AvatarAnimator:
    """
    Avatar Animation Service.
    Supported engines (set AVATAR_ENGINE in .env):
      - musetalk   : MuseTalk V1.5 — persistent worker (models loaded once)
      - mlx        : FasterLivePortrait-MLX — persistent Apple Metal worker,
                     offline per-chunk generation (not guaranteed real-time)
      - liveavatar : Alibaba LiveAvatar — higher fidelity, 48 GB+ VRAM, and a
                     full 14B model load per turn (see _animate_liveavatar)
      - simple     : ffmpeg static image + audio, no lip-sync

    Any engine failure falls back to simple rather than failing the turn.
    """

    def __init__(self):
        self.engine = settings.AVATAR_ENGINE
        self.resolution = settings.AVATAR_RESOLUTION
        self.fps = settings.AVATAR_FPS
        if torch.cuda.is_available():
            self.device = "cuda"
        elif hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
            self.device = "mps"
        else:
            self.device = "cpu"
        self.use_float16 = self.device == "cuda"  # float16 on GPU = ~2× faster via Tensor Cores
        self._initialised = False
        self._musetalk_dir: Optional[Path] = None
        self._liveavatar_dir: Optional[Path] = None
        self._mlx_dir: Optional[Path] = None
        self._mlx_python: Optional[Path] = None

        # Persistent worker handles
        self._worker_proc: Optional[asyncio.subprocess.Process] = None
        self._worker_lock = asyncio.Lock()
        self._worker_env: dict = {}
        self._worker_stderr_path: Optional[Path] = None
        self._mlx_worker_proc: Optional[asyncio.subprocess.Process] = None
        self._mlx_worker_lock = asyncio.Lock()
        self._mlx_worker_env: dict = {}
        self._mlx_worker_stderr_path: Optional[Path] = None

        if self.device == "cuda":
            gpu_name = torch.cuda.get_device_name(0)
            vram_gb = torch.cuda.get_device_properties(0).total_memory / 1024**3
            logger.info(
                f"AvatarAnimator: engine={self.engine}, device=cuda, "
                f"face_restore={settings.FACE_RESTORE}, "
                f"({gpu_name}, {vram_gb:.1f} GB VRAM), float16={self.use_float16}"
            )
        else:
            logger.info(
                f"AvatarAnimator: engine={self.engine}, device={self.device}"
            )

    # ── initialisation ────────────────────────────────────────────────────────

    async def initialize(self):
        if self._initialised:
            return

        if self.engine == "musetalk":
            self._musetalk_dir = self._find_dir(settings.MUSETALK_PATH, "scripts/inference.py")
            if self._musetalk_dir is None:
                logger.warning(
                    "MuseTalk not found at '%s'. "
                    "Run scripts/setup_musetalk.sh to install it. "
                    "Falling back to simple animation.",
                    settings.MUSETALK_PATH,
                )
                self.engine = "simple"
            else:
                logger.info(f"MuseTalk found at: {self._musetalk_dir}")
                # Build env once
                existing = os.environ.get("PYTHONPATH", "")
                self._worker_env = os.environ.copy()
                self._worker_env["PYTHONPATH"] = str(self._musetalk_dir) + (
                    ":" + existing if existing else ""
                )
                if self.device == "mps":
                    self._worker_env["PYTORCH_ENABLE_MPS_FALLBACK"] = "1"

        elif self.engine == "mlx":
            if platform.system() != "Darwin" or platform.machine().lower() not in ("arm64", "aarch64"):
                logger.warning("FasterLivePortrait-MLX requires Apple Silicon macOS; falling back to simple animation.")
                self.engine = "simple"
            else:
                self._mlx_dir = self._find_dir(
                    settings.MLX_AVATAR_PATH,
                    "src/pipelines/gradio_live_portrait_pipeline.py",
                )
                if self._mlx_dir is None:
                    logger.warning(
                        "FasterLivePortrait-MLX was not found at '%s'. Run "
                        "scripts/setup_fasterliveportrait_mlx.sh; falling back to simple animation.",
                        settings.MLX_AVATAR_PATH,
                    )
                    self.engine = "simple"
                else:
                    if settings.MLX_AVATAR_PYTHON:
                        configured_python = Path(settings.MLX_AVATAR_PYTHON).expanduser()
                        resolved_python = (
                            configured_python if configured_python.is_file()
                            else Path(shutil.which(settings.MLX_AVATAR_PYTHON) or "")
                        )
                    else:
                        resolved_python = self._mlx_dir / ".venv" / "bin" / "python"
                    if not str(resolved_python) or not resolved_python.is_file():
                        logger.warning(
                            "FasterLivePortrait-MLX Python environment was not found at '%s'; "
                            "falling back to simple animation.",
                            resolved_python,
                        )
                        self.engine = "simple"
                    else:
                        # Preserve the venv's executable symlink: resolving it
                        # points at the base interpreter and skips the MLX
                        # virtualenv's site-packages on process startup.
                        self._mlx_python = resolved_python.absolute()
                        self._mlx_worker_env = os.environ.copy()
                        if settings.MLX_AVATAR_WEIGHTS_REVISION:
                            self._mlx_worker_env["FLIP_MLX_WEIGHTS_REVISION"] = (
                                settings.MLX_AVATAR_WEIGHTS_REVISION
                            )
                        logger.info(
                            "FasterLivePortrait-MLX ready at %s (profile=%s)",
                            self._mlx_dir,
                            settings.MLX_AVATAR_PROFILE,
                        )

        elif self.engine == "liveavatar":
            self._liveavatar_dir = self._find_dir(
                settings.LIVEAVATAR_PATH, "minimal_inference/s2v_streaming_interact.py"
            )
            if self._liveavatar_dir is None:
                logger.warning(
                    "LiveAvatar not found at '%s'. "
                    "Run scripts/setup_liveavatar.sh to install it. "
                    "Falling back to simple animation.",
                    settings.LIVEAVATAR_PATH,
                )
                self.engine = "simple"
            else:
                logger.info(f"LiveAvatar found at: {self._liveavatar_dir}")
                if self.device != "cuda":
                    logger.warning(
                        "LiveAvatar requires CUDA (48 GB+ VRAM with FP8). "
                        "Falling back to simple animation."
                    )
                    self.engine = "simple"

        elif self.engine not in ("simple", "mlx"):
            logger.warning(f"Unknown engine '{self.engine}', using simple animation.")
            self.engine = "simple"

        self._initialised = True

    def _resolve_worker_script(self, musetalk_dir: Path) -> Path:
        """
        Locate the persistent-worker script.

        `musetalk_worker.py` is OUR custom driver, not part of the upstream
        MuseTalk repo that setup_musetalk.sh clones — so a fresh clone won't
        have it under models/MuseTalk/scripts/. We ship a tracked copy at
        backend/musetalk_worker.py and prefer whichever exists, so MuseTalk
        works even if setup hasn't copied the file into the clone yet.
        The process still runs with cwd=musetalk_dir + PYTHONPATH set to the
        clone, so its `from musetalk.utils …` imports resolve regardless of
        where the script file physically lives.
        """
        in_clone = musetalk_dir / "scripts" / "musetalk_worker.py"
        if in_clone.exists():
            return in_clone
        # backend/app/services/animator.py → backend/musetalk_worker.py
        tracked = Path(__file__).resolve().parent.parent.parent / "musetalk_worker.py"
        if tracked.exists():
            logger.info(f"Using tracked MuseTalk worker at {tracked}")
            return tracked
        raise FileNotFoundError(
            f"musetalk_worker.py not found in {in_clone} or {tracked}. "
            "Re-run scripts/setup_musetalk.sh."
        )

    def _find_dir(self, config_path: str, marker_file: str) -> Optional[Path]:
        candidates = [
            Path(config_path),
            Path(__file__).resolve().parent.parent.parent / config_path,
        ]
        for p in candidates:
            if (p / marker_file).exists():
                return p.resolve()
        return None

    # ── persistent worker management ─────────────────────────────────────────

    async def _ensure_worker(self) -> asyncio.subprocess.Process:
        """Start the persistent worker if not already running."""
        if self._worker_proc is not None and self._worker_proc.returncode is None:
            return self._worker_proc

        musetalk_dir: Path = self._musetalk_dir  # type: ignore[assignment]
        worker_script = self._resolve_worker_script(musetalk_dir)

        logger.info("Starting persistent MuseTalk worker (loading models once)…")
        # stderr -> a file, NOT a pipe. The worker's model loading (tqdm progress,
        # HF "Loading weights" bars, library warnings) writes a lot of stderr
        # output; with stderr=PIPE and nobody ever draining it, the OS pipe
        # buffer (~64KB on Windows) fills up and the worker process BLOCKS on
        # its next stderr write — indefinitely, since nothing reads it. That
        # looked like "loading is just slow" but was actually a silent deadlock
        # that always ended in a timeout. File writes never block on a reader.
        self._worker_stderr_path = musetalk_dir / "worker_stderr.log"
        stderr_file = open(self._worker_stderr_path, "ab")
        proc = await asyncio.create_subprocess_exec(
            sys.executable,
            str(worker_script),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=stderr_file,
            cwd=str(musetalk_dir),
            env=self._worker_env,
        )
        stderr_file.close()  # child has its own fd now; safe to close our handle

        # Send init config — include float16 flag so worker can optimise for GPU
        init_msg = (
            json.dumps(
                {
                    "unet_model_path": str(musetalk_dir / "models" / "musetalkV15" / "unet.pth"),
                    "unet_config": str(musetalk_dir / "models" / "musetalkV15" / "musetalk.json"),
                    "whisper_dir": str(musetalk_dir / "models" / "whisper"),
                    "vae_type": str(musetalk_dir / "models" / "sd-vae"),
                    "use_float16": self.use_float16,
                    # Optional GFPGAN pass over each composited frame. The
                    # worker loads it once and degrades to plain output if the
                    # weights or the package are missing, so an unset or
                    # half-finished install costs nothing.
                    "face_restore": settings.FACE_RESTORE,
                    "face_restore_model": str(
                        Path(settings.FACE_RESTORE_MODEL)
                        if Path(settings.FACE_RESTORE_MODEL).is_absolute()
                        else musetalk_dir / settings.FACE_RESTORE_MODEL
                    ),
                }
            )
            + "\n"
        )
        proc.stdin.write(init_msg.encode())
        await proc.stdin.drain()

        # Wait for READY — GPU loads much faster (~60s) vs CPU (~5-10 min first time).
        # Bumped from 120s: cold-cache disk I/O for ~8.8GB of weights (UNet, VAE,
        # Whisper, BiSeNet) right after a fresh worker spawn was measured timing
        # out at 120s on this machine even on GPU.
        model_load_timeout = 300 if self.device == "cuda" else 600
        logger.info(f"Waiting for worker to finish loading models (timeout={model_load_timeout}s)…")
        # Upstream MuseTalk prints model-load progress to stdout before our
        # worker emits READY. Treating the first line as the handshake killed
        # every cold start before model initialization could finish.
        loop = asyncio.get_running_loop()
        deadline = loop.time() + model_load_timeout
        startup_output: list[str] = []
        try:
            while True:
                remaining = deadline - loop.time()
                if remaining <= 0:
                    raise asyncio.TimeoutError
                ready_line = await asyncio.wait_for(proc.stdout.readline(), timeout=remaining)
                if not ready_line:
                    break
                line = ready_line.decode(errors="replace").strip()
                if line.startswith("READY"):
                    break
                startup_output.append(line)
                startup_output = startup_output[-30:]
        except asyncio.TimeoutError:
            proc.kill()
            raise RuntimeError("MuseTalk worker timed out while loading models")

        if not ready_line or not ready_line.decode(errors="replace").strip().startswith("READY"):
            proc.kill()
            stderr_out = self._worker_stderr_path.read_text(errors="replace")[-4000:]
            stdout_out = "\n".join(startup_output[-15:])
            raise RuntimeError(
                f"Worker failed to start. stdout (tail):\n{stdout_out}\nstderr (tail):\n{stderr_out}"
            )

        logger.info("MuseTalk worker ready — models loaded")
        self._worker_proc = proc
        return proc

    async def _worker_infer(
        self, image_path: str, audio_path: str, output_path: str, coord_cache: Optional[str]
    ) -> str:
        """Send one job to the persistent worker and await its result."""
        async with self._worker_lock:
            proc = await self._ensure_worker()

            job = (
                json.dumps(
                    {
                        "image": str(Path(image_path).resolve()),
                        "audio": str(Path(audio_path).resolve()),
                        "output": str(Path(output_path).resolve()),
                        "coord_cache": coord_cache,
                    }
                )
                + "\n"
            )

            # If the worker died (OOM/segfault) its stdin is closed; writing
            # raises BrokenPipeError. Reset the handle so the NEXT job respawns
            # a fresh worker instead of repeatedly failing against a dead pipe.
            try:
                proc.stdin.write(job.encode())
                await proc.stdin.drain()
            except (BrokenPipeError, ConnectionResetError, OSError) as e:
                proc.kill()
                self._worker_proc = None
                raise RuntimeError(f"MuseTalk worker pipe is dead: {e}") from e

            # GPU: expect ~5-15s per sentence; CPU: up to 5 min
            infer_timeout = 60 if self.device == "cuda" else 600 if self.device == "mps" else 300
            try:
                result_line = await asyncio.wait_for(proc.stdout.readline(), timeout=infer_timeout)
            except asyncio.CancelledError:
                # The worker is a line-oriented protocol. If a turn is
                # interrupted while inference is in flight, its eventual
                # response would otherwise be consumed as the next turn's
                # result and its temporary audio may already be deleted.
                proc.kill()
                self._worker_proc = None
                raise
            except asyncio.TimeoutError:
                proc.kill()
                self._worker_proc = None
                raise RuntimeError(f"MuseTalk inference timed out after {infer_timeout}s")

            # Empty read == worker exited mid-job (EOF on stdout). Reset so the
            # next call respawns instead of erroring on a half-dead process.
            if not result_line:
                proc.kill()
                self._worker_proc = None
                raise RuntimeError("MuseTalk worker exited before returning a result")

            result = json.loads(result_line.decode().strip())
            if result["status"] != "ok":
                detail = result.get("tb") or result.get("msg", "Unknown worker error")
                logger.error("MuseTalk inference failed:\n%s", detail)
                raise RuntimeError(result.get("msg", "Unknown worker error"))

            return output_path

    def _resolve_mlx_worker_script(self) -> Path:
        """Return the tracked JSON-lines worker that adapts the isolated MLX repo."""
        worker = Path(__file__).resolve().parents[2] / "fasterliveportrait_mlx_worker.py"
        if not worker.is_file():
            raise FileNotFoundError(f"FasterLivePortrait-MLX worker is missing: {worker}")
        return worker

    async def _ensure_mlx_worker(self) -> asyncio.subprocess.Process:
        """Start one isolated MLX process and load its weights once."""
        if self._mlx_worker_proc is not None and self._mlx_worker_proc.returncode is None:
            return self._mlx_worker_proc
        if self._mlx_dir is None or self._mlx_python is None:
            raise RuntimeError("FasterLivePortrait-MLX is not configured")

        worker_script = self._resolve_mlx_worker_script()
        logger.info("Starting persistent FasterLivePortrait-MLX worker (loading MLX weights)…")
        self._mlx_worker_stderr_path = self._mlx_dir / "medicus_worker_stderr.log"
        stderr_file = open(self._mlx_worker_stderr_path, "ab")
        try:
            proc = await asyncio.create_subprocess_exec(
                str(self._mlx_python),
                str(worker_script),
                stdin=asyncio.subprocess.PIPE,
                stdout=asyncio.subprocess.PIPE,
                stderr=stderr_file,
                cwd=str(self._mlx_dir),
                env=self._mlx_worker_env,
            )
        finally:
            stderr_file.close()

        init_msg = json.dumps(
            {
                "repo_dir": str(self._mlx_dir),
                "profile": settings.MLX_AVATAR_PROFILE,
            }
        ) + "\n"
        try:
            proc.stdin.write(init_msg.encode())
            await proc.stdin.drain()
            ready_line = await asyncio.wait_for(
                proc.stdout.readline(), timeout=settings.MLX_AVATAR_STARTUP_TIMEOUT_SECS
            )
        except asyncio.CancelledError:
            proc.kill()
            await proc.wait()
            raise
        except (BrokenPipeError, ConnectionResetError, OSError, asyncio.TimeoutError) as exc:
            proc.kill()
            await proc.wait()
            detail = self._mlx_worker_stderr_path.read_text(errors="replace")[-4000:]
            raise RuntimeError(f"FasterLivePortrait-MLX worker failed to start: {exc}\n{detail}") from exc

        if not ready_line or ready_line.decode(errors="replace").strip() != "READY":
            proc.kill()
            await proc.wait()
            detail = self._mlx_worker_stderr_path.read_text(errors="replace")[-4000:]
            startup_message = ready_line.decode(errors="replace").strip() if ready_line else "worker exited"
            raise RuntimeError(
                f"FasterLivePortrait-MLX worker failed to initialize: {startup_message}\n{detail}"
            )

        self._mlx_worker_proc = proc
        logger.info("FasterLivePortrait-MLX worker ready")
        return proc

    async def _mlx_worker_infer(self, image_path: str, audio_path: str, output_path: str) -> str:
        """Submit a sentence WAV to the persistent MLX worker."""
        async with self._mlx_worker_lock:
            proc = await self._ensure_mlx_worker()
            job = json.dumps(
                {
                    "image": str(Path(image_path).resolve()),
                    "audio": str(Path(audio_path).resolve()),
                    "output": str(Path(output_path).resolve()),
                }
            ) + "\n"
            try:
                proc.stdin.write(job.encode())
                await proc.stdin.drain()
            except (BrokenPipeError, ConnectionResetError, OSError) as exc:
                proc.kill()
                await proc.wait()
                self._mlx_worker_proc = None
                raise RuntimeError(f"FasterLivePortrait-MLX worker pipe is dead: {exc}") from exc

            try:
                result_line = await asyncio.wait_for(
                    proc.stdout.readline(), timeout=settings.MLX_AVATAR_INFER_TIMEOUT_SECS
                )
            except asyncio.CancelledError:
                # The line-oriented protocol cannot safely reuse a result from
                # a cancelled turn as the next sentence's result.
                proc.kill()
                await proc.wait()
                self._mlx_worker_proc = None
                raise
            except asyncio.TimeoutError as exc:
                proc.kill()
                await proc.wait()
                self._mlx_worker_proc = None
                raise RuntimeError(
                    f"FasterLivePortrait-MLX inference timed out after "
                    f"{settings.MLX_AVATAR_INFER_TIMEOUT_SECS}s"
                ) from exc

            if not result_line:
                proc.kill()
                await proc.wait()
                self._mlx_worker_proc = None
                raise RuntimeError("FasterLivePortrait-MLX worker exited before returning a result")

            try:
                result = json.loads(result_line.decode().strip())
            except json.JSONDecodeError as exc:
                self._mlx_worker_proc = None
                if proc.returncode is None:
                    proc.kill()
                    await proc.wait()
                raise RuntimeError("FasterLivePortrait-MLX worker returned invalid JSON") from exc
            if result.get("status") != "ok":
                raise RuntimeError(result.get("msg", "FasterLivePortrait-MLX inference failed"))
            if not Path(output_path).is_file():
                raise RuntimeError(
                    f"FasterLivePortrait-MLX reported success but produced no file at {output_path}"
                )
            logger.info(
                "FasterLivePortrait-MLX chunk rendered in %ss",
                result.get("render_seconds", "unknown"),
            )
            return output_path

    async def cleanup(self) -> None:
        """Stop the optional MLX worker cleanly when the backend shuts down."""
        proc = self._mlx_worker_proc
        self._mlx_worker_proc = None
        if proc is None or proc.returncode is not None:
            return

        if proc.stdin is not None:
            proc.stdin.close()
        try:
            await asyncio.wait_for(proc.wait(), timeout=5)
        except asyncio.TimeoutError:
            proc.kill()
            await proc.wait()

    # ── public API ────────────────────────────────────────────────────────────

    async def warmup(self) -> None:
        """Load the persistent lip-sync model before accepting production traffic."""
        if not self._initialised:
            await self.initialize()

        if self.engine == "musetalk":
            await self._ensure_worker()
        elif self.engine == "mlx":
            await self._ensure_mlx_worker()
        else:
            raise RuntimeError(
                f"Avatar warmup requires a persistent lip-sync engine; got {self.engine!r}."
            )

    async def animate(
        self,
        avatar_image_path: str,
        audio_path: str,
        output_path: str,
        cache_key: Optional[str] = None,
        require_lipsync: bool = False,
    ) -> str:
        """
        Animate avatar with audio. Returns path to the generated video.
        Falls back to simple (static image + audio) on any engine failure.
        """
        if not self._initialised:
            await self.initialize()

        Path(output_path).parent.mkdir(parents=True, exist_ok=True)
        logger.info(f"Animating [{self.engine}] image={avatar_image_path} audio={audio_path}")

        if require_lipsync and self.engine not in {"musetalk", "mlx"}:
            raise RuntimeError(
                f"Synchronized animation is required, but the configured engine is {self.engine!r}."
            )

        try:
            if self.engine == "musetalk":
                return await self._animate_musetalk(avatar_image_path, audio_path, output_path)
            elif self.engine == "mlx":
                return await self._animate_mlx(avatar_image_path, audio_path, output_path)
            elif self.engine == "liveavatar":
                return await self._animate_liveavatar(avatar_image_path, audio_path, output_path)
            else:
                return await self._animate_simple(avatar_image_path, audio_path, output_path)
        except Exception as e:
            if require_lipsync:
                logger.error("Required lip-sync animation failed; refusing static fallback: %s", e)
                raise RuntimeError("Audio-driven avatar animation failed; no unsynchronized fallback was served.") from e
            logger.error(f"Animation failed ({self.engine}): {e}. Falling back to simple.")
            return await self._animate_simple(avatar_image_path, audio_path, output_path)

    async def _animate_mlx(self, avatar_path: str, audio_path: str, output_path: str) -> str:
        """Generate an audio-driven portrait clip through the isolated MLX worker."""
        Path(output_path).parent.mkdir(parents=True, exist_ok=True)
        logger.info("Animating [mlx] image=%s audio=%s", avatar_path, audio_path)
        return await self._mlx_worker_infer(avatar_path, audio_path, output_path)

    # ── MuseTalk ──────────────────────────────────────────────────────────────

    async def _animate_musetalk(
        self,
        avatar_path: str,
        audio_path: str,
        output_path: str,
    ) -> str:
        """Run MuseTalk via persistent worker (models stay loaded between calls)."""
        musetalk_dir: Path = self._musetalk_dir  # type: ignore[assignment]

        # Per-avatar face-coordinate cache (saves face-detection on repeat calls)
        avatar_id = hashlib.md5(str(Path(avatar_path).resolve()).encode(), usedforsecurity=False).hexdigest()
        coord_cache = str(musetalk_dir / "results" / "coords" / f"{avatar_id}.pkl")
        os.makedirs(os.path.dirname(coord_cache), exist_ok=True)

        await self._worker_infer(avatar_path, audio_path, output_path, coord_cache)

        logger.info(f"MuseTalk animation done: {output_path}")
        return output_path

    # ── LiveAvatar ────────────────────────────────────────────────────────────

    def _liveavatar_argv(
        self, live_dir: Path, avatar_path: str, audio_path: str, output_path: str
    ) -> list[str]:
        """
        Build the inference command.

        Split out from the runner so the argument contract can be asserted in
        tests without a GPU — this integration cannot be executed on ordinary
        hardware, so the flags being right is the only thing that can be
        checked cheaply.

        Mirrors infinite_inference_single_gpu.sh: torchrun with one process,
        --single_gpu, the DMD LoRA, and 4-step euler sampling with guidance
        off. --save_file is what makes this fit animate()'s contract; without
        it the script invents a timestamped name under ./output/ that the
        caller would then have to go hunting for.
        """
        argv = [
            "torchrun",
            "--nproc_per_node=1",
            "--standalone",
            "minimal_inference/s2v_streaming_interact.py",
            "--task",
            "s2v-14B",
            "--ckpt_dir",
            str(live_dir / settings.LIVEAVATAR_CKPT_DIR),
            "--single_gpu",
            "--image",
            str(Path(avatar_path).resolve()),
            "--audio",
            str(Path(audio_path).resolve()),
            "--save_file",
            str(Path(output_path).resolve()),
            "--size",
            settings.LIVEAVATAR_SIZE,
            "--infer_frames",
            str(settings.LIVEAVATAR_INFER_FRAMES),
            "--sample_steps",
            str(settings.LIVEAVATAR_SAMPLE_STEPS),
            "--sample_solver",
            "euler",
            "--sample_guide_scale",
            "0",
            "--load_lora",
            "--lora_path_dmd",
            settings.LIVEAVATAR_LORA,
            "--offload_model",
            "True",
        ]
        if settings.LIVEAVATAR_FP8:
            # Halves the weights; the difference between fitting on a 48 GB
            # card and needing 80 GB.
            argv.append("--fp8")
        return argv

    async def _animate_liveavatar(
        self,
        avatar_path: str,
        audio_path: str,
        output_path: str,
    ) -> str:
        """
        Run one LiveAvatar generation.

        NOT a persistent worker, unlike MuseTalk, because upstream has no such
        mode: s2v_streaming_interact.py runs once and exits, so every call pays
        a full 14B model load. That is minutes per turn, which is why this
        engine belongs on the offline Celery render path rather than the live
        WebSocket one — and why musetalk remains the default.

        Building a persistent worker for it would mean patching upstream, which
        is the maintenance debt that got SadTalker removed from this project.
        """
        live_dir: Path = self._liveavatar_dir  # type: ignore[assignment]
        argv = self._liveavatar_argv(live_dir, avatar_path, audio_path, output_path)

        logger.info(
            "LiveAvatar: starting generation (expect minutes — the 14B model "
            "loads on every invocation)"
        )
        env = os.environ.copy()
        env["PYTHONPATH"] = str(live_dir) + (
            ":" + env["PYTHONPATH"] if env.get("PYTHONPATH") else ""
        )

        # stderr to a file, not a pipe: the same deadlock that hit the MuseTalk
        # worker applies here. Model loading writes progress bars continuously,
        # and an undrained pipe buffer blocks the child indefinitely.
        stderr_path = live_dir / "liveavatar_stderr.log"
        with open(stderr_path, "ab") as stderr_file:
            proc = await asyncio.create_subprocess_exec(
                *argv,
                stdout=asyncio.subprocess.DEVNULL,
                stderr=stderr_file,
                cwd=str(live_dir),
                env=env,
            )
            try:
                await asyncio.wait_for(proc.wait(), timeout=settings.LIVEAVATAR_TIMEOUT_SECS)
            except asyncio.TimeoutError:
                proc.kill()
                await proc.wait()
                raise RuntimeError(
                    f"LiveAvatar timed out after {settings.LIVEAVATAR_TIMEOUT_SECS}s"
                )

        if proc.returncode != 0:
            tail = stderr_path.read_text(errors="replace")[-4000:]
            raise RuntimeError(f"LiveAvatar exited {proc.returncode}. stderr (tail):\n{tail}")

        # Exit code 0 is not proof of output: the script picks its own filename
        # when --save_file is not honoured as expected, and a missing file here
        # should surface as a clear error rather than a later confusing one.
        if not Path(output_path).is_file():
            raise RuntimeError(f"LiveAvatar reported success but produced no file at {output_path}")

        logger.info(f"LiveAvatar generation done: {output_path}")
        return output_path

    # ── Simple ffmpeg fallback ────────────────────────────────────────────────

    async def _animate_simple(
        self,
        avatar_path: str,
        audio_path: str,
        output_path: str,
    ) -> str:
        """Combine static image + audio with FFmpeg. No lip-sync."""
        logger.info("Using simple animation (static image + audio, no lip-sync)")

        cmd = [
            "ffmpeg",
            "-y",
            "-loop",
            "1",
            "-i",
            str(avatar_path),
            "-i",
            str(audio_path),
            "-c:v",
            "libx264",
            "-tune",
            "stillimage",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-pix_fmt",
            "yuv420p",
            "-shortest",
            "-vf",
            (
                f"fps={self.fps},"
                f"scale={self.resolution}:{self.resolution}:"
                f"force_original_aspect_ratio=decrease,"
                f"pad={self.resolution}:{self.resolution}:(ow-iw)/2:(oh-ih)/2"
            ),
            output_path,
        ]

        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await proc.communicate()

        if proc.returncode != 0:
            err = stderr.decode(errors="replace")
            logger.error(f"FFmpeg error:\n{err}")
            raise RuntimeError("Simple animation (ffmpeg) failed")

        logger.info(f"Simple animation done: {output_path}")
        return output_path

    # ── helpers ───────────────────────────────────────────────────────────────

    def generate_cache_key(self, text: str, avatar_id: str) -> str:
        return hashlib.md5(f"{avatar_id}:{text}".encode(), usedforsecurity=False).hexdigest()


# Global instance
avatar_animator = AvatarAnimator()
