/**
 * Loud, repeating emergency alarm for a possible emergency during a consultation.
 *
 * Plays a square-wave siren at full gain (the browser's maximum) and vibrates where the
 * device supports it. The volume is capped by the device's own volume setting, which a
 * web page cannot override. Browsers may block sound until the user has interacted with
 * the page; a consultation is started by a click, so that is normally already granted.
 *
 * Returns a function that stops the alarm. Calling it more than once is safe.
 */
export function startEmergencyAlarm(): () => void {
  if (typeof window === 'undefined') return () => {}

  let ctx: AudioContext | null = null
  let osc: OscillatorNode | null = null
  let siren: number | undefined
  let vibrating: number | undefined
  let stopped = false

  try {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (Ctor) {
      ctx = new Ctor()
      const gain = ctx.createGain()
      gain.gain.value = 1
      osc = ctx.createOscillator()
      osc.type = 'square'
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start()
      let high = true
      const sweep = () => {
        if (!osc || !ctx) return
        osc.frequency.setValueAtTime(high ? 960 : 660, ctx.currentTime)
        high = !high
      }
      sweep()
      siren = window.setInterval(sweep, 500)
      void ctx.resume().catch(() => {})
    }
  } catch {
    // Sound blocked or unsupported: vibration and the on-screen alert still run.
  }

  const vibrate = () => {
    try {
      navigator.vibrate?.([600, 200, 600, 200, 600])
    } catch {
      /* not supported */
    }
  }
  vibrate()
  vibrating = window.setInterval(vibrate, 2400)

  return () => {
    if (stopped) return
    stopped = true
    if (siren !== undefined) window.clearInterval(siren)
    if (vibrating !== undefined) window.clearInterval(vibrating)
    try {
      osc?.stop()
    } catch {
      /* already stopped */
    }
    try {
      void ctx?.close()
    } catch {
      /* already closed */
    }
    try {
      navigator.vibrate?.(0)
    } catch {
      /* not supported */
    }
  }
}
