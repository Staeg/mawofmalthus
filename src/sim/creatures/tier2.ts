import type { Def } from '../defs';
import { BIG, BLOOM, CARRION, FLESH, FRUIT, LEAF, LICHEN, REED, ROT, SMALL, SPARK } from '../core';

export const T2: Def[] = [
  {
    key: 'crimson', temper: 'brawl', diet: [BIG, SMALL, FRUIT], name: 'Crimson', epithet: 'Berserker', tier: 2, ess: FLESH, hp: 172, speed: 7, acc: 4.5, stop: 5, turn: 7, r: .95, mass: 2.4, sight: 20, color: 0x7a1620, glow: 0xff3b30, nut: 65,
    desc: 'A four-armed centaur. Subtlety was removed to make room for arms.',
    acts: [
      { name: 'Drumming', desc: 'Four blows, the last one heaviest.', icon: '⁘', wind: .14, act: .52, rec: .26, cd: .08, dmg: 11, range: 3, arc: 1.7, hits: [0, .16, .32, .5], move: .62, fire(w, e, i) { w.hitArc(e, 3, 1.7, i === 3 ? 18 : 11, { kb: i === 3 ? 7 : 1.5 }); } },
      { name: 'Frenzy', desc: 'Pay a fifth of your health and 15 nutrition. For 5 seconds you deal two and a half times the damage.', icon: '♨', wind: .7, act: .1, rec: .15, cd: 14, move: .35, loud: 38, can: (w, e) => e.nut >= 15 && e.hp > e.maxHp * .25, fire(w, e) { w.pay(e, .2, 15); e.boost = 5; } },
      { name: 'Trample', desc: 'Rear up and charge through.', icon: '⇶', wind: .12, act: .3, rec: .16, cd: 5, dash: 17, dir: 'aim', tick(w, e) { w.hitOnce(e, 1.6, 20, { kb: 8 }); } },
    ],
  },
  {
    key: 'ochre', temper: 'avoid', diet: [FRUIT, LEAF, SMALL], name: 'Ochre', epithet: 'Seer', tier: 2, ess: BLOOM, hp: 138, speed: 7.2, acc: 18, stop: 18, turn: 18, r: .7, mass: 1.2, sight: 5.5, color: 0x8a6420, glow: 0xffc845, nut: 65,
    desc: 'Headless, and therefore nearly blind. It leaves its eyes where they are useful.', passive: 'Your own sight is tiny. Your planted eyes see far, through everything.',
    acts: [
      { name: 'Needle', desc: 'A silent, precise stab. Hits far harder on a target that is not facing you.', icon: '⟟', wind: .09, act: .07, rec: .36, cd: .08, dmg: 24, range: 3.1, arc: .8, move: .75, fire(w, e) { w.hitArc(e, 3.1, .8, 24, { kb: 1, back: 1.7 }); } },
      { name: 'Plant eye', desc: 'Grow an eye on the nearest tree or stone, up to five. It watches a wide area.', icon: '◍', wind: .14, act: .08, rec: .12, cd: 2.2, move: .6, fire(w, e) { w.plantEye(e); } },
      { name: 'Eye step', desc: 'Leap toward the eye nearest your aim, or simply forward.', icon: '⤳', wind: .05, act: .3, rec: .08, cd: 4, dash: 24, start(w, e) { w.eyeAim(e); }, dir: 'aim' },
    ],
  },
  {
    key: 'turquoise', temper: 'stalk', diet: [SMALL, REED, LICHEN], name: 'Turquoise', epithet: 'Envenomer', tier: 2, ess: SPARK, hp: 150, speed: 6.9, acc: 7, stop: 4, turn: 12, r: .7, mass: 1.5, sight: 20, color: 0x0e5f66, glow: 0x3dffe0, nut: 65,
    desc: 'A snake with a scorpion’s tail and a chemist’s patience.', passive: 'Every bite slows and adds poison, up to six doses.',
    acts: [
      { name: 'Bite', desc: 'Quick bite that slows and poisons.', icon: '⩔', wind: .09, act: .08, rec: .32, cd: .08, dmg: 15, range: 2.6, arc: 1.2, move: .75, fire(w, e) { w.hitArc(e, 2.6, 1.2, 15, { slow: .22, poi: 1 }); } },
      { name: 'Tail jab', desc: 'A long sting. Its damage over time grows with each dose already in the target.', icon: '⤵', wind: .3, act: .08, rec: .26, cd: 4.5, dmg: 14, range: 5, move: .4, loud: 14, fire(w, e) { w.hitLine(e, 5.2, .9, 14, { venom: 1, kb: 2 }); } },
      { name: 'Recoil', desc: 'Coil and spring backward.', icon: '↶', wind: .06, act: .2, rec: .08, cd: 3.6, dash: 20, dir: 'back' },
    ],
  },
  {
    key: 'onyx', temper: 'opp', diet: [CARRION, BIG, SMALL], name: 'Onyx', epithet: 'Executioner', tier: 2, ess: ROT, hp: 144, speed: 7.4, acc: 6, stop: 4, turn: 9, r: .75, mass: 1.3, sight: 21, color: 0x1c1a2b, glow: 0xb48cff, nut: 65,
    desc: 'A vulture with blades for wings. It prefers its meals nearly finished.', passive: 'You sense wounded creatures within 40 m.',
    acts: [
      { name: 'Blade', desc: 'A long, thin slice.', icon: '⌁', wind: .11, act: .09, rec: .36, cd: .08, dmg: 21, range: 3.2, arc: 2, kb: 2, move: .75 },
      { name: 'Execute', desc: 'A shriek, then a dash that deals more the more health the target is missing.', icon: '⚔', wind: .62, act: .2, rec: .3, cd: 8, dash: 48, dir: 'aim', move: .15, loud: 60, tick(w, e) { w.hitOnce(e, 1.7, 22, { exec: .5, kb: 3 }); } },
      { name: 'Wingbeat', desc: 'A gust of speed that exposes the wounded.', icon: '≽', wind: 0, act: .22, rec: .06, cd: 4, dash: 19, dir: 'move', start(w, e) { w.revealNear(e, 40, 3, .7); } },
    ],
  },
];
