/**
 * Lip-synced video doctor (Simli). While a session is ready, the server's TTS clips are sent to Simli and heard
 * through its stream. If it is not configured or drops, the existing portrait and audio path are used unchanged.
 */
import type { SimliClient } from 'simli-client'

let client: SimliClient | null = null
let generation = 0 // bumps on stop: cancels a start that is still in progress
let turn = 0 // bumps on interrupt: drops audio that is still decoding
let speaking = false
let queue: Promise<void> = Promise.resolve()

export const avatarReady = () => client !== null
export const avatarTurn = () => turn

export async function startAvatar(
  token: string,
  video: HTMLVideoElement,
  audio: HTMLAudioElement,
  onReady: (ready: boolean) => void,
) {
  stopAvatar()
  const mine = generation
  const { SimliClient, LogLevel } = await import('simli-client')
  if (mine !== generation) return
  const next = new SimliClient(token, video, audio, null, LogLevel.ERROR)
  const drop = () => {
    if (client !== next) return
    client = null
    speaking = false
    onReady(false)
  }
  next.on('speaking', () => { speaking = true })
  next.on('silent', () => { speaking = false })
  next.on('stop', drop)
  next.on('error', drop)
  await next.start()
  if (mine !== generation) { void next.stop(); return }
  client = next
  onReady(true)
}

/** Any TTS file (mp3/wav) to PCM16, 16 kHz, mono. A rate below 1 lowers pitch and speed. */
async function toPcm16(data: ArrayBuffer, rate: number): Promise<Uint8Array> {
  const decoder = new OfflineAudioContext(1, 1, Math.round(16000 / rate))
  const samples = (await decoder.decodeAudioData(data)).getChannelData(0)
  const pcm = new Int16Array(samples.length)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff
  }
  return new Uint8Array(pcm.buffer)
}

export function avatarSpeak(data: ArrayBuffer, rate = 1) {
  const mine = turn
  queue = queue
    .then(async () => {
      const pcm = await toPcm16(data, rate)
      if (mine !== turn || !client) return
      for (let i = 0; i < pcm.length; i += 6000) client.sendAudioData(pcm.slice(i, i + 6000))
    })
    .catch((error) => console.error('avatar_speak_failed', error))
}

export function interruptAvatar() {
  turn++
  speaking = false
  client?.ClearBuffer()
}

/** Run `done` once the avatar has stopped talking, so the microphone does not hear the doctor. */
export function whenAvatarSilent(done: () => void) {
  if (!client) return done()
  const mine = turn
  const started = Date.now()
  const check = () => {
    if (mine !== turn) return
    if (speaking && Date.now() - started < 5000) { setTimeout(check, 150); return }
    done()
  }
  setTimeout(check, 700)
}

export function stopAvatar() {
  generation++
  turn++
  speaking = false
  const old = client
  client = null
  void old?.stop()
}
