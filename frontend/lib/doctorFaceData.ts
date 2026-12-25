/**
 * 68-point face landmarks for the two bundled doctor portraits, in source-image pixels.
 *
 * Inner-lip points 60-67 were then refined against the photo's own lip-contact line (darkest
 * curve between the lips), so the mouth opens exactly where the real lips meet.
 *
 * Baked once, offline, with face-api.js (@vladmandic/face-api, MIT, its bundled
 * ssd-mobilenet + 68-point landmark models) run in headless Chromium on public/doctor/*.jpg.
 * Nothing is detected at runtime, so the talking animation needs no GPU, no model download
 * and no API. Re-bake if the portrait files change.
 *
 * Index map: 0-16 jaw, 17-21 right brow, 22-26 left brow, 27-35 nose, 36-41 right eye,
 * 42-47 left eye, 48-59 outer lips, 60-67 inner lips.
 */
export interface DoctorFaceData {
  width: number
  height: number
  points: [number, number][]
}

export const DOCTOR_FACE_DATA: Record<'dr_ananya' | 'dr_arjun', DoctorFaceData> = {
  dr_ananya: {
    width: 1024,
    height: 581,
    points: [[434.0, 175.3], [441.4, 195.2], [449.9, 215.7], [458.2, 232.9], [468.5, 250.9], [481.1, 262.8], [494.9, 270.0], [511.2, 276.1], [535.5, 276.1], [556.9, 266.3], [570.8, 254.8], [581.7, 243.3], [589.0, 225.2], [592.9, 204.9], [593.3, 185.1], [593.3, 163.6], [590.6, 141.2], [438.0, 147.2], [444.9, 136.4], [456.3, 132.0], [468.4, 131.0], [479.6, 132.9], [522.8, 124.1], [533.4, 117.3], [545.5, 112.1], [559.8, 111.3], [570.9, 116.9], [505.7, 152.8], [507.8, 166.8], [509.7, 180.0], [510.7, 192.6], [503.1, 206.3], [508.6, 207.1], [515.4, 207.1], [522.4, 203.5], [528.8, 201.3], [456.3, 162.0], [462.2, 156.2], [472.9, 154.4], [484.3, 157.9], [476.5, 163.6], [465.0, 165.2], [530.8, 147.8], [539.4, 139.1], [550.8, 137.1], [559.4, 140.7], [552.3, 147.0], [540.6, 148.5], [496.1, 238.7], [503.3, 230.7], [512.2, 224.3], [518.4, 224.3], [524.8, 221.3], [538.2, 224.9], [551.0, 228.0], [541.9, 236.3], [533.1, 241.8], [523.8, 244.7], [515.5, 245.5], [505.7, 244.2], [497.8, 241.3], [510.3, 237.1], [522.8, 234.4], [535.3, 232.8], [547.8, 232.7], [535.3, 233.8], [522.8, 235.4], [510.3, 238.1]],
  },
  dr_arjun: {
    width: 1528,
    height: 1029,
    points: [[654.3, 277.5], [667.7, 306.6], [683.8, 335.6], [698.2, 359.2], [717.5, 384.3], [740.2, 400.3], [763.7, 409.2], [791.0, 417.4], [829.5, 415.1], [861.3, 393.8], [878.8, 371.3], [892.1, 349.6], [899.2, 319.3], [899.6, 288.5], [896.5, 260.1], [890.7, 229.3], [882.6, 197.0], [661.3, 237.0], [669.7, 220.3], [686.0, 211.3], [703.5, 206.8], [719.4, 207.8], [779.5, 188.4], [793.5, 177.7], [809.3, 169.5], [829.7, 166.8], [846.9, 172.3], [761.9, 235.3], [768.9, 258.8], [775.5, 280.7], [780.1, 300.3], [769.0, 316.5], [777.8, 317.7], [788.2, 316.6], [798.6, 309.4], [806.3, 304.2], [692.7, 254.0], [700.5, 244.6], [715.1, 240.1], [731.3, 243.7], [721.7, 253.1], [705.6, 257.0], [794.4, 221.7], [805.5, 208.5], [820.9, 204.2], [833.6, 206.7], [824.4, 217.4], [808.4, 221.0], [761.9, 359.1], [773.3, 350.6], [787.3, 341.4], [796.6, 340.3], [805.0, 335.0], [825.8, 334.5], [845.6, 331.0], [832.5, 346.9], [820.9, 357.4], [807.7, 363.3], [794.9, 366.0], [779.8, 365.9], [764.1, 358.8], [783.4, 354.7], [802.7, 349.0], [821.9, 341.2], [841.2, 331.9], [821.9, 342.2], [802.7, 350.0], [783.4, 355.7]],
  },
}

/**
 * Hair that can sway, in source-image pixels of the bundled portraits. Only Dr. Ananya has loose
 * shoulder-length hair; Dr. Arjun's short hair stays still. Re-measure if the photo changes.
 */
export const DOCTOR_HAIR: Partial<Record<'dr_ananya' | 'dr_arjun', import('./portraitWarp').HairSwayRegion>> = {
  dr_ananya: { top: 85, full: 240, fadeFrom: 295, bottom: 345, leftOuter: 372, rightOuter: 655, neckL: 472, neckR: 580, amplitude: 11.5 },
}
