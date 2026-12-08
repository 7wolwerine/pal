/** Palette for the flower sprites, one colour per character. */
export const FLOWER_PALETTE: Readonly<Record<string, string>> = {
  d: '#8b6b3e',
  D: '#6b4f2a',
  h: '#a1785a',
  H: '#7d5a40',
  p: '#ff9ec7',
  P: '#e56fa3',
  q: '#ffc4dc',
  f: '#ffe3cc',
  F: '#f5c9a8',
  k: '#3a2a3a',
  w: '#ffffff',
  b: '#ff8fa8',
  m: '#c2456e',
  g: '#4fa34a',
  G: '#6cc35f',
};

/** The flower as it is under the glass: dry, drooping, brown. 20 x 30. */
export const DRIED_ROWS: readonly string[] = [
  '..........dddd......',
  '........dd....dd....',
  '........dd......d...',
  '........dd..HhhhH...',
  '........dd.HhHHHhH..',
  '........dd.hHHHHHh..',
  '........dd.HhHHHhH..',
  '........dd..HhhhH...',
  '........dd...Hh.....',
  '........dd..........',
  '........dd..........',
  '......DDdd..........',
  '....DDD.dd..........',
  '...DD...dd..........',
  '....D...dd..........',
  '........dd..........',
  '........dd..........',
  '........ddDD........',
  '........dd..DDD.....',
  '........dd.....DD...',
  '........dd......D...',
  '........dd..........',
  '........dd..........',
  '........dd..........',
  '........dd..........',
  '........dd..........',
  '........dd..........',
  '........dd..........',
  '........dd..........',
  '........dd..........',
];

export const BLOOM_SIZE = 27;
const STEM_H = 14;

function speckle(x: number, y: number, salt: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233 + salt * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * The bloom once something has got at it: `chew` from 0 (whole) to 1. Petals
 * lose bites and turn brown at the edges, the leaves wither, and the little
 * face goes from a smile to a worried frown.
 */
export function chewedRows(chew: number): string[] {
  const rows = bloomRows();
  if (chew <= 0) return rows;
  const c = (BLOOM_SIZE - 1) / 2;
  const grid = rows.map((row) => row.split(''));
  grid.forEach((row, y) => {
    row.forEach((ch, x) => {
      if (ch === 'p' || ch === 'P' || ch === 'q') {
        // Bites come from the edge inwards: outer petal pixels go first.
        const r = Math.hypot(x - c, y - c) / 10;
        const n = speckle(x, y, 1);
        if (n < chew * (0.05 + r * 0.4)) row[x] = '.';
        else if (speckle(x, y, 2) < chew * 0.12 * r) row[x] = 'h';
      } else if (ch === 'G' && speckle(x, y, 3) < chew * 0.9) row[x] = 'h';
    });
  });
  if (chew >= 0.3) {
    const put = (x: number, y: number, ch: string): void => {
      const row = grid[y];
      if (row && x >= 0 && x < row.length) row[x] = ch;
    };
    // The smile turns over, the brows tilt up in the middle, the blush goes.
    put(c - 1, c + 2, 'f');
    put(c + 1, c + 2, 'f');
    put(c, c + 3, 'f');
    put(c - 1, c + 3, 'm');
    put(c, c + 2, 'm');
    put(c + 1, c + 3, 'm');
    put(c - 2, c - 3, 'k');
    put(c + 2, c - 3, 'k');
    put(c - 3, c + 1, 'f');
    put(c + 3, c + 1, 'f');
  }
  return grid.map((row) => row.join(''));
}

/**
 * The flower in bloom: a ring of five petals around a pretty little face,
 * on a green stem with two leaves. 21 x 32.
 */
export function bloomRows(): string[] {
  const c = (BLOOM_SIZE - 1) / 2;
  const rows: string[][] = [];
  for (let y = 0; y < BLOOM_SIZE; y++) {
    const row: string[] = [];
    for (let x = 0; x < BLOOM_SIZE; x++) {
      const dx = x - c;
      const dy = y - c;
      const r = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      const petal = 10.7 + 2.1 * Math.cos(5 * a + Math.PI / 2);
      let ch = '.';
      if (r <= 6.9) ch = r > 5.7 && dx + dy > 2.6 ? 'F' : 'f';
      else if (r <= petal) ch = r > petal - 1.7 ? 'P' : r < 8.6 ? 'q' : 'p';
      row.push(ch);
    }
    rows.push(row);
  }
  const put = (x: number, y: number, ch: string): void => {
    const row = rows[y];
    if (row && x >= 0 && x < row.length) row[x] = ch;
  };
  // Eyes with a glint and a lash, rosy cheeks and a small smile.
  for (const ex of [c - 3, c + 3]) {
    for (let i = -1; i <= 1; i++) put(ex, c + i, 'k');
    put(ex - 1, c, 'k');
    put(ex + 1, c, 'k');
  }
  put(c - 3, c - 1, 'w');
  put(c + 3, c - 1, 'w');
  put(c - 4, c - 3, 'k');
  put(c - 3, c - 4, 'k');
  put(c + 4, c - 3, 'k');
  put(c + 3, c - 4, 'k');
  for (const bx of [c - 5, c + 5]) {
    put(bx, c + 2, 'b');
    put(bx, c + 3, 'b');
    put(bx + (bx < c ? 1 : -1), c + 3, 'b');
  }
  put(c - 2, c + 3, 'm');
  put(c - 1, c + 4, 'm');
  put(c, c + 4, 'm');
  put(c + 1, c + 4, 'm');
  put(c + 2, c + 3, 'm');
  // The stem starts right under the face, between the two lower petals...
  for (let y = c + 7; y < BLOOM_SIZE; y++) { put(c, y, 'g'); put(c + 1, y, 'g'); }
  // ...and carries on below, with a leaf on each side.
  for (let i = 0; i < STEM_H; i++) {
    const row = Array.from({ length: BLOOM_SIZE }, () => '.');
    row[c] = 'g';
    row[c + 1] = 'g';
    if (i === 3) [row[c - 4], row[c - 3], row[c - 2], row[c - 1]] = ['G', 'G', 'G', 'G'];
    if (i === 4) [row[c - 6], row[c - 5], row[c - 4], row[c - 3], row[c - 2]] = ['G', 'G', 'G', 'G', 'g'];
    if (i === 5) [row[c - 5], row[c - 4], row[c - 3]] = ['g', 'G', 'G'];
    if (i === 8) [row[c + 2], row[c + 3], row[c + 4], row[c + 5]] = ['G', 'G', 'G', 'G'];
    if (i === 9) [row[c + 3], row[c + 4], row[c + 5], row[c + 6], row[c + 7]] = ['g', 'G', 'G', 'G', 'G'];
    if (i === 10) [row[c + 3], row[c + 4], row[c + 5]] = ['G', 'G', 'g'];
    rows.push(row);
  }
  return rows.map((row) => row.join(''));
}
