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

The `/avatar-preview` page uses the production portrait renderer to preserve the exact source face, with live device speech, word-timed lip sync, natural blinks, gaze drift, and gentle hair motion. The Blender PNG shows the untouched source pose; play the 72-frame timeline to see the subtle speech-mouth demo, expression changes, blinks, and hair sway. The editable GLB remains a front-facing photo-relief, not a full 360-degree face scan.
