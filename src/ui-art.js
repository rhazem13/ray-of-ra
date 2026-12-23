// The three moving pictures of "how to play". Drawn for a 200 x 200 round-topped tablet; the motion is in style.css (.art).
// With motion reduced they stand still in the state drawn here: the solved one.
const beam = (len) => `<path d="M0 0H${len}" stroke="#ffb84a" stroke-width="13" opacity=".3"/><path d="M0 0H${len}" stroke="#ffd884" stroke-width="5.500"/><path d="M0 0H${len}" stroke="#fff6dc" stroke-width="2.200"/>`;
const at = (x, y, inner) => `<g transform="translate(${x} ${y})">${inner}</g>`;
const ticks = (r1, r2) => Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8; return `M${(r1 * Math.cos(a)).toFixed(1)} ${(r1 * Math.sin(a)).toFixed(1)}L${(r2 * Math.cos(a)).toFixed(1)} ${(r2 * Math.sin(a)).toFixed(1)}`; }).join('');

const floor = '<path d="M0 0H200V200H0Z" fill="#150d07"/><path d="M0 40H200M0 80H200M0 120H200M0 160H200M20 0V200M60 0V200M100 0V200M140 0V200M180 0V200" stroke="#c8913a" stroke-width=".8" opacity=".22"/>';
const base = `<circle r="27" fill="#2b1b0d" stroke="#c8913a" stroke-width="2"/><path d="${ticks(21, 25)}" stroke="#c8913a" stroke-width="1.300"/>`;
const mirror = (cls, deg) => `${base}<g class="${cls}" style="transform:rotate(${deg}deg)"><ellipse rx="35" ry="7.500" fill="#d9962f" stroke="#5b3510" stroke-width="1.600"/><ellipse cy="-1" rx="30" ry="4.200" fill="#ffe9b4"/><path d="M-22 -2.500Q0 -5 16 -3" stroke="#fff" stroke-width="1.600" stroke-linecap="round"/></g>`;

const feathers = (s) => [0, 1, 2, 3].map((i) => `<path d="M${s * 10} ${i * 2 - 3}Q${s * (30 - i * 3)} ${-13 + i * 8} ${s * (38 - i * 5)} ${-9 + i * 8}Q${s * (28 - i * 3)} ${0 + i * 6} ${s * 9} ${4 + i * 2}Z" fill="${['#8a3a22', '#1f5a52', '#8a3a22', '#1f5a52'][i]}" stroke="#d9a24b" stroke-width="1"/>`).join('');
const sun = (cls) => `${feathers(1)}${feathers(-1)}<circle r="15" fill="#0b0704" stroke="#c8913a" stroke-width="2.200"/><g class="${cls}"><circle r="30" fill="#ffb84a" opacity=".25"/><circle r="14.500" fill="#ffcf6e"/><circle r="8" cy="-2" fill="#fff1c4"/></g>`;

const hood = 'M0 -32C10 -33 15 -28 20 -19C29 -6 26 9 14 19C9 24 8 30 9 40H-9C-8 30 -9 24 -14 19C-26 9 -29 -6 -20 -19C-15 -28 -10 -33 0 -32Z';
const cobra = `<path d="M22 44C36 44 40 36 34 29" stroke="#c8913a" stroke-width="8" stroke-linecap="round"/><path d="M22 44C36 44 40 36 34 29" stroke="#1f4a45" stroke-width="4.500" stroke-linecap="round"/>
  <g fill="#1f4a45" stroke="#c8913a" stroke-width="1.800"><ellipse cy="47" rx="29" ry="8.500"/><ellipse cy="40" rx="20" ry="7"/><path d="${hood}"/></g>
  <path d="M-9 -6H9L11 0H-11ZM-11 3H11L9 9H-9ZM-8 12H8L6 18H-6ZM-5.500 21H5.500V26H-5.500ZM-5.500 29H5.500V34H-5.500Z" fill="#c98f35"/>
  <path d="M-16 -13Q-22 -2 -15 8M16 -13Q22 -2 15 8" stroke="#8a3a22" stroke-width="4.500" stroke-linecap="round"/>
  <path d="M0 -20V-11M0 -11L-3.500 -6M0 -11L3.500 -6" stroke="#e0602f" stroke-width="1.800"/>
  <path d="M-10 -33C-11 -43 -6 -49 0 -49C6 -49 11 -43 10 -33C8 -25 4 -20 0 -19C-4 -20 -8 -25 -10 -33Z" fill="#2f6f65" stroke="#e2a544" stroke-width="1.800"/>
  <path d="M-7 -37L-2.500 -34M7 -37L2.500 -34" stroke="#ffcf6e" stroke-width="2.800" stroke-linecap="round"/>`;

const door = `<path d="M-31 -34H31V40H-31Z" fill="#2b1b0d" stroke="#c8913a" stroke-width="2"/><path d="M-36 -48H36L31 -34H-31Z" fill="#1f4a45" stroke="#c8913a" stroke-width="2"/><path d="M-22 -47L-20 -35M-11 -47L-10 -35M0 -47V-35M11 -47L10 -35M22 -47L20 -35" stroke="#c8913a" stroke-width="1.200"/>
  <path d="M-20 -24H20V40H-20Z" fill="#ffe3a0"/><g class="spill"><path d="M-20 40H20L34 58H-34Z" fill="#ffc764" opacity=".4"/><path d="M-31 -34H31V40H-31Z" stroke="#ffe3a0" stroke-width="3"/></g>
  <svg x="-20" y="-24" width="40" height="64" viewBox="-20 -24 40 64" style="overflow:hidden"><g class="leaf"><path d="M-20 -24H20V40H-20Z" fill="#6b3a1c" stroke="#c8913a" stroke-width="2"/><circle cy="6" r="9" fill="#8a3a22" stroke="#d9a24b" stroke-width="1.600"/><path d="M0 -20V-5M0 17V38M-18 6H-11M18 6H11" stroke="#d9a24b" stroke-width="1.300"/></g></svg>`;

const hand = '<path d="M-6 3C-6 -4 6 -4 6 3V26C10 23 15 24 15.500 29C20 27 24 30 24 34C28 34 31 37 31 42V54C31 68 24 78 12 78H4C-5 78 -10 72 -14 63L-22 46C-24 41 -18 37 -14 41L-6 49Z" fill="#e8d3a4" stroke="#2a1705" stroke-width="2.600"/><path d="M6 26V38M15.500 29V40M24 34V42" stroke="#2a1705" stroke-width="2"/>';

const art = (label, inner) => `<svg viewBox="0 0 200 200" class="${label}" aria-hidden="true">${floor}${inner}</svg>`;

export const howArt = [
  art('turn', at(0, 104, beam(100)) + at(100, 104, `<g class="t-beam" style="transform:rotate(-90deg)">${beam(150)}</g>`)
    + at(100, 104, `<g transform="scale(1.250)">${mirror('t-mirror', -45)}</g><circle class="t-ring" r="26" stroke="#ffe3a0" stroke-width="3"/><g class="t-arc"><g transform="translate(0 21)"><g class="t-up"><g class="t-hand"><g transform="scale(.7)">${hand}</g></g></g></g></g>`)),
  art('light', at(0, 152, `<g class="l-in">${beam(150)}</g>`) + at(56, 152, `<g transform="rotate(-90)"><g class="l-up">${beam(84)}</g></g>`)
    + at(140, 84, door) + at(56, 70, sun('l-a')) + at(150, 152, sun('l-b'))
    + at(56, 152, `${base}<path d="M0 -17L12 0L0 17L-12 0Z" transform="rotate(-45)scale(1.300)" fill="#bfe3d6" stroke="#4f9a8c" stroke-width="1.500"/><path d="M0 -17V17M-12 0H12" transform="rotate(-45)scale(1.300)" stroke="#4f9a8c" stroke-width="1"/>`)),
  art('guard', at(0, 128, beam(72)) + at(72, 128, `<g class="g-beam" style="transform:rotate(-90deg)">${beam(80)}</g>`)
    + at(72, 52, sun('g-sun')) + at(141, 64, `<g class="g-snake">${cobra}<g class="g-red"><circle r="54" fill="#ff4a1f" opacity=".26"/><path d="${hood}" fill="#c2331a" opacity=".55"/><path d="${hood}" stroke="#ff7a45" stroke-width="3"/><path d="M-7 -37L-2.500 -34M7 -37L2.500 -34" stroke="#fff" stroke-width="3.600" stroke-linecap="round"/></g></g>`)
    + at(72, 128, mirror('g-mirror', -45))),
];
