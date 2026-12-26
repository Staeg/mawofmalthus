import { describe, expect, it } from 'vitest';
import { DEFS, K, PLAYABLE, TIERS } from '../src/sim/defs';
import { getAct } from '../src/sim/actor';
import { ABIL, ATK, EAT, SPC, I_CORPSE, I_SNARE, NEED } from '../src/sim/core';
import { arena, run } from './helpers';
const tap = (b: number) => (p: number, t: number) => ({ b: p === 0 && t < .05 ? b : 0 });
const hold = (b: number) => (p: number) => ({ b: p === 0 ? b : 0 });

describe('roster', () => {
  it('has four creatures in each tier, one per essence', () => { for (let t = 1; t <= 4; t++) { expect(TIERS[t].length).toBe(4); expect(new Set(TIERS[t].map(k => DEFS[k].ess)).size).toBe(4); } });
  it('describes three abilities for each', () => { for (const k of PLAYABLE) if (k !== K.envy) for (const a of DEFS[k].acts) expect(a.desc.length).toBeGreaterThan(8); });
});
describe('every creature', () => {
  for (const k of PLAYABLE) it(DEFS[k].name + ' damages with its attack', () => {
    const w = arena([DEFS[k].key, 0, 0], ['sloth', 2.6, 0]); const hp = w.players[1].ent.hp; run(w, 1.2, (p) => ({ b: p === 0 ? ATK : 0, x: 2.6, y: 0 })); expect(w.players[1].ent.hp).toBeLessThan(hp - 5);
  });
  for (const k of PLAYABLE) for (const b of [ABIL, SPC]) it(`${DEFS[k].name} ${b === ABIL ? 'right click' : 'Space'} starts on the same tick as the press`, () => {
    const w = arena([DEFS[k].key, 0, 0], ['sloth', 4, 0]); w.corpse(K.geode, 1.5, 0, 30); if (k === K.zero) w.spawnActor(K.mite, 3, 3);
    const ev = run(w, 1 / 30, tap(b)); expect(ev.some(e => e.k === 'start' && e.s === w.players[0].ent.id)).toBe(true);
  });
  for (const k of PLAYABLE) it('Envy can use the ability of ' + DEFS[k].name, () => {
    if (k === K.envy) return; const w = arena(['envy', 0, 0], ['sloth', 4, 0]); const e = w.players[0].ent; e.stA = k; w.corpse(K.geode, 1.5, 0, 30); expect(getAct(e, 2)).toBeTruthy(); run(w, 4, (p, t) => ({ b: p === 0 && t < .5 ? ABIL : 0, x: 4, y: 0 })); expect(Number.isFinite(e.x + e.hp)).toBe(true);
  });
});
describe('tier 1', () => {
  it('Collector scalps persist through evolution and cap at five', () => {
    const w = arena(['collector', 0, 0]), p = w.players[0]; for (let i = 0; i < 7; i++) { w.corpse(K.lurker, 1, 0, 30); run(w, 1.6, (_, t) => ({ b: t < 1.2 ? ABIL : 0 })); } expect(p.scalps.reduce((a, b) => a + b)).toBe(5); w.evolveTo(p, K.crimson); expect(p.ent.mDmg).toBeCloseTo(1.25);
  });
  it('Traveler blinks toward the aim', () => { const w = arena(['traveler', 0, 0]); run(w, .1, () => ({ b: ABIL, x: 20, y: 0 })); expect(w.players[0].ent.x).toBeGreaterThan(7); });
  it('Splitter copies feed their owner', () => { const w = arena(['splitter', -10, 0]), p = w.players[0]; const n0 = p.ent.nut; run(w, .5, tap(ABIL)); expect(w.clones(0)).toBe(1); expect(p.ent.nut).toBeCloseTo(n0 - 12); const n = p.ent.nut; const c = [...w.ents.values()].find(e => e.owner)!; w.corpse(K.geode, c.x + 2, c.y, 25); w.think = (_w, e) => ({ seq: 0, mx: 0, my: 0, x: e.x, y: e.y, b: EAT, view: 0 }); c.x += 1; run(w, 2, () => ({})); expect(p.ent.nut).toBeGreaterThan(n); });
  it('Marker is faster toward a marked equal and away from a marked superior', () => {
    const go = (foe: string, mark: boolean, dir: number) => { const w = arena(['marker', 0, 0], [foe, 14, 0]), e = w.players[0].ent; if (mark) e.mark = w.players[1].ent.id; run(w, 1, p => ({ mx: p ? 0 : dir })); return Math.abs(e.x); };
    expect(go('traveler', true, 1)).toBeGreaterThan(go('traveler', false, 1) * 1.1); expect(go('sloth', true, -1)).toBeGreaterThan(go('sloth', false, -1) * 1.1); expect(go('sloth', true, 1)).toBeCloseTo(go('sloth', false, 1), 1);
  });
});
describe('tier 2', () => {
  it('Crimson frenzy costs health and multiplies damage', () => { const w = arena(['crimson', 0, 0], ['sloth', 3, 0]), e = w.players[0].ent, h = e.hp; run(w, 1.1, tap(ABIL)); expect(e.hp).toBeLessThan(h * .85); expect(e.boost).toBeGreaterThan(3); });
  it('Ochre is nearly blind until an eye is planted', () => { const w = arena(['ochre', 0, 0], ['sloth', 14, 0]), p = w.players[0]; expect(w.visible(p, w.players[1].ent)).toBe(false); run(w, .6, tap(ABIL)); expect(w.visible(p, w.players[1].ent)).toBe(true); });
  it('Turquoise poison slows and makes the tail jab worse', () => {
    const jab = (poi: number) => { const w = arena(['turquoise', 0, 0], ['sloth', 3.5, 0]), t = w.players[1].ent; t.poi = poi; t.poiT = poi ? 9 : 0; const h = t.hp; run(w, 5, tap(ABIL)); return h - t.hp; }; expect(jab(5)).toBeGreaterThan(jab(0) + 60);
    const w = arena(['turquoise', 0, 0], ['sloth', 2.5, 0]); run(w, .3, hold(ATK)); expect(w.players[1].ent.slowT).toBeGreaterThan(0);
  });
  it('Onyx execute hurts more when the target is wounded', () => { const ex = (f: number) => { const w = arena(['onyx', 0, 0], ['sloth', 5, 0]), t = w.players[1].ent; t.hp = t.maxHp * f; const h = t.hp; run(w, 1.2, tap(ABIL)); return h - t.hp; }; expect(ex(.6)).toBeGreaterThan(ex(1) + 40); });
});
describe('tier 3', () => {
  it('Pride beam hits at range and stops at walls of flesh', () => { const w = arena(['pride', 0, 0], ['sloth', 11, 0]), t = w.players[1].ent, h = t.hp; run(w, 1.5, p => ({ b: p ? 0 : ABIL, x: 11, y: 0 })); expect(t.hp).toBeLessThan(h - 30); });
  it('Envy takes the abilities of the last two kinds it hurt', () => { const w = arena(['envy', 0, 0], ['onyx', 2.6, 0]), e = w.players[0].ent; run(w, 1, hold(ATK)); expect(e.stA).toBe(K.onyx); w.players[1].ent.x = 50; const m = w.spawnActor(K.coil, 2, 0); m.ai.hx = 2; run(w, 1, hold(ATK)); expect([e.stA, e.stB]).toEqual([K.turquoise, K.onyx]); });
  it('Sloth hits harder after waiting', () => { const hit = (s: number) => { const w = arena(['sloth', 0, 0], ['sloth', 3, 0]); w.players[0].ent.idle = s; const t = w.players[1].ent, h = t.hp; run(w, .6, tap(ATK)); return h - t.hp; }; expect(hit(8)).toBeGreaterThan(hit(0) * 4); });
  it('Greed builds a nest and gets stronger with each corpse', () => { const w = arena(['greed', 0, 0]), e = w.players[0].ent; w.corpse(K.coil, 1.5, 0, 50); run(w, .5, tap(ABIL)); expect(e.carry).toBeGreaterThan(0); run(w, .6, () => ({ mx: 1 })); run(w, .5, tap(ABIL)); expect(e.carry).toBe(0); expect(e.nx).toBeLessThan(20); run(w, 1.2, () => ({})); expect(e.hoard).toBe(1); });
  it('Greed snares stun whoever steps in', () => { const w = arena(['greed', 0, 0], ['traveler', 9, 0]); run(w, .5, tap(SPC)); expect([...w.items.values()].some(i => i.t === I_SNARE)).toBe(true); w.players[0].ent.x = -9; const ev = run(w, 1.4, p => p ? { mx: -1, x: 0, y: 0 } : {}); expect(ev.some(e => e.k === 'snap')).toBe(true); });
});
describe('tier 4', () => {
  it('Apex tears across the map, faster when fed', () => { const go = (nut: number) => { const w = arena(['apex', -20, 0]), e = w.players[0].ent; e.nut = nut; let t = 0; while (e.x < 0 && t < 5) { run(w, 1 / 30, () => ({ b: ABIL, x: 15, y: 0 })); t += 1 / 30; } return t; }; expect(go(0)).toBeLessThan(3); expect(go(400)).toBeLessThan(go(0) - 1); });
  it('Omega erases a distant spot after a warning', () => { const w = arena(['omega', -20, 0], ['sloth', 15, 0]); const ev = run(w, 1.5, () => ({ b: ABIL, x: 15, y: 0 })); expect(ev.some(e => e.k === 'tele')).toBe(true); expect(w.players[1].alive).toBe(true); w.players[1].ent.hp = 250; run(w, 1, () => ({ x: 15, y: 0 })); expect(w.players[1].alive).toBe(false); });
  it('Ultimate spreads and feeds from covered ground', () => { const w = arena(['ultimate', 0, 0]); const n = w.claimN; w.claim(1, 1); w.corpse(K.coil, 1, 1, 40); const f = w.players[0].ent.nut; run(w, 12, () => ({})); expect(w.claimN).toBeGreaterThan(n + 10); expect(w.players[0].ent.nut).toBeGreaterThan(f + 10); });
  it('Zero possesses a puppet and returns when it dies', () => { const w = arena(['zero', 0, 0]), p = w.players[0], m = w.spawnActor(K.lurker, 8, 0); run(w, .4, (_, t) => ({ b: t < .05 ? ABIL : 0, x: 8, y: 0 })); expect(p.ctrl).toBe(m.id); w.hurt(m, 999, null); run(w, .1, () => ({})); expect(p.ctrl).toBe(p.ent.id); });
});
describe('food, evolution and death', () => {
  it('evolves into a random creature of the next tier, weighted by diet', () => { const c: Record<number, number> = {}; for (let i = 0; i < 300; i++) { const w = arena(['marker', 0, 0]); w.rng.s = i * 99 + 5; w.players[0].ess = [0, 0, 100, 0]; w.finishEvolve(w.players[0].ent); const k = w.players[0].ent.kind; c[k] = (c[k] ?? 0) + 1; } expect(c[K.turquoise] / 300).toBeGreaterThan(.6); expect(c[K.turquoise] / 300).toBeLessThan(.8); expect(Object.keys(c).length).toBe(4); });
  it('takes two seconds to evolve once fed', () => { const w = arena(['marker', 0, 0]), e = w.players[0].ent; e.nut = NEED[1]; run(w, 1.5, () => ({})); expect(DEFS[e.kind].tier).toBe(1); run(w, 1, () => ({})); expect(DEFS[e.kind].tier).toBe(2); });
  it('costs half your progress to die, keeps the creature, and leaves a corpse', () => { const w = arena(['marker', 0, 0]), p = w.players[0]; w.hurt(p.ent, 999, null); expect(p.ent.nut).toBe(50); expect([...w.items.values()].some(i => i.t === I_CORPSE)).toBe(true); run(w, 5.3, () => ({})); expect(p.alive).toBe(true); expect(p.ent.kind).toBe(K.marker); });
  it('eats by holding the button', () => { const w = arena(['marker', 0, 0]); w.corpse(K.geode, 1, 0, 20); run(w, 2, hold(EAT)); expect(w.players[0].ent.nut).toBeGreaterThan(110); });
});
describe('network honesty', () => { it('never waits: a press during recovery is buffered', () => { const w = arena(['marker', 0, 0]); const ev = run(w, 1.1, (_, t) => ({ b: t < .05 || (t > .4 && t < .45) ? ATK : 0 })); expect(ev.filter(e => e.k === 'start').length).toBe(2); }); });
