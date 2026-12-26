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
  it('ends with exactly one winner and permanent death in the finale', () => { const w = bots(8, 6); let respawned = 0; while (!w.over && w.time < 1500) { const out = w.players.filter(p => p.out); w.step(); w.events.length = 0; if (out.some(p => p.alive)) respawned++; } expect(w.over).toBe(true); expect(respawned).toBe(0); expect(w.players.filter(p => !p.out).length).toBeLessThanOrEqual(1); expect(new Set(w.players.map(p => p.place)).size).toBe(6); });
});
