import type { Def } from '../defs';
import { BIG, BLOOM, CARRION, DT, FLESH, FRUIT, FUNGUS, LEAF, LICHEN, ROT, SPARK } from '../core';

export const slothPower = (idle: number) => 20 + 15 * Math.min(8, idle);
export const T3: Def[] = [
  {
    key: 'pride', temper: 'opp', diet: [LICHEN, BIG, FRUIT], name: 'Pride', epithet: 'Archon', tier: 3, ess: SPARK, hp: 206, speed: 6.7, acc: 12, stop: 10, turn: 10, r: .95, mass: 2, sight: 24, color: 0x30406e, glow: 0x7db8ff, nut: 120,
    desc: 'A storm that decided to have legs.', passive: 'Deadly at range, fragile up close.',
    acts: [
      { name: 'Hoof spark', desc: 'A weak kick for emergencies.', icon: '∴', wind: .14, act: .08, rec: .34, cd: .1, dmg: 17, range: 2.6, arc: 1.4, kb: 5, move: .6 },
      { name: 'Beam', desc: 'Hold to pour lightning up to 14 m. It pushes you back.', icon: '⚡', wind: .22, act: 2.4, rec: .2, cd: 3.4, hold: true, move: .42, turn: .32, loud: 34, tick(w, e, t) { if (Math.floor(t / .1) !== Math.floor((t - DT) / .1)) w.beam(e, 14, 5.2); } },
      { name: 'Static burst', desc: 'Shove everything away from you.', icon: '✺', wind: .08, act: .1, rec: .2, cd: 6, move: .5, fire(w, e) { w.hitCircle(e, e.x, e.y, 5, 14, { kb: 17, stun: .25 }); w.emit({ k: 'ring', x: e.x, y: e.y, r: 5, s: e.id, c: 0x7db8ff }); } },
    ],
  },
  {
    key: 'envy', temper: 'stalk', diet: [BIG], name: 'Envy', epithet: 'Doppelganger', tier: 3, ess: FLESH, hp: 236, speed: 6.9, acc: 12, stop: 12, turn: 13, r: .75, mass: 1.8, sight: 21, color: 0x24453a, glow: 0x7dff6a, nut: 120,
    desc: 'Two faces, neither of them its own.', passive: 'Right click and Space become the abilities of the last two kinds of creature you hurt.',
    acts: [{ name: 'Mirror strike', desc: 'Matching blows from both sides.', icon: '⧓', wind: .12, act: .24, rec: .3, cd: .1, dmg: 17, range: 3, arc: 1.7, hits: [0, .2], kb: 2.5, move: .65 }],
  },
  {
    key: 'sloth', temper: 'avoid', diet: [LEAF, FRUIT, FUNGUS], name: 'Sloth', epithet: 'Butcher', tier: 3, ess: BLOOM, hp: 310, speed: 5.3, acc: 4, stop: 7, turn: 5, r: 1.15, mass: 4, sight: 20, color: 0x55504a, glow: 0xff9d3c, nut: 120,
    desc: 'A golem with one sharp hand and all the time in the world.', passive: 'The longer since your last attack, the harder the next one lands.',
    acts: [
      { name: 'Cleave', desc: 'Up to 140 damage after eight patient seconds.', icon: '◣', wind: .36, act: .12, rec: .5, cd: .1, dmg: 20, range: 3.9, arc: 1.7, move: .4, turn: .35, fire(w, e) { const p = slothPower(e.idle); w.hitArc(e, 3.9, 1.7, p, { kb: 2 + p * .09, stun: p > 90 ? .4 : 0 }); if (p > 60) w.emit({ k: 'quake', x: e.x + Math.cos(e.actA) * 2.4, y: e.y + Math.sin(e.actA) * 2.4, r: p / 28, s: e.id, loud: 25 }); } },
      { name: 'Brace', desc: 'Hold to lock into stone and shrug off most damage.', icon: '⬢', wind: .05, act: 2.5, rec: .15, cd: 5, hold: true, move: 0, turn: .5, tick(_w, e) { e.brace = Math.max(e.brace, .1); } },
      { name: 'Heavy step', desc: 'One step nothing can stop.', icon: '⇒', wind: .14, act: .34, rec: .16, cd: 5, dash: 13, dir: 'move', tick(w, e) { e.brace = Math.max(e.brace, .1); w.hitOnce(e, 1.8, 12, { kb: 13 }); } },
    ],
  },
  {
    key: 'greed', temper: 'brawl', diet: [CARRION, FUNGUS, BIG], name: 'Greed', epithet: 'Hoarder', tier: 3, ess: ROT, hp: 252, speed: 6.3, acc: 9, stop: 9, turn: 10, r: 1.05, mass: 2.6, sight: 20, color: 0x3f2c56, glow: 0xffd257, nut: 120,
    desc: 'A many-armed crab-dragon that has never thrown anything away.', passive: 'Near your nest, each stored corpse makes you faster, stronger and quicker to heal. You never eat what you carry or store.',
    acts: [
      { name: 'Grab', desc: 'A swipe that drags the target toward you.', icon: '⊂', wind: .15, act: .1, rec: .38, cd: .1, dmg: 27, range: 3.4, arc: 1.5, kb: -7, move: .6 },
      { name: 'Hoard', desc: 'Hook a corpse and haul it. Press again to drop it. The first drop founds your nest.', icon: '⛓', wind: .08, act: .08, rec: .12, cd: .7, move: .7, can: (w, e) => !!e.carry || !!w.corpseNear(e, 5), fire(w, e) { w.hoardToggle(e); } },
      { name: 'Snare', desc: 'Leave a hidden trap. One, plus one for each stored corpse.', icon: '⋈', wind: .1, act: .08, rec: .14, cd: 2.6, move: .5, fire(w, e) { w.snare(e); } },
    ],
  },
];
