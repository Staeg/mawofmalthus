import type { Def } from '../defs';
import type { Act } from '../actor';
import { BLOOM, FLESH, ROT, SPARK } from '../core';

const lash: Act = { name: 'Chorus lash', desc: 'You and every puppet near you lash out.', icon: '✼', wind: .16, act: .1, rec: .4, cd: .12, dmg: 30, range: 3.6, arc: 6.3, move: .7, fire(w, e) { w.chorus(e); } };
export const T4: Def[] = [
  {
    key: 'apex', name: 'Apex', epithet: 'Grim Reaper', tier: 4, ess: FLESH, hp: 560, speed: 6.9, acc: 9, stop: 8, turn: 10, r: 1.1, mass: 5, sight: 26, color: 0x140f18, glow: 0xff2448, nut: 200,
    desc: 'It has scythes where other things have mercy.', passive: 'Eating makes you faster and shortens your teleport.',
    acts: [
      { name: 'Reap', desc: 'Cut apart everything around you.', icon: '☽', wind: .2, act: .14, rec: .44, cd: .1, dmg: 85, range: 4, arc: 3.6, kb: 3, move: .7, loud: 22 },
      { name: 'Tear', desc: 'Pick any place on the map and arrive there. Everyone hears it coming.', icon: '✦', wind: 2.6, act: .1, rec: .2, cd: 13, move: .25, map: true, loud: 200, start(w, e) { e.actT = Math.min(1.7, e.nut / 220); w.tele(e, 3.2, 2.6 - e.actT); }, fire(w, e) { w.jumpTo(e, e.aimX, e.aimY); w.hitCircle(e, e.x, e.y, 3.2, 40, { kb: 8 }); } },
      { name: 'Lunge', desc: 'Close the gap.', icon: '➤', wind: .06, act: .22, rec: .1, cd: 4, dash: 27, dir: 'aim', tick(w, e) { w.hitOnce(e, 1.9, 25, { kb: 2 }); } },
    ],
  },
  {
    key: 'omega', name: 'Omega', epithet: 'The Visitor', tier: 4, ess: SPARK, hp: 520, speed: 5, acc: 3, stop: 2, turn: 20, r: 1.2, mass: 6, sight: 26, color: 0x101820, glow: 0xb6ff3d, nut: 200, fly: true,
    desc: 'A shape. It should not be here, and soon nothing else will be.', passive: 'Everyone on the island burns, wherever they hide. Eating makes it worse.',
    acts: [
      { name: 'Pulse', desc: 'Radiation bursts from every face.', icon: '◬', wind: .24, act: .1, rec: .46, cd: .1, dmg: 38, range: 5.5, move: .8, fire(w, e) { w.hitCircle(e, e.x, e.y, 5.5, 38, { kb: 5 }); w.emit({ k: 'ring', x: e.x, y: e.y, r: 5.5, s: e.id, c: 0xb6ff3d }); } },
      { name: 'Erasure', desc: 'Pick any place on the map. After a countdown, it is gone.', icon: '☢', wind: 2, act: .1, rec: .3, cd: 8, move: .3, map: true, loud: 200, start(w, e) { w.tele(e, 5, 2); }, fire(w, e) { w.hitCircle(e, e.aimX, e.aimY, 5, 260, { noRew: 1 }); w.emit({ k: 'nuke', x: e.aimX, y: e.aimY, r: 5, s: e.id, loud: 200 }); } },
      { name: 'Phase', desc: 'Step out of reach for a moment.', icon: '⬡', wind: 0, act: .55, rec: .1, cd: 7, dash: 13, dir: 'move', inv: true },
    ],
  },
  {
    key: 'ultimate', name: 'Ultimate', epithet: 'Forgotten One', tier: 4, ess: BLOOM, hp: 620, speed: 2.7, acc: 6, stop: 6, turn: 5, r: 1.5, mass: 20, sight: 22, color: 0x1b2f2a, glow: 0xff5fd0, nut: 200,
    desc: 'It was here before the island, and it has remembered.', passive: 'You spread across the ground and feed on everything you cover. You see all of it.',
    acts: [
      { name: 'Slam', desc: 'A tentacle strikes from the nearest covered ground.', icon: '⟆', wind: .26, act: .1, rec: .4, cd: .1, dmg: 46, range: 6, move: .5, start(w, e) { w.slamAim(e); w.tele(e, 2.1, .26); }, fire(w, e) { w.hitCircle(e, e.aimX, e.aimY, 2.1, 46, { kb: 6 }); w.emit({ k: 'quake', x: e.aimX, y: e.aimY, r: 2.1, s: e.id, loud: 20 }); } },
      { name: 'Sprout', desc: 'Raise a tentacle on covered ground. It fights on its own.', icon: '⚶', wind: .3, act: .1, rec: .2, cd: 2.6, move: .5, can: (w, e) => w.sproutRoom(e), start(w, e) { w.slamAim(e); w.tele(e, 1.4, .3); }, fire(w, e) { w.sprout(e); } },
      { name: 'Submerge', desc: 'Sink and rise elsewhere on covered ground.', icon: '⇓', wind: .5, act: .1, rec: .25, cd: 6, move: 0, map: true, inv: true, loud: 30, start(w, e) { w.slamAim(e, true); w.tele(e, 2, .5); }, fire(w, e) { w.jumpTo(e, e.aimX, e.aimY); w.hitCircle(e, e.x, e.y, 3, 20, { kb: 9 }); } },
    ],
  },
  {
    key: 'zero', name: 'Zero', epithet: 'Hive Choir', tier: 4, ess: ROT, hp: 440, speed: 6, acc: 7, stop: 5, turn: 9, r: .95, mass: 3, sight: 23, color: 0x2a2433, glow: 0xfff0c2, nut: 200, fly: true,
    desc: 'A ring of masks, each singing in someone else’s voice.', passive: 'Every wild creature obeys you. Eating calls more of them.',
    acts: [
      lash,
      { name: 'Possess', desc: 'Leap into the puppet nearest your aim. Your real body stays behind, exposed.', icon: '☍', wind: .1, act: .06, rec: .1, cd: 1, move: .4, map: true, can: (w, e) => w.hasPuppet(e), fire(w, e) { w.possess(e); } },
      { name: 'Converge', desc: 'All puppets rush to where you point.', icon: '⁜', wind: .05, act: .1, rec: .15, cd: 7, move: .8, loud: 40, fire(w, e) { w.converge(e); } },
    ], stealAct: lash,
  },
];
