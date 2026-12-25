/**
 * Camera safety layer (opt-in, on-device, warning-only).
 *
 * Deliberately NOT included:
 * - Emotion, mood, depression or truthfulness inference. The camera notice in the
 *   app says the camera does not do these things, and no validated method exists here.
 * - Automatic calls, dispatch or alerts to third parties. A warning is shown to the
 *   user, who decides what to do.
 * - Frame upload. Detection is meant to run on the device; nothing in this module
 *   sends frames anywhere.
 *
 * No detector model ships with this module. A real detector must be validated on
 * camera data before it is connected to `evaluateFrames`.
 */

export type ObjectKind = 'knife' | 'firearm'

export interface Detection {
  kind: ObjectKind
  /** 0..1 confidence from the detector */
  confidence: number
}

/** Opt-in state. Camera must be enabled by the user AND consent must be ticked. */
export interface CameraSafetyState {
  cameraEnabled: boolean
  consentGiven: boolean
}

export const CAMERA_CONFIDENCE_THRESHOLD = 0.8
/** A detection must be seen in this many consecutive frames before a warning. */
export const CONFIRM_FRAMES = 3

export const EMERGENCY_NUMBERS = [
  { label: 'Emergency (India)', number: '112' },
  { label: 'KIRAN mental health helpline', number: '1800-599-0019' },
  { label: 'Tele-MANAS', number: '14416' },
] as const

export const WARNING_MESSAGE =
  'The camera may be showing an object that could be dangerous. If you or someone else is in danger, call 112 now. MediCare cannot call for help for you.'

/** Camera may run only when the user turned it on AND ticked consent. */
export function canRunCamera(state: CameraSafetyState): boolean {
  return state.cameraEnabled && state.consentGiven
}

/** Keep only detections at or above the threshold. */
export function confidentDetections(
  detections: readonly Detection[],
  threshold: number = CAMERA_CONFIDENCE_THRESHOLD,
): Detection[] {
  return detections.filter((d) => d.confidence >= threshold)
}

/**
 * True when the same kind was confidently detected in each of the last `required`
 * frames. `history` holds one entry per frame, newest last: the kinds seen confidently.
 */
export function confirmedOverFrames(
  history: ReadonlyArray<readonly ObjectKind[]>,
  required: number = CONFIRM_FRAMES,
): ObjectKind | null {
  if (history.length < required) return null
  const recent = history.slice(-required)
  for (const kind of ['firearm', 'knife'] as const) {
    if (recent.every((frame) => frame.includes(kind))) return kind
  }
  return null
}

export interface CameraWarning {
  show: boolean
  message: string
  numbers: ReadonlyArray<{ label: string; number: string }>
}

/** Only ever produces a warning to the user. Never an action. */
export function warningFor(confirmed: ObjectKind | null): CameraWarning {
  if (!confirmed) return { show: false, message: '', numbers: [] }
  return { show: true, message: WARNING_MESSAGE, numbers: EMERGENCY_NUMBERS }
}

/** Detector interface. The default returns nothing, so no detection runs. */
export interface ObjectDetector {
  detect(frame: ImageData): Promise<Detection[]>
}

export const NullDetector: ObjectDetector = {
  async detect() {
    return []
  },
}
