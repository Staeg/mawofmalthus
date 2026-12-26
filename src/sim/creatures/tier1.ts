import type { Def } from '../defs';
import { BIG, BLOOM, CARRION, FLESH, FRUIT, FUNGUS, LEAF, LICHEN, REED, ROT, SMALL, SPARK } from '../core';

export const T1: Def[] = [
  {
    key: 'collector', temper: 'avoid', diet: [CARRION, FUNGUS, SMALL], name: 'Collector', epithet: 'Scarecrow', tier: 1, ess: ROT, hp: 100, speed: 6.2, acc: 8, stop: 7, turn: 11, r: .55, mass: 1, sight: 20, color: 0x6b5a3c, glow: 0xffb347, nut: 34,
    desc: 'A shambling bundle of sticks that collects what others leave behind.', passive: 'Scalps last through every evolution, up to five.',
    acts: [
      { name: 'Rake', desc: 'Two quick scratches.', icon: '⫽', wind: .12, act: .2, rec: .2, cd: .1, dmg: 9, range: 2.4, arc: 1.6, hits: [0, .17], kb: 2, move: .6 },
      { name: 'Scalp', desc: 'Hold over a corpse to take its essence as a permanent bonus instead of eating it.', icon: '✂', wind: .15, act: .75, rec: .12, cd: .6, hold: true, move: 0, turn: .1, can: (w, e) => !!w.corpseNear(e, 2.6) && w.scalpRoom(e), tick(w, e, t) { if (t > .7) w.scalp(e); } },
      { name: 'Stumble', desc: 'A loose, untouchable tumble.', icon: '↝', wind: 0, act: .24, rec: .1, cd: 2.6, dash: 14, dir: 'move', inv: true },
    ],
  },
  {
    key: 'traveler', temper: 'opp', diet: [SMALL, FRUIT, LICHEN], name: 'Traveler', epithet: 'Blinkhound', tier: 1, ess: SPARK, hp: 86, speed: 7.1, acc: 16, stop: 18, turn: 18, r: .55, mass: .8, sight: 22, color: 0x2b3560, glow: 0x5cf0ff, nut: 34,
    desc: 'A six-eyed dog that is not always where it is.', passive: 'Your landing spot is always shown.',
    acts: [
      { name: 'Double nip', desc: 'Two very fast bites.', icon: '⁑', wind: .06, act: .12, rec: .17, cd: .06, dmg: 6.5, range: 2.1, arc: 1.2, hits: [0, .11], kb: 1, move: .8 },
      { name: 'Blink', desc: 'Teleport a short distance.', icon: '◈', wind: 0, act: .06, rec: .06, cd: 2.6, move: 1, fire(w, e) { w.blink(e, 7.5); } },
      { name: 'Bark', desc: 'A ringing bark that exposes everything nearby, even through trees.', icon: '◉', wind: .05, act: .1, rec: .12, cd: 8, move: .7, loud: 30, fire(w, e) { w.revealNear(e, 18, 3); } },
    ],
  },
  {
    key: 'splitter', temper: 'avoid', diet: [LEAF, REED, FUNGUS], name: 'Splitter', epithet: 'Grey Goo', tier: 1, ess: BLOOM, hp: 116, speed: 5.9, acc: 5, stop: 2.6, turn: 9, r: .7, mass: 1.2, sight: 18, color: 0x5f7d84, glow: 0x8dffcf, nut: 34,
    desc: 'An ooze that would rather be several oozes.', passive: 'You are fed by whatever your copies eat.',
    acts: [
      { name: 'Slap', desc: 'A wet, stretching slap.', icon: '≋', wind: .15, act: .1, rec: .32, cd: .08, dmg: 16, range: 2.7, arc: 1.4, kb: 5, move: .6 },
      { name: 'Split', desc: 'Spend 12 nutrition to pop off a copy that forages for you.', icon: '⚇', wind: .22, act: .1, rec: .16, cd: 5, move: .3, can: (w, e) => e.nut >= 12 && w.cloneRoom(e), fire(w, e) { w.split(e); } },
      { name: 'Puddle', desc: 'Flatten and slide. You take far less damage.', icon: '⏝', wind: .05, act: 1.1, rec: .1, cd: 5, move: 1.35, turn: 1, start(w, e) { e.brace = 1.2; } },
    ],
  },
  {
    key: 'marker', temper: 'stalk', diet: [SMALL, BIG, REED], name: 'Marker', epithet: 'Probe', tier: 1, ess: FLESH, hp: 94, speed: 6.5, acc: 22, stop: 26, turn: 22, r: .6, mass: 1, sight: 23, color: 0x7c3b32, glow: 0xff5470, nut: 34,
    desc: 'A crab with one eye too many and a very long memory.', passive: 'Faster toward a marked equal, faster away from a marked superior.',
    acts: [
      { name: 'Pincer', desc: 'A crisp, clean snap.', icon: '⋊', wind: .08, act: .08, rec: .3, cd: .08, dmg: 14, range: 2.2, arc: 1.2, kb: 2, move: .7 },
      { name: 'Mark', desc: 'Lock your eye on one target. You see it anywhere within 40 m.', icon: '⌖', wind: 0, act: .1, rec: .08, cd: 1.5, move: 1, can: (w, e) => !!w.pickTarget(e, 22, 5), fire(w, e) { w.markTarget(e); } },
      { name: 'Scuttle', desc: 'A sudden sidestep.', icon: '⇆', wind: 0, act: .16, rec: .05, cd: 1.7, dash: 19, dir: 'side' },
    ],
  },
];
