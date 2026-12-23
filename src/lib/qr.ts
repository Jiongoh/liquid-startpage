/**
 * Minimal zero-dependency local QR Code SVG generator (QR Version 3-L, up to 53 UTF-8 bytes).
 * Runs 100% client-side so pairing URLs never touch any third-party QR service.
 */
export function makeQrSvg(text: string): string {
  const bytes = Array.from(new TextEncoder().encode(text));
  if (bytes.length > 53) return "";

  // GF(256) exp/log tables (primitive polynomial 0x11d)
  const exp = new Uint8Array(512);
  const log = new Uint8Array(256);
  for (let x = 1, i = 0; i < 255; i++) {
    exp[i] = x;
    log[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];
  const gfMul = (a: number, b: number) => (a && b ? exp[log[a] + log[b]] : 0);

  // Byte mode (0100), 8-bit count, payload, terminator, pad to 55 data bytes
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(4, 4);
  pushBits(bytes.length, 8);
  bytes.forEach((b) => pushBits(b, 8));
  const maxBits = 55 * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);

  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    data.push(b);
  }
  const pads = [0xec, 0x11];
  for (let p = 0; data.length < 55; p++) data.push(pads[p & 1]);

  // Reed-Solomon degree 15 EC codewords (Version 3-L: 1 block, 55 data + 15 EC)
  let gen = [1];
  for (let i = 0; i < 15; i++) {
    const next = new Array<number>(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], exp[i]);
    }
    gen = next;
  }
  const rem = new Array<number>(15).fill(0);
  for (const b of data) {
    const factor = b ^ (rem.shift() ?? 0);
    rem.push(0);
    for (let j = 0; j < 15; j++) rem[j] ^= gfMul(gen[j + 1], factor);
  }
  const codewords = data.concat(rem);

  const N = 29;
  const m = Array.from({ length: N }, () => new Int8Array(N).fill(-1));
  const isFunc = Array.from({ length: N }, () => new Uint8Array(N));
  const setF = (r: number, c: number, v: boolean) => {
    m[r][c] = v ? 1 : 0;
    isFunc[r][c] = 1;
  };

  // Finder patterns + separators
  const finder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= N || c < 0 || c >= N) continue;
        const on =
          dr >= 0 &&
          dr <= 6 &&
          dc >= 0 &&
          dc <= 6 &&
          (dr === 0 ||
            dr === 6 ||
            dc === 0 ||
            dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setF(r, c, on);
      }
    }
  };
  finder(0, 0);
  finder(0, N - 7);
  finder(N - 7, 0);

  // Alignment pattern at (22, 22)
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      const d = Math.max(Math.abs(dr), Math.abs(dc));
      setF(22 + dr, 22 + dc, d !== 1);
    }
  }
  // Timing patterns
  for (let i = 8; i < N - 8; i++) {
    setF(6, i, i % 2 === 0);
    setF(i, 6, i % 2 === 0);
  }
  // Format reserve + dark module
  for (let i = 0; i <= 8; i++) {
    if (!isFunc[8][i]) setF(8, i, false);
    if (!isFunc[i][8]) setF(i, 8, false);
  }
  for (let i = N - 8; i < N; i++) {
    setF(8, i, false);
    setF(i, 8, false);
  }
  setF(N - 8, 8, true);

  // Data bits with Mask 0: (r + c) % 2 === 0
  let bitIdx = 0;
  for (let right = N - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < N; vert++) {
      const r = upward ? N - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunc[r][c]) continue;
        let bit = 0;
        if (bitIdx < codewords.length * 8) {
          bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
        }
        bitIdx++;
        m[r][c] = bit ^ ((r + c) % 2 === 0 ? 1 : 0);
      }
    }
  }

  // Format bits for EC=L (01), Mask=0 (000): 0x77c4 (MSB first)
  const fmt = 0x77c4;
  const fbit = (i: number) => (fmt >> i) & 1;
  for (let i = 0; i <= 5; i++) m[8][i] = fbit(14 - i);
  m[8][7] = fbit(8);
  m[8][8] = fbit(7);
  m[7][8] = fbit(6);
  for (let i = 0; i <= 5; i++) m[5 - i][8] = fbit(5 - i);
  for (let i = 0; i <= 7; i++) m[8][N - 1 - i] = fbit(i);
  for (let i = 0; i <= 6; i++) m[N - 1 - i][8] = fbit(14 - i);

  const quiet = 2;
  const dim = N + quiet * 2;
  let dPath = "";
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (m[r][c]) dPath += `M${c + quiet},${r + quiet}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#ffffff"/><path d="${dPath}" fill="#111111"/></svg>`;
}
