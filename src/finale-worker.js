import { JOBS } from './finale-land.js';

const buffers = (v, out = new Set()) => { if (ArrayBuffer.isView(v)) out.add(v.buffer); else if (v && typeof v === 'object') for (const k in v) buffers(v[k], out); return out; };
onmessage = async ({ data: [id, name, args] }) => { const r = await JOBS[name](...args); postMessage([id, r], [...buffers(r)]); };
