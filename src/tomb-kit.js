// Small things shared by the page and the bake worker. No imports here, so both bundles stay lean.
export const FLOOR_Y = -0.035, BRAZIERS = [[-3.56, -4.3], [3.56, -4.3]], BRAZIER_Y = 0.62, BEAM_Y = 0.62;

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const channel = globalThis.scheduler?.yield ? null : new MessageChannel(), waiting = [];
if (channel) channel.port1.onmessage = () => waiting.shift()();
const yieldNow = () => (channel ? new Promise((r) => { waiting.push(r); channel.port2.postMessage(0); }) : scheduler.yield());

const page = typeof document !== 'undefined', SLICE = 8;
let since = 0;
/** Await this inside long work: on the page it hands the thread back every few ms, in a worker it does nothing. */
export function pause() {
  if (!page || performance.now() - since < SLICE) return;
  return yieldNow().then(() => { since = performance.now(); });
}
