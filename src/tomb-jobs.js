// Everything the page can have computed off the main thread: name -> function returning plain arrays.
import * as art from './tomb-paint.js';
import * as geo from './tomb-geo.js';
import * as piece from './props-geo.js';
import * as sky from './props-bake.js';

const pack = (g) => ({ index: g.index?.array ?? null, attrs: Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, [a.array, a.itemSize]])) });
const kinds = {
  art: (name, ...a) => art[name](...a),
  geo: async (name, ...a) => pack(await geo[name](...a)),
  piece: (name, ...a) => pack(piece[name](...a)), // never indexed
  sky: (name, ...a) => sky[name](...a),
};
export const run = (kind, args) => kinds[kind](...args);
