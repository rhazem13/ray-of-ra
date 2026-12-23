// Boards are drawn as maps. S<dir> source, M<r> mirror, F<r> fixed mirror, Y<r> splitter, O sun disc, C cobra, # pillar.
// Ids are type initial + reading order: m1, m2, y1, o1, c1, p1, s1 (fixed mirrors share the m numbering).
const TYPES = { S: 'source', M: 'mirror', F: 'mirror', Y: 'splitter', O: 'target', C: 'cobra', '#': 'pillar' };

function level(id, theme, par, name, hint, map) {
  const rows = map.trim().split('\n').map((row) => row.trim().split(/\s+/));
  const seen = {};
  const items = rows.flatMap((row, y) => row.flatMap((cell, x) => {
    if (cell === '.') return [];
    const type = TYPES[cell[0]], n = Number(cell[1]);
    const prefix = { F: 'm', '#': 'p' }[cell[0]] ?? cell[0].toLowerCase();
    seen[prefix] = (seen[prefix] ?? 0) + 1;
    const item = { id: prefix + seen[prefix], type, x, y };
    if (type === 'source') item.dir = n;
    if (type === 'mirror' || type === 'splitter') item.r = n;
    if (cell[0] === 'F') item.fixed = true;
    return [item];
  }));
  return { id, w: rows[0].length, h: rows.length, theme, par, name, ...(hint && { hint }), items };
}

export const LEVELS = [
  level(1, 'dawn', 2,
    { ar: 'أول شعاع', en: 'First Ray' },
    { ar: 'دوس على المراية عشان تلفّها، ووصّل النور لقرص الشمس.', en: 'Tap the mirror to turn it. Bring the light to the sun disc.' }, `
    #  .  .  .  #
    .  .  .  .  .
    S0 .  M1 .  #
    .  .  .  .  .
    O  .  #  .  #`),

  level(2, 'dawn', 5,
    { ar: 'لفّة حوالين الشمس', en: 'Around the Sun' }, null, `
    M4 .  .  .  M1
    .  #  .  #  .
    M0 .  O  .  .
    .  #  .  #  .
    #  .  .  .  S6`),

  level(3, 'noon', 7,
    { ar: 'سكّة بالورب', en: 'The Slanted Path' },
    { ar: 'النور بيمشي بالورب كمان، مش بس عِدِل.', en: 'Light travels on the diagonal too, not only straight.' }, `
    .  M3 .  .  #  .
    O  .  .  .  .  #
    .  S0 .  .  M3 .
    .  .  .  .  .  .
    #  .  .  .  .  M5
    .  #  .  .  M7 .`),

  level(4, 'noon', 8,
    { ar: 'الواحد بقى اتنين', en: 'One Becomes Two' },
    { ar: 'الكريستالة بتقسم الشعاع: واحد يكمّل على طول وواحد يتعكس.', en: 'The crystal splits the beam: one goes straight on, one reflects.' }, `
    O  .  .  .  .  .  #
    .  #  .  .  .  S2 .
    M5 .  .  Y3 .  .  M4
    .  #  .  .  .  M0 .
    .  .  .  O  .  .  .`),

  level(5, 'dusk', 8,
    { ar: 'إوعى الكوبرا', en: 'Mind the Cobra' },
    { ar: 'لو النور لمس الكوبرا، الباب مش هيفتح.', en: 'If light touches a cobra, the door stays shut.' }, `
    .  M3 .  M4 .  #  .
    .  .  .  .  .  .  .
    .  .  .  .  .  .  .
    M0 .  C  .  O  .  #
    .  .  .  C  .  .  .
    S0 .  M6 .  #  .  #`),

  level(6, 'dusk', 10,
    { ar: 'بين التعابين', en: 'Between the Snakes' }, null, `
    .  .  M1 .  S3 .  .
    .  .  .  .  .  .  .
    O  C  Y1 .  Y3 .  O
    .  .  .  .  .  .  .
    M3 .  .  .  .  .  #
    .  C  .  .  .  #  .
    M7 .  .  O  .  .  #`),

  level(7, 'night', 14,
    { ar: 'مرايات كدّابة', en: 'Lying Mirrors' },
    { ar: 'فيه مرايات ثابتة مش بتلف، ومش كل مراية ليها لازمة.', en: 'Some mirrors are fixed in place, and not every mirror is needed.' }, `
    .  .  #  .  M0 .  .
    .  #  .  F7 .  S1 .
    #  .  .  .  .  .  F4
    .  .  .  Y6 .  .  .
    M2 .  .  .  .  .  M6
    .  C  .  .  .  .  .
    M7 .  M2 O  M1 .  O`),

  level(8, 'night', 17,
    { ar: 'باب رع', en: 'The Gate of Ra' }, null, `
    .  .  M3 .  .  Y3 O
    .  .  .  .  C  .  .
    O  Y1 .  Y3 .  F6 #
    .  .  .  .  #  O  .
    .  .  S6 C  .  .  .
    M0 .  .  M2 .  .  M1
    .  O  .  .  .  #  .`),
];
