# Dr. Ananya Blender avatar

The Blender source scene is [`dr_ananya_avatar.blend`](./dr_ananya_avatar.blend). The web-ready GLB is [`frontend/public/avatars/dr_ananya.glb`](../../frontend/public/avatars/dr_ananya.glb), and a rendered preview is [`dr_ananya_avatar_preview.png`](./dr_ananya_avatar_preview.png).

## Rebuild

From the repository root, run:

```sh
blender --background --python scripts/build_dr_ananya_blender_avatar.py
```

The scene uses the existing Dr. Ananya portrait as the identity texture and adds shallow relief with these GLB morph targets:

- `Smile`, `Brow_Raise`, `Mouth_Open`
- `Blink_L`, `Blink_R`
- `Gaze_Left`, `Gaze_Right`
- `Hair_Sway_L`, `Hair_Sway_R`

The `/avatar-preview` page loads the GLB through `DoctorCanvas3D` and lets you preview listening, thinking, speaking, and attentive poses. This photo-relief keeps the original likeness from the front; it is not a full 360-degree face scan.
