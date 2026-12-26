import type { Def } from './defs';
import type { Act } from './actor';
import { BLOOM, FLESH, ROT, SPARK } from './core';

const hit = (name: string, wind: number, rec: number, dmg: number, range: number, x: Partial<Act> = {}): Act => ({ name, desc: '', icon: '⋊', wind, act: .1, rec, cd: .2, dmg, range, arc: 1.4, move: .4, turn: .4, ...x });
type N = Partial<Def> & Pick<Def, 'key' | 'name' | 'tier' | 'hp' | 'speed' | 'nut' | 'ess' | 'ai' | 'color' | 'glow'>;
const n = (o: N): Def => ({ epithet: '', acc: 9, turn: 8, r: .5, mass: 1, sight: 16, desc: '', acts: [], neutral: true, ...o } as Def);

export const NEUTRALS: Def[] = [
  // Tier 0: harmless
  n({ key: 'flicker', name: 'Flicker', tier: 0, hp: 14, speed: 7.6, nut: 13, ess: SPARK, r: .32, mass: .3, acc: 18, turn: 18, color: 0x1f4d5c, glow: 0x66f7ff, ai: { notice: 6.5, style: 'flee', count: 7, home: 'fruit' }, steal: 'traveler' }),
  n({ key: 'geode', name: 'Geode', tier: 0, hp: 62, speed: 2.2, nut: 19, ess: BLOOM, r: .6, mass: 2, color: 0x4b4660, glow: 0xb78cff, ai: { notice: 9, style: 'graze', count: 8, home: 'crystal' }, steal: 'splitter' }),
  n({ key: 'wisp', name: 'Wisp', tier: 0, hp: 18, speed: 7.2, nut: 17, ess: SPARK, r: .35, mass: .2, fly: true, acc: 5, color: 0x31506a, glow: 0xc9fbff, ai: { notice: 7, style: 'roost', count: 7, home: 'tree' }, steal: 'traveler' }),
  // Tier 1: may fight back
  n({ key: 'mite', name: 'Mite', tier: 1, hp: 26, speed: 6.1, nut: 10, ess: ROT, r: .38, mass: .4, acc: 16, turn: 16, color: 0x4a2c3c, glow: 0xff8ad1, ai: { notice: 8, style: 'pack', count: 12, group: 4, home: 'water' }, acts: [hit('Nip', .28, .6, 5, 1.7)], steal: 'collector' }),
  n({ key: 'monolith', name: 'Monolith', tier: 1, hp: 96, speed: 2, nut: 34, ess: BLOOM, r: .85, mass: 5, turn: 3, color: 0x3a4a48, glow: 0x5dffb0, ai: { notice: 5, style: 'seal', count: 5 }, acts: [hit('Thump', .45, .8, 13, 2.4, { kb: 8 })], steal: 'splitter' }),
  n({ key: 'watcher', name: 'Watcher', tier: 1, hp: 66, speed: 6.9, nut: 33, ess: FLESH, r: .5, mass: 1, acc: 12, turn: 14, sight: 22, color: 0x5a3f2a, glow: 0xffe066, ai: { notice: 15, style: 'wary', count: 5, home: 'leaf' }, acts: [hit('Cuff', .25, .5, 11, 2.2)], steal: 'marker' }),
  // Tier 2: dangerous
  n({ key: 'lurker', name: 'Lurker', tier: 2, hp: 104, speed: 6.4, nut: 62, ess: FLESH, r: .7, mass: 1.6, acc: 12, turn: 9, color: 0x14141f, glow: 0xff3d6e, ai: { notice: 7, style: 'lurk', count: 4, home: 'bush', eats: true }, acts: [hit('Claw', .32, .75, 11, 2.5), hit('Pounce', .4, .5, 27, 2.4, { act: .26, dash: 25, dir: 'aim', cd: 9, fire() { /* contact */ }, tick(w, e) { w.hitOnce(e, 1.6, 22, { stun: .4 }); } })], steal: 'onyx' }),
  n({ key: 'coil', name: 'Coil', tier: 2, hp: 130, speed: 5.6, nut: 62, ess: SPARK, r: .7, mass: 2, acc: 6, turn: 5, color: 0x2a5a3a, glow: 0xa8ff3d, ai: { notice: 9, style: 'hunt', count: 4, home: 'water', eats: true }, acts: [hit('Constrict', .32, .6, 9, 2.4, { fire(w, e) { w.hitArc(e, 2.4, 1.6, 9, { slow: .45, poi: 1, stun: .35 }); } })], steal: 'turquoise' }),
  n({ key: 'furnace', name: 'Furnace', tier: 2, hp: 190, speed: 4.6, nut: 74, ess: SPARK, r: 1.05, mass: 4, acc: 5, turn: 5, color: 0x4a2414, glow: 0xff7a1f, ai: { notice: 5, style: 'enrage', count: 4, home: 'fruit' }, acts: [hit('Maul', .46, .75, 17, 3, { kb: 6 })], steal: 'crimson' }),
  // Tier 3: usually fatal
  n({ key: 'fixator', name: 'Fixator', tier: 3, hp: 290, speed: 5.9, nut: 150, ess: FLESH, r: 1, mass: 3, acc: 9, turn: 7, sight: 22, color: 0x3a1a1a, glow: 0xff1f1f, ai: { notice: 12, style: 'fixate', count: 2 }, acts: [hit('Rend', .36, .75, 22, 3.1, { kb: 3 })], steal: 'crimson' }),
  n({ key: 'reclaimer', name: 'Reclaimer', tier: 3, hp: 210, speed: 9.5, nut: 135, ess: ROT, r: .9, mass: 2, acc: 5, turn: 6, sight: 24, fly: true, color: 0x26303a, glow: 0x9dd0ff, ai: { notice: 21, style: 'reclaim', count: 2 }, acts: [hit('Snatch', .22, .5, 32, 2.6, { cd: 5, fire(w, e) { w.snatch(e); } })], steal: 'onyx' }),
  n({ key: 'ram', name: 'Ram', tier: 3, hp: 380, speed: 4.4, nut: 170, ess: BLOOM, r: 1.4, mass: 9, acc: 3, turn: 3, color: 0x3b4450, glow: 0x7dffef, ai: { notice: 0, style: 'ram', count: 2 }, acts: [hit('Gore', .4, .6, 30, 3.4, { kb: 9 }), hit('Charge', .7, .4, 70, 2, { act: 1.7, dash: 19, dir: 'aim', cd: 5, loud: 40, turn: 0, fire() { /* contact */ }, tick(w, e) { w.hitOnce(e, 2.3, 70, { kb: 16, any: 1, stun: .5 }); } })], steal: 'sloth' }),
  // Rare and scenery
  n({ key: 'glimmer', name: 'Glimmer', tier: 0, hp: 40, speed: 8.4, nut: 110, ess: SPARK, r: .45, mass: .4, acc: 20, turn: 20, fly: true, color: 0x6a5a20, glow: 0xffe98a, ai: { notice: 13, style: 'flee', count: 0 }, steal: 'traveler' }),
  n({ key: 'eye', name: 'Planted eye', tier: 0, hp: 18, speed: 0, nut: 0, ess: 0, r: 0, mass: 99, still: true, sight: 17, color: 0x8a6420, glow: 0xffc845, ai: { notice: 0, style: 'still', count: 0 } }),
  n({ key: 'tentacle', name: 'Tentacle', tier: 3, hp: 90, speed: 0, nut: 0, ess: 0, r: .6, mass: 99, still: true, sight: 9, color: 0x1b2f2a, glow: 0xff5fd0, turn: 6, ai: { notice: 6, style: 'still', count: 0 }, acts: [hit('Lash', .35, .5, 26, 5, { arc: 1.1, kb: 5 })] }),
  n({ key: 'dummy', name: 'Dummy', tier: 1, hp: 400, speed: 0, nut: 0, ess: 0, r: .7, mass: 99, color: 0xa07c50, glow: 0xffc861, ai: { notice: 0, style: 'still', count: 0 } }),
  // Herds that graze the hedges and bolt at the sound of a fight
  n({ key: 'hind', name: 'Hind', tier: 0, hp: 46, speed: 7.3, nut: 30, ess: BLOOM, r: .5, mass: .9, acc: 11, turn: 11, sight: 18, color: 0x3d5a52, glow: 0xb8ffd8, ai: { notice: 7.5, style: 'herd', count: 12, group: 4, home: 'leaf' }, steal: 'marker' }),
];
