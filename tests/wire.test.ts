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

describe('wire', () => {
  it('round-trips a snapshot and never leaks hidden creatures', () => {
    const w = bots(3, 6); for (let i = 0; i < 300; i++) w.step(); const p = w.players[0], s = decode(encode(w, p)); expect(s.tick).toBe(w.tick); expect(s.own![0]).toBeCloseTo(p.ent.x, 3); expect(s.own!.length).toBe(PRED.length);
    for (const e of s.ents) expect(w.visible(p, w.ents.get(e.id)!)).toBe(true); expect(s.ents.length).toBeLessThan(w.ents.size - 1);
  });
  it('round-trips inputs and claimed ground', () => { const i = { seq: 9, mx: .5, my: -1, x: 12.5, y: -40, b: 5, view: 77 }; const o = unpackInputs(packInputs([i]))[0]; expect(o.x).toBeCloseTo(12.5); expect(o.b).toBe(5); expect(o.mx).toBeCloseTo(.5); const a = new Uint8Array(1600).map((_, i) => i % 3 ? 0 : 1); expect(unpackBits(packBits(a), 1600)).toEqual(a); });
  it('survives garbage packets and a player leaving and returning', () => { const h = new Host({ seed: 2, mode: 'match', seats: [{ name: 'a', uid: 'a', bot: 0 }, { name: 'b', uid: 'b', bot: 0 }] }, { snap() { }, events() { }, meta() { } }); h.input(0, new ArrayBuffer(3)); h.input(1, new Uint8Array(200).fill(255).buffer); for (let i = 0; i < 30; i++) h.step(); h.leave(1); const x = h.w.players[1].ent.x; for (let i = 0; i < 90; i++) h.step(); expect(h.w.players[1].ent.x).not.toBe(x); h.rejoin(1); h.step(); expect(h.w.players[1].gone).toBe(false); });
});
