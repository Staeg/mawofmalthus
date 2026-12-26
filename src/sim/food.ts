import { BIG, BLOOM, CARRION, I_CORPSE, I_FRUIT, ROT, SMALL, SPARK } from './core';
import { DEFS, K } from './defs';

export interface Food { name: string; where: string; ess: number; /** Nutrition per bite at Tier 1. */ v: number; /** Bites when fully grown. */ n: number; /** Seconds to grow one bite back. */ grow: [number, number] }
export const FOODS: Food[] = [
  { name: 'Fruit', where: 'around big jungle trees', ess: BLOOM, v: 7, n: 1, grow: [55, 75] },
  { name: 'Leaf', where: 'in long hedges', ess: BLOOM, v: 2, n: 4, grow: [14, 14] },
  { name: 'Reed', where: 'along the water', ess: BLOOM, v: 6, n: 1, grow: [45, 70] },
  { name: 'Lichen', where: 'beside mountain crystals', ess: SPARK, v: 13, n: 1, grow: [90, 120] },
  { name: 'Fungus', where: 'where corpses rotted', ess: ROT, v: 11, n: 1, grow: [14, 22] },
  { name: 'Small game', where: 'harmless creatures', ess: 0, v: 0, n: 0, grow: [0, 0] },
  { name: 'Big game', where: 'dangerous creatures and rivals', ess: 0, v: 0, n: 0, grow: [0, 0] },
  { name: 'Carrion', where: 'corpses left to darken', ess: ROT, v: 0, n: 0, grow: [0, 0] },
];
/** Plants give more to bigger mouths, or a grazer could never leave Tier 3. */
export const PLANT_TIER = [1, 1, 1.6, 2.3, 2.3];
/** Seconds until a corpse counts as carrion. */
export const FRESH = 26;
/** What eating a creature of this kind counts as while it is fresh. */
export const gameOf = (kind: number) => DEFS[kind].neutral && DEFS[kind].tier <= 1 ? SMALL : BIG;
/** Kind of food an item is, or -1 for things that are not food. */
export const foodOf = (it: { t: number; kind: number }, age: number) => it.t === I_FRUIT ? it.kind : it.t === I_CORPSE ? age > FRESH ? CARRION : gameOf(it.kind) : -1;
/** How much this creature gets out of a kind of food: 1, 2 or 3. Envy bores of the last two foods it filled up on. */
export function dietMul(e: { kind: number; ate?: number }, food: number) {
  const d = DEFS[e.kind].diet; if (!d || food < 0) return 1; if (d[0] === food) return 3; if (e.kind === K.envy) return bored(e.ate ?? 0).includes(food) ? 1 : 2; return d.includes(food) ? 2 : 1;
}
/** The two foods packed in `Ent.ate`, -1 when empty. */
export const bored = (ate: number) => [ate % 9 - 1, Math.floor(ate / 9) - 1];
/** Everything this creature favours, best first. */
export const favours = (e: { kind: number; ate?: number }) => FOODS.map((_, f) => ({ f, m: dietMul(e, f) })).filter(q => q.m > 1).sort((a, b) => b.m - a.m);
