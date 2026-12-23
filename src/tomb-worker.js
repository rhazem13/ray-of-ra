import { run } from './tomb-jobs.js';

const buffers = (v, out = new Set()) => { if (ArrayBuffer.isView(v)) out.add(v.buffer); else if (v && typeof v === 'object') for (const k in v) buffers(v[k], out); return out; };
onmessage = async ({ data: [id, kind, args] }) => {
  try { const r = await run(kind, args); postMessage([id, r], [...buffers(r)]); } catch (e) { postMessage([id, null, String(e?.stack ?? e)]); }
};
