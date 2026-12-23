// Bytes for the pieces' two maps: the sky they mirror and their carving. Runs in the worker, see tomb-jobs.js.
import * as THREE from 'three';
import { cvs } from './tomb-bake.js';

/** A tiny HDR tomb seen from the board: warm floor, torch-lit walls, the sun shaft above, one cool rim. */
export function env() {
  const W = 512, H = 256, data = new Uint16Array(W * H * 4), h = THREE.DataUtils.toHalfFloat, d = new THREE.Vector3(), c = [0, 0, 0];
  const lamps = [ // direction, sharpness, colour
    [[0.15, 1, 0.12], 60, [7.5, 5.0, 2.4]], [[-0.85, 0.42, 0.35], 40, [7, 3.4, 1.0]], [[0.85, 0.38, 0.45], 40, [7, 3.2, 0.9]],
    [[0.1, 0.3, 1], 14, [1.6, 0.9, 0.4]], [[-0.5, 0.35, -0.9], 10, [0.25, 0.45, 0.95]], [[0.6, 0.5, -0.8], 26, [2.6, 1.5, 0.7]],
    [[0, 0.77, -0.64], 9, [1.5, 0.86, 0.34]], // seen in flat gold tops
  ].map(([v, k, col]) => [new THREE.Vector3(...v).normalize(), k, col]);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const th = ((j + 0.5) / H - 0.5) * Math.PI, ph = ((i + 0.5) / W - 0.5) * 2 * Math.PI;
    d.set(Math.cos(ph) * Math.cos(th), Math.sin(th), Math.sin(ph) * Math.cos(th));
    const up = d.y, floor = Math.max(0, -up), hor = Math.exp(-up * up * 22);
    // what the mirrors see from the high camera is the lower half: a dark floor crossed by a bright pool with broken edges
    const el = Math.asin(up), pool = Math.exp(-(((el + 0.62) / 0.17) ** 2)) * (0.45 + 0.55 * Math.sin(ph * 3 + 0.8) ** 2);
    const a = 0.035 + 0.10 * floor + 0.09 * hor * (0.72 + 0.28 * Math.sin(ph * 14)) + 0.95 * pool;
    c[0] = a; c[1] = a * 0.62; c[2] = a * 0.31;
    if (up > 0.05) { const s = 0.05 + 0.06 * up; c[0] += s; c[1] += s * 0.8; c[2] += s * 0.75; }
    for (const [v, k, col] of lamps) { const e = Math.exp((d.dot(v) - 1) * k); c[0] += col[0] * e; c[1] += col[1] * e; c[2] += col[2] * e; }
    data.set([h(c[0]), h(c[1]), h(c[2]), h(1)], (j * W + i) * 4);
  }
  return { W, H, data };
}

/** Height map: top quarter = a strip of carved signs, lower left = the face of the sun disc. White = carved. */
export function relief(low) {
  const S = low ? 512 : 1024, k = S / 1024, cv = cvs(S, S);
  const g = cv.getContext('2d'); g.scale(k, k); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 9;
  const L = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const C = (x, y, r, a = 0, b = 7, f) => { g.beginPath(); g.arc(x, y, r, a, b); f ? g.fill() : g.stroke(); };
  const signs = [
    () => { g.beginPath(); g.ellipse(64, 78, 19, 28, 0, 0, 7); g.stroke(); L(64, 108, 64, 196); L(30, 124, 98, 124); },                                   // ankh
    () => { for (const y of [80, 120, 160]) L(18, y + 10, 34, y - 8, 50, y + 10, 66, y - 8, 82, y + 10, 98, y - 8, 112, y + 10); },                       // water
    () => { g.beginPath(); g.moveTo(14, 112); g.quadraticCurveTo(60, 66, 114, 108); g.quadraticCurveTo(62, 146, 14, 112); g.stroke(); C(62, 108, 13, 0, 7, 1); L(12, 78, 60, 58, 110, 74); L(56, 142, 44, 194); g.beginPath(); g.moveTo(66, 140); g.quadraticCurveTo(84, 200, 112, 180); g.arc(104, 172, 9, 1, 5); g.stroke(); }, // wedjat
    () => { L(40, 200, 40, 70); g.beginPath(); g.moveTo(40, 70); g.quadraticCurveTo(76, 40, 74, 110); g.quadraticCurveTo(70, 150, 40, 150); g.stroke(); L(92, 200, 92, 90); C(92, 72, 13); }, // reed
    () => { C(64, 90, 32); C(64, 90, 8, 0, 7, 1); L(20, 160, 108, 160); L(20, 186, 108, 186); },                                                         // sun
    () => { g.beginPath(); g.moveTo(24, 196); g.quadraticCurveTo(22, 110, 62, 96); g.quadraticCurveTo(48, 58, 78, 56); g.quadraticCurveTo(98, 56, 102, 74); g.lineTo(84, 82); g.quadraticCurveTo(98, 130, 60, 168); g.lineTo(24, 196); g.fill(); L(60, 168, 60, 198, 76, 198); }, // falcon
    () => { L(64, 200, 64, 60); for (const y of [70, 92, 114, 136]) L(38, y, 90, y); L(44, 200, 84, 200); },                                             // djed
    () => { g.beginPath(); g.ellipse(64, 140, 26, 36, 0, 0, 7); g.fill(); C(64, 92, 13, 0, 7, 1); C(64, 60, 12); L(38, 118, 14, 92, 26, 66); L(90, 118, 114, 92, 102, 66); L(40, 164, 18, 192); L(88, 164, 110, 192); }, // scarab
  ];
  signs.forEach((f, i) => { g.save(); g.translate(i * 128, 0); f(); g.restore(); });
  g.fillRect(0, 14, 1024, 7); g.fillRect(0, 233, 1024, 7); g.fillRect(0, 26, 1024, 3); g.fillRect(0, 226, 1024, 3);
  // sun face, 512 square at the bottom left: rosette and engraved rays
  g.translate(256, 768); g.lineWidth = 6; C(0, 0, 226); C(0, 0, 208); C(0, 0, 84); C(0, 0, 70);
  for (let i = 0; i < 24; i++) { g.save(); g.rotate(i * Math.PI / 12); g.beginPath(); g.moveTo(i % 2 ? 7 : 11, 98); g.lineTo(0, i % 2 ? 160 : 196); g.lineTo(i % 2 ? -7 : -11, 98); g.closePath(); g.fill(); g.restore(); }
  for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * Math.PI / 6); g.beginPath(); g.ellipse(0, 40, 9, 22, 0, 0, 7); g.stroke(); g.restore(); }
  // soften the carving so the bump slope is spread over several texels
  const sg = cvs(S, S).getContext('2d', { willReadFrequently: true }); sg.filter = `blur(${2.4 * k}px)`; sg.drawImage(cv, 0, 0);
  const px = sg.getImageData(0, 0, S, S).data, data = new Uint8Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) data[(S - 1 - y) * S + x] = px[(y * S + x) * 4]; // bottom row first
  return { W: S, H: S, data };
}
