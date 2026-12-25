import { describe, expect, it } from 'vitest'
import {
  CAMERA_CONFIDENCE_THRESHOLD,
  EMERGENCY_NUMBERS,
  canRunCamera,
  confidentDetections,
  confirmedOverFrames,
  warningFor,
} from '../../../frontend/lib/cameraSafety'

describe('camera opt-in', () => {
  it('requires both the camera switch and consent', () => {
    expect(canRunCamera({ cameraEnabled: false, consentGiven: false })).toBe(false)
    expect(canRunCamera({ cameraEnabled: true, consentGiven: false })).toBe(false)
    expect(canRunCamera({ cameraEnabled: false, consentGiven: true })).toBe(false)
    expect(canRunCamera({ cameraEnabled: true, consentGiven: true })).toBe(true)
  })
})

describe('confidence threshold', () => {
  it('drops detections below the threshold', () => {
    const out = confidentDetections([
      { kind: 'knife', confidence: CAMERA_CONFIDENCE_THRESHOLD - 0.01 },
      { kind: 'firearm', confidence: CAMERA_CONFIDENCE_THRESHOLD },
    ])
    expect(out).toEqual([{ kind: 'firearm', confidence: CAMERA_CONFIDENCE_THRESHOLD }])
  })
})

describe('frame confirmation', () => {
  it('needs the same object in consecutive frames', () => {
    expect(confirmedOverFrames([['knife'], ['knife'], ['knife']])).toBe('knife')
    expect(confirmedOverFrames([['knife'], [], ['knife']])).toBeNull()
    expect(confirmedOverFrames([['knife'], ['knife']])).toBeNull()
  })
})

describe('warnings', () => {
  it('shows nothing when nothing is confirmed', () => {
    expect(warningFor(null).show).toBe(false)
  })

  it('shows the emergency numbers and never takes an action', () => {
    const w = warningFor('firearm')
    expect(w.show).toBe(true)
    expect(w.message).toContain('112')
    expect(w.numbers).toEqual(EMERGENCY_NUMBERS)
  })
})
