import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world';
import { DEFS, K } from '../src/sim/defs';
import { blockedAt, genMap, inWater } from '../src/sim/map';
import { Host, packBits, unpackBits } from '../src/host/host';
import { decode, encode, packInputs, unpackInputs } from '../src/host/codec';
import { PRED } from '../src/sim/actor';
import { neutralThink } from '../src/ai/neutral';
import { botThink } from '../src/ai/bot';
const bots = (seed: number, n: number) => { const w = new World(seed, true); w.think = neutralThink; w.thinkBot = botThink; for (let i = 0; i < n; i++) w.addPlayer('b', 'b' + i, 2); return w; };

describe('map', () => {
  it('gives every seed fair, open starts', () => { for (let s = 1; s < 40; s++) { const m = genMap(s); expect(m.spawns.length).toBeGreaterThanOrEqual(8); expect(new Set(m.biome).size).toBe(3); for (const p of m.spawns) { expect(blockedAt(m, p.x, p.y, .8)).toBe(false); expect(inWater(m, p.x, p.y)).toBe(false); expect(m.fruits.some(f => Math.hypot(f.x - p.x, f.y - p.y) < 13)).toBe(true); } } });
});
