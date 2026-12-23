# Ray of Ra | شعاع رع

A puzzle game in an Egyptian tomb. A shaft of sunlight falls through the ceiling. Turn the bronze mirrors, lead the light to every sun disc and keep it off the cobras, and the stone door opens.

**Play: https://rhazem13.github.io/ray-of-ra/**

لعبة ألغاز جوه مقبرة فرعونية. لفّ المرايات البرونز، ووصّل نور الشمس لكل الأقراص، وابعد عن الكوبرا، يفتح لك باب الحجر.

This is my own project, a prototype. It runs in the browser, on phones and desktops, in Arabic and English.

## How it is made

- three.js for the 3D, plain JavaScript modules and Vite. No game engine.
- The tomb, the props, the textures and the desert at the end are all modelled and painted in code. There are no downloaded models or images.
- The beam is a small 2D ray tracer (`src/logic.js`), so the light sweeps smoothly while a mirror turns. The same file has a solver that proves the fewest turns for every level.
- The score is composed and rendered by a Python program (`tools/music`). Every instrument is synthesised, with no samples. The sound effects are made live with WebAudio.

## Run it

```bash
npm ci
npm run dev
npm test
npm run build    # static files in dist/
```

## Credits

[three.js](https://github.com/mrdoob/three.js) (MIT). Fonts: El Messiri, Reem Kufi and Della Respira, under the SIL Open Font License 1.1.

Code, design and music © 2026 Hazem Ragab.
