// A few workers that paint, sculpt and bake while the page stays smooth. work('geo', 'columns') -> promise of plain arrays.
import { pause } from './tomb-kit.js';

/** For the progress bar. */
export const load = { asked: 0, done: 0, onDone: null };

const queue = [], open = new Map();
let crew = null, ids = 0, dead = false, line = Promise.resolve(), closing = 0;

/** No workers (old browser, blocked, crashed): the same jobs, one after the other, in slices on this thread. */
function here(job) {
  line = line.then(async () => { const { run } = await import('./tomb-jobs.js'); await pause(); job.done(await run(job.kind, job.args)); }).catch(job.fail);
}
function giveUp() {
  if (dead) return; dead = true;
  for (const w of crew ?? []) w.terminate();
  for (const job of [...open.values(), ...queue.splice(0)]) here(job); open.clear();
}
/** Start the workers; work() does it too, but they need a moment to boot. */
export function hire() {
  if (crew || dead) return;
  if (!globalThis.Worker || !globalThis.OffscreenCanvas) { dead = true; return; }
  crew = [];
  try {
    for (let n = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2)); n--;) {
      const w = new Worker(new URL('./tomb-worker.js', import.meta.url), { type: 'module' });
      w.onerror = giveUp;
      w.onmessage = ({ data: [id, result, error] }) => { const job = open.get(id); if (!job) return; open.delete(id); if (error) here(job); else job.done(result); feed(w); };
      crew.push(w); w.idle = true;
    }
  } catch { giveUp(); }
}
function feed(w) {
  const job = queue.shift(); w.idle = !job;
  if (job) { open.set(job.id, job); w.postMessage([job.id, job.kind, job.args]); }
  else if (!open.size) { clearTimeout(closing); closing = setTimeout(() => { if (open.size || queue.length || dead) return; for (const c of crew) c.terminate(); crew = null; }, 4000); } // nothing left: give the memory back
}
export function work(kind, ...args) {
  hire();
  load.asked++;
  return new Promise((resolve, fail) => {
    const done = (r) => { load.done++; resolve(r); load.onDone?.(); };
    const job = { id: ids++, kind, args, done, fail };
    if (dead) return here(job);
    queue.push(job); const w = crew.find((c) => c.idle); if (w) feed(w);
  });
}
