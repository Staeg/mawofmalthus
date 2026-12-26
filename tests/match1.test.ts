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

describe('match', () => {
  it('is identical for the same seed', () => { const h = (w: World) => { for (let i = 0; i < 1200; i++) w.step(); return [...w.ents.values()].map(e => e.x.toFixed(4) + e.hp.toFixed(3)).join(); }; expect(h(bots(3, 4))).toBe(h(bots(3, 4))); });
});
