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
  it('closes the maw on a match nobody finishes', () => { const w = bots(4, 2); w.tick = 961 * 30; for (let i = 0; i < 30 * 30 && !w.over; i++) w.step(); expect(w.maw).toBeLessThan(75); });
});
