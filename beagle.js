// The beagle sprite, shared by the field (field.js) and the dirt under it (dig.js).
const Beagle = (() => {
  // Right-facing tricolor beagle. K saddle, T tan, W white, E ear, N nose, O eye.
  // Rows 0-8 are the body; legs are added per frame below.
  const BODY = [
    ".W....................",
    ".W.............TTTT...",
    ".K............TTTTTT..",
    "..K..........ETTTTOT..",
    "..KKKKKKKKKKEETTTTTWWN",
    "..KKKKKKKKKKEETTTWWWW.",
    "..TKKKKKKKKKEEWWWW....",
    "..TTKKKKKKKTEEWW......",
    "..TTTTTTWWWWTEW.......",
    "..TTTT....WWWW........",
  ];
  const HEAD_COL = 12; // columns at or right of this (above the chest) belong to the head
  const HEAD_ROWS = 8;
  // Leg frames as [row, col, char] for the near legs: reaching, standing, gathered.
  const leg = (back, front) => [
    ...back.map(([r, c], i) => [r, c, i >= back.length - 1 ? "W" : "T"]),
    ...front.map(([r, c], i) => [r, c, i >= front.length - 2 ? "W" : "T"]),
  ];
  const LEGS = [
    leg(
      [[10, 2], [10, 3], [11, 1], [11, 2], [12, 0], [12, 1], [13, 0]],
      [[10, 12], [10, 13], [11, 13], [11, 14], [12, 14], [12, 15], [13, 15], [13, 16]],
    ),
    leg(
      [[10, 3], [10, 4], [11, 3], [11, 4], [12, 3], [12, 4], [13, 3], [13, 4]],
      [[10, 11], [10, 12], [11, 11], [11, 12], [12, 11], [12, 12], [13, 11], [13, 12]],
    ),
    leg(
      [[10, 4], [10, 5], [11, 5], [11, 6], [12, 6], [12, 7], [13, 7]],
      [[10, 10], [10, 11], [11, 9], [11, 10], [12, 8], [12, 9], [13, 7], [13, 8]],
    ),
  ];
  const legFrame = (f) => LEGS[[0, 1, 2, 1][f & 3]];
  const SPRITE_W = 22;
  const SPRITE_H = 14;

  // The cells of one pose. d needs vx, vy, stride, head and wag; C is the cell size in px.
  function cells(d, C) {
    const out = [];
    const f = Math.floor(d.stride / (C * 2.4)) & 3;
    const standing = Math.hypot(d.vx, d.vy) < 18;
    const bob = !standing && f === 2 ? -1 : 0;
    const drop = Math.round(d.head);
    const wag = Math.sin(d.wag) > 0 ? 0 : 1;
    const far = standing ? LEGS[1] : legFrame(f + 2);
    const near = standing ? LEGS[1] : legFrame(f);
    for (const [r, c, ch] of far) out.push([r + bob, c + 1, ch === "W" ? "W" : "F"]);
    for (let r = 0; r < BODY.length; r++) {
      const row = BODY[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === ".") continue;
        let rr = r + bob, cc = c;
        if (c >= HEAD_COL && r < HEAD_ROWS) rr += drop;
        if (r < 3 && c < 3) cc = c - wag; // tail
        out.push([rr, cc, ch]);
      }
    }
    for (const [r, c, ch] of near) out.push([r + bob, c, ch]);
    return out;
  }

  return { SPRITE_W, SPRITE_H, cells };
})();
