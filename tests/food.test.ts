import { describe, expect, it } from 'vitest';
import { DEFS, K, PLAYABLE } from '../src/sim/defs';
import { World } from '../src/sim/world';
import { FOODS, dietMul, favours } from '../src/sim/food';
import { ATK, BIG, CARRION, EAT, FRUIT, FUNGUS, I_CORPSE, I_FRUIT, LEAF, LICHEN, REED, SMALL } from '../src/sim/core';
import { neutralThink } from '../src/ai/neutral';
import { arena, run } from './helpers';
const eat = (p: number) => ({ b: p === 0 ? EAT : 0 });
const wild = (w: World, kind: number, x: number, y: number) => { w.think = neutralThink; const e = w.spawnActor(kind, x, y); e.ai = { hx: x, hy: y, pack: e.id }; return e; };

describe('diets', () => {
  it('give every creature below Tier 4 a favourite and a temperament', () => { for (const k of PLAYABLE) { const d = DEFS[k]; expect(!!d.diet, d.name).toBe(d.tier < 4); expect(!!d.temper).toBe(d.tier < 4); if (d.tier < 4) expect(dietMul({ kind: k }, d.diet![0])).toBe(3); } });
  it('overlap without repeating', () => { const s = PLAYABLE.filter(k => DEFS[k].diet).map(k => DEFS[k].diet!.join()); expect(new Set(s).size).toBe(s.length); for (let f = 0; f < 8; f++) expect(PLAYABLE.some(k => favours({ kind: k }).some(q => q.f === f)), FOODS[f].name).toBe(true); });
  it('multiply growth but not essence', () => {
    const go = (kind: string, f: number) => { const w = arena([kind, 0, 0]); w.players[0].ent.nut = 0; w.plant(f, .5, 0); run(w, 1, eat); const p = w.players[0]; return { nut: p.ent.nut, ess: p.ess.reduce((a, b) => a + b, 0) }; };
    const a = go('splitter', LEAF), b = go('traveler', LEAF); expect(a.nut / b.nut).toBeCloseTo(3, 1); expect(a.ess).toBeCloseTo(b.ess, 1);
  });
  it('make Envy tire of what it just filled up on', () => { const w = arena(['envy', 0, 0]), e = w.players[0].ent; expect(dietMul(e, LICHEN)).toBe(2); for (let i = 0; i < 3; i++) { w.plant(LICHEN, .5, 0); run(w, .8, eat); } expect(dietMul(e, LICHEN)).toBe(1); expect(dietMul(e, BIG)).toBe(3); expect(dietMul(e, REED)).toBe(2); });
  it('treat small game, big game and carrion as different foods', () => { const w = arena(['onyx', 0, 0]), e = w.players[0].ent; expect(w.worth(e, w.corpse(K.hind, 9, 0, 20))).toBe(dietMul(e, SMALL)); const c = w.corpse(K.coil, 9, 0, 20); expect(w.worth(e, c)).toBe(dietMul(e, BIG)); c.born = -9000; expect(w.worth(e, c)).toBe(dietMul(e, CARRION)); });
});
describe('eating', () => {
  it('picks the favourite when several things are in reach', () => { const w = arena(['splitter', 0, 0]); w.plant(FRUIT, .3, 0); const l = w.plant(LEAF, .9, 0); expect(w.foodNear(w.players[0].ent)).toBe(l); });
  it('never gets in the way of attacking', () => { const w = arena(['crimson', 0, 0]); w.corpse(K.coil, .5, 0, 60); const ev = run(w, .3, () => ({ b: EAT | ATK })); expect(ev.some(e => e.k === 'start' && e.n === 1)).toBe(true); expect(ev.some(e => e.k === 'chomp')).toBe(false); });
  it('slows everyone but Avoiders', () => { const far = (k: string) => { const w = arena([k, 0, 0], ['sloth', 40, 40]); for (let i = 0; i < 24; i++) w.corpse(K.coil, i * .8, 0, 90); run(w, 1.2, p => ({ b: p ? 0 : EAT, mx: p ? 0 : 1 })); return w.players[0].ent.x / DEFS[K[k]].speed; }; expect(far('ochre')).toBeGreaterThan(far('crimson') * 1.25); });
  it('leaves Greed\'s hoard alone', () => { const w = arena(['greed', 0, 0]), e = w.players[0].ent, c = w.corpse(K.coil, .5, 0, 60); expect(w.foodNear(e)).toBe(c); e.nx = 1; e.ny = 0; expect(w.foodNear(e)).toBe(null); });
  it('stops at a full bar', () => { const w = arena(['traveler', 0, 0]), e = w.players[0].ent; e.nut = w.need(e); w.plant(FRUIT, .3, 0); expect(w.foodNear(e)).toBe(null); });
});
describe('plants', () => {
  it('grow back, and fungus follows a rotted corpse', () => { const w = arena(['traveler', 40, 40]), f = w.plant(LICHEN, 0, 0); w.graze(f); expect(f.n).toBe(0); const c = w.corpse(K.coil, 5, 0, 40); c.born = -30 * 79; run(w, 125, () => ({})); expect(f.n).toBe(1); expect([...w.items.values()].some(i => i.t === I_CORPSE)).toBe(false); });
  it('sprouts fungus and it ripens', () => { const w = arena(['traveler', 40, 40]); w.corpse(K.coil, 5, 0, 40).born = -30 * 79; run(w, 30, () => ({})); expect([...w.items.values()].some(i => i.t === I_FRUIT && i.kind === FUNGUS && i.n === 1)).toBe(true); });
});
describe('temperaments', () => {
  const hurt = (k: string, set: (w: World) => void) => { const w = arena([k, 0, 0], ['sloth', 3, 0]), t = w.players[1].ent; t.face = Math.PI; set(w); const h = t.hp; w.hurt(t, 20, w.players[0].ent); return h - t.hp; };
  it('opportunists punish the wounded', () => { expect(hurt('onyx', w => { w.players[1].ent.hp *= .5; }) / hurt('onyx', () => { })).toBeCloseTo(1.25, 1); });
  it('assassins punish the unaware', () => { expect(hurt('marker', w => { w.players[1].ent.face = 0; }) / hurt('marker', () => { })).toBeCloseTo(1.7 / .93, 1); });
  it('brawlers toughen up while fighting, then calm down', () => { const w = arena(['crimson', 0, 0], ['traveler', 3, 0]), e = w.players[0].ent; for (let i = 0; i < 6; i++) { w.hurt(e, 2, w.players[1].ent); run(w, 1, () => ({})); } expect(e.grit).toBeGreaterThan(.6); run(w, 9, () => ({})); expect(e.grit).toBe(0); });
  it('avoiders are warned of what they cannot see', () => { const w = arena(['ochre', 0, 0], ['crimson', 25, 0]); w.players[1].ent.cloak = 1; const ev = run(w, 1.2, p => ({ mx: p ? -1 : 0 })); expect(ev.some(e => e.k === 'danger' && e.to === 0)).toBe(true); });
});
describe('wild creatures', () => {
  it('hinds bolt from the noise of a fight', () => { const w = arena(['traveler', 45, 45]), h = wild(w, K.hind, 0, 0); run(w, .5, () => ({})); const x = h.x; for (let i = 0; i < 4; i++) { w.noise(8, 0, 20); run(w, .4, () => ({})); } expect(h.x).toBeLessThan(x - 3); });
  it('a sleeping wisp wakes at a noise, not at a quiet approach', () => { const w = arena(['traveler', 3, 0]), b = wild(w, K.wisp, 0, 0); b.ai.sleep = 9e9; run(w, .6, () => ({})); expect(b.nap).toBe(true); w.noise(4, 0, 12); run(w, .2, () => ({})); expect(b.nap).toBe(false); });
  it('a geode holds still near you until touched', () => { const w = arena(['traveler', 5, 0]), g = wild(w, K.geode, 0, 0); run(w, 2, () => ({})); expect(Math.hypot(g.x, g.y)).toBeLessThan(.5); w.hurt(g, 3, w.players[0].ent); run(w, 1, () => ({})); expect(g.x).toBeLessThan(-.4); });
  it('a hungry coil hunts wild prey', () => { const w = arena(['traveler', 45, 45]), c = wild(w, K.coil, 0, 0); c.ai.hungry = 1; wild(w, K.geode, 5, 0).hp = 20; run(w, 6, () => ({})); expect([...w.items.values()].some(i => i.t === I_CORPSE && i.kind === K.geode)).toBe(true); });
  it('live near what they eat', () => { const w = new World(5, true, 'match'); let near = 0, n = 0; for (const e of w.ents.values()) if (e.kind === K.hind) { n++; if (w.map.plants.some(p => p.f === LEAF && Math.hypot(p.x - e.x, p.y - e.y) < 9)) near++; } expect(n).toBeGreaterThan(5); expect(near / n).toBeGreaterThan(.7); });
});
