# Setu mascot kit

Setu is HaatSetu's mascot: an orange weaver bird in a scarf of woven grass. Weaver birds weave their own nests, and *setu* means bridge: a small maker who links the haat to every market.

**Start here:** open `preview.html` in Chrome or Edge. It works offline and plays every motion and face.

## What's inside

| Folder or file | What it is | Use it for |
| --- | --- | --- |
| `motion/webm/` | 11 motion loops, 512 px, transparent, about 130 KB each | **The app on Android and Chrome. Start with these.** |
| `motion/webp/` | The same loops, 400 px, transparent, about 1 MB each | iPhone and Safari, which show transparent WebM on black |
| `expressions/webp/`, `expressions/png/` | 14 still faces, 512 px and 1024 px | Empty states, cards, stickers |
| `avatars/` | 5 head shots, plain and in a round badge | Chat avatar, profile, small sizes |
| `3d/setu.glb` | The rigged 3D model, 11 motions and 14 faces | New motion, 3D scenes |
| `code/Setu.tsx` | React component, no extra packages | The web app |
| `code/setu-player.js` | Plays the 3D file; needs `three` | Only if Setu must be live 3D |
| `hero/`, `turnaround/`, `setu-*-sheet.png` | Large picture, five angles, overview sheets | Posters, slides, reference |
| `mascot.json` | Every file with its length and loop setting | Loading files from code |

The `source/` folder next to this one holds the code that builds all of this.

## Put Setu in the app

1. Copy `motion` to `web/public/mascot/motion`, and `expressions/webp` to `web/public/mascot/expressions/webp`.
2. Copy `code/Setu.tsx` to `web/src/components/`.
3. Use it:

```tsx
<Setu state="listening" size={200} />
```

The component picks WebM or WebP by itself. If the phone asks for reduced motion, it shows a still face instead.

## Which motion goes where

| Moment in the app | `state` |
| --- | --- |
| Waiting on a screen | `idle` |
| Welcome, first sign-in | `wave` (plays once) |
| The mic is on | `listening` |
| Working on the price, photo or story | `thinking` |
| Reading a question aloud | `talking` |
| Piece published, first order | `celebrate` |
| Craft Passport ready | `proud` |
| Something failed, please try again | `sorry` |
| Offline, or nothing here yet | `sleeping` |
| Pointing at the next step | `point` (points to the viewer's right) |
| Short loading moment | `hop` |

`wave` stops on its last frame. Change `state` to `idle` after 2.4 seconds.

## The 3D file

- Standard glTF binary. Up is +Y, Setu faces +Z, feet are at 0, height is about 3.3 units.
- Motions are named `idle`, `wave` and so on. Held faces are `face_happy`, `face_sorry` and so on.
- Each clip sets the whole body, so play one at a time and cross-fade for about 0.18 seconds.
- Parts are separate, named nodes, not a skinned mesh. You can turn them from code:

| Node | Moves |
| --- | --- |
| `Root`, `Body` | Jump and turn; lean, squash and stretch |
| `Head`, `Tuft`, `Tail`, `ScarfTail` | Tilt and follow-through |
| `Wing_L`, `Wing_R`, `Foot_L`, `Foot_R` | Limbs. L and R are Setu's own left and right |
| `Pupil_L`, `Pupil_R` | Where Setu looks |
| `Jaw` | Opens the beak. Use rotation X from 0 to 0.6 for lip sync |
| `Brow_*`, `Lid_*`, `Blush_*`, `Eye_*_Happy`, `Eye_*_Star`, `Fx_*` | Shown at scale 1, hidden at scale 0.0001 |

Tone mapping changes the colours. In three.js use `NoToneMapping`, as `setu-player.js` does.

## Add or change a motion

Everything is numbers in `source/src/poses.js`. You need Node, Chrome, Python with Pillow, and ffmpeg. Blender is not needed. Keep `source` and `setu-mascot-kit` side by side, then in `source` run:

```
npm install
node build-glb.mjs
node render-kit.mjs stills
node render-kit.mjs clips idle wave listening thinking talking celebrate proud sorry sleeping point hop
node build-preview.mjs
python package.py
```

A new motion also needs its name and length added to `CL` in `package.py`.

## Colours

| Part | Hex |
| --- | --- |
| Body, wings, feet | `#F27A1F` |
| Cap and tuft | `#FBB52B` |
| Mask | `#6B3826` |
| Belly | `#FFEBD0` |
| Beak | `#C2540A` |
| Scarf | `#D9B06A` |

These are the paint colours. They look lighter or darker in the pictures because of the lighting.

## Keep Setu looking like Setu

- Always keep the scarf, the mask and the three-feather tuft.
- Don't stretch, recolour or flip Setu. The scarf tail hangs on the viewer's right.
- Below about 64 px, use a round avatar instead of the full body.
- The pictures include a soft ground shadow, except the avatars.
