export const TPS = 30, DT = 1 / TPS;
/** World radius in metres; the island is a disc. */
export const WR = 78;
// Button bits
export const ATK = 1, ABIL = 2, SPC = 4, EAT = 8;
// Action slots
export const A_NONE = 0, A_ATK = 1, A_ABIL = 2, A_SPC = 3, A_EAT = 4, A_EVO = 5;
// Essences
export const FLESH = 0, BLOOM = 1, SPARK = 2, ROT = 3;
export const ESS = ['Flesh', 'Bloom', 'Spark', 'Rot'];
export const ESS_COLOR = ['#ff5a4d', '#5dff9b', '#5cc8ff', '#d28bff'];
// Kinds of food. The first five are plants, stored in the `kind` of an I_FRUIT item
export const FRUIT = 0, LEAF = 1, REED = 2, LICHEN = 3, FUNGUS = 4, SMALL = 5, BIG = 6, CARRION = 7;
// Item types
export const I_CORPSE = 1, I_FRUIT = 2, I_SNARE = 3, I_NEST = 4, I_MUTAGEN = 5;
// Claimed-ground grid (Ultimate)
export const CN = 40, CS = 4;
/** Nutrition needed to leave each tier. */
export const NEED = [0, 420, 1800, 3900, Infinity];
export const PRED_TICKS_MAX = 7;

export interface Input { seq: number; mx: number; my: number; x: number; y: number; b: number; view: number }
export const idle = (): Input => ({ seq: 0, mx: 0, my: 0, x: 0, y: 0, b: 0, view: 0 });

export interface Ev { k: string; x: number; y: number; s?: number; t?: number; n?: number; a?: number; r?: number; d?: string; g?: 1; to?: number; loud?: number; c?: number; /** Which temperament bonus a blow had: 1 opportunist, 2 assassin. */ b?: number }

export const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export const wrap = (a: number) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const turnTo = (a: number, b: number, m: number) => a + clamp(wrap(b - a), -m, m);
export const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

export class Rng {
  s: number;
  constructor(seed: number) { this.s = (seed >>> 0) || 1; }
  next() { let t = this.s = (this.s + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(n: number) { return Math.floor(this.next() * n); }
  pick<T>(a: readonly T[]) { return a[this.int(a.length)]; }
}
const h2 = (x: number, y: number, s: number) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 974711); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
/** Value noise in 0..1. */
export function noise(x: number, y: number, s: number) {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j);
  return lerp(lerp(h2(i, j, s), h2(i + 1, j, s), u), lerp(h2(i, j + 1, s), h2(i + 1, j + 1, s), u), v);
}
