import type { Game } from '../main';
import type { Ev } from '../sim/core';
import { FRUIT, I_CORPSE, I_FRUIT, LICHEN } from '../sim/core';
import { getAct } from '../sim/actor';
import { K, DEFS } from '../sim/defs';
import { KEYS } from './keys';
import type { Part } from './hud';
const LAST = 6;
/** Seven short lessons. Each one waits for you to do the thing. */
export class Tutorial {
  i = -1; n = 0; done = false; private from = { x: 0, y: 0 }; private hold = 0; private tried = new Set<number>(); private end = 0; private lit: Part[] = [];
  constructor(private g: Game) { this.next(); }
  private get steps(): { t: string; s: string; hl?: Part[] }[] {
    const t = this.g.ctl.touch, k = (s: string) => `<b>${s}</b>`; return [
      { t: `Move with ${k(t ? 'your left thumb' : 'W A S D')}`, s: 'You are a Traveler, a Tier 1 creature.' },
      { t: `Hit the dummy with ${k(t ? 'the big button' : KEYS[1])}`, s: (t ? 'Tap to aim automatically. Drag from the button to aim yourself.' : 'You always face your cursor.') + ' The gold marker shows where it is, here and on the map.', hl: ['attack', 'map'] },
      { t: `Blink with ${k(t ? 'the lower small button' : KEYS[2])}`, s: 'Every creature has its own ability here. The dial on the button shows when it is ready again.', hl: ['ability'] },
      { t: 'Kill the Mite', s: 'It is marked in gold. It bites back, but not hard. Killing leaves a corpse to eat.', hl: ['attack', 'map'] },
      { t: `Stand over a corpse or glowing fruit to ${k('eat')}`, s: `It happens by itself, fills the bar under your health, and heals you. ${t ? 'The Eat button' : 'E'} turns it off and on.`, hl: ['eat', 'food', 'health'] },
      { t: 'Keep eating until you evolve', s: 'Food with gold pips suits you: two pips feed you double, three triple. The coloured ring shows what you are likely to become.', hl: ['likes', 'food', 'diet'] },
      { t: 'You evolved. Try each new button once', s: t ? '' : 'Tab shows what they do, along with the map.' }];
  }
  private next() {
    this.i++; this.n = 0; this.hold = 0; const c = this.g.client!, cmd = c.link.cmd!; if (!this.steps[this.i]) { this.finish(); return; } this.show(this.steps[this.i].hl ?? []);
    if (this.i === 0) cmd('need', .35); if (this.i === 1) cmd('spawn', K.dummy); if (this.i === 3) this.hold = 2.6; /* the Mite comes a moment later, near where the Blink ended */ if (this.i === 4) { cmd('corpse', K.hind); cmd('plant', FRUIT); } if (this.i === 5) { cmd('plant', FRUIT); cmd('plant', LICHEN); cmd('corpse', K.hind); cmd('corpse', K.coil); }
    if (this.i === LAST) { cmd('feed', 40); if (!this.near(K.dummy)) cmd('spawn', K.dummy); this.checklist(); }
  }
  private show(hl: Part[], more = '') { const s = this.steps[this.i], h = this.g.hud; for (const p of this.lit) h.highlight(p, 0); this.lit = hl; for (const p of hl) h.highlight(p, Infinity); h.tip(`${s.t}${more}${s.s ? `<small>${s.s}</small>` : ''}<small>${this.i + 1} of ${this.steps.length}</small>`); }
  /** The last lesson: one tick for every button this body has. */
  private checklist() {
    const me = this.g.client?.me; if (!me) return; const all = [1, 2, 3].filter(s => getAct(me, s)), left = all.filter(s => !this.tried.has(s)), t = this.g.ctl.touch;
    this.show(left.map(s => (['attack', 'ability', 'second'] as Part[])[s - 1]), `<div class="todo">${all.map(s => `<span class="${this.tried.has(s) ? 'ok' : ''}">${t ? getAct(me, s)!.icon : KEYS[s]} ${getAct(me, s)!.name}${this.tried.has(s) ? ' ✓' : ''}</span>`).join('')}</div>`); if (!left.length) this.end = 1.6;
  }
  private near(kind: number) { const c = this.g.client!, m = c.me; let b = null, bd = Infinity; if (m) for (const v of c.views.values()) if (v.kind === kind) { const d = Math.hypot(v.x - m.x, v.y - m.y); if (d < bd) { bd = d; b = v; } } return b; }
  private food() { const c = this.g.client!, m = c.me; let b = null, bd = Infinity; if (m) for (const q of c.items) if ((q.t === I_CORPSE || q.t === I_FRUIT) && q.n >= 1) { const d = Math.hypot(q.x - m.x, q.y - m.y); if (d < bd) { bd = d; b = q; } } return b; }
  event(e: Ev) {
    const id = this.g.client?.me?.id, mine = e.s === id;
    if (this.i === 1 && e.k === 'hit' && mine && e.to !== -1 && ++this.n >= 3) this.next();
    else if (this.i === 2 && e.k === 'blink2' && mine) this.next();
    else if (this.i === 3 && e.k === 'die' && e.n === K.mite) this.next();
    else if (this.i === 4 && e.k === 'food' && ++this.n >= 3) this.next();
    else if (this.i === LAST && e.k === 'start' && mine && e.n! <= 3 && !this.tried.has(e.n!)) { this.tried.add(e.n!); this.checklist(); }
    else if (this.i < LAST && e.k === 'evolve' && e.t === this.g.client?.pid && DEFS[e.n!].tier === 2) { this.i = LAST - 1; this.next(); }
  }
  frame(dt: number) {
    const c = this.g.client, me = c?.me, h = this.g.hud; h.marks = []; if (!c || !me || this.done) return;
    if (this.i === 0) { const d = Math.hypot(me.x - this.from.x, me.y - this.from.y); this.n += d < 3 ? d : 0; this.from = { x: me.x, y: me.y }; if (this.n > 7) this.next(); return; }
    const want = this.i === 1 || this.i === LAST ? K.dummy : this.i === 3 ? K.mite : -1, t = want >= 0 ? this.near(want) : null, f = this.i === 4 || this.i === 5 ? this.food() : null;
    if (t) h.marks.push({ x: t.x, y: t.y, h: want === K.dummy ? 2.7 : 1.5, name: DEFS[want].name }); if (f) h.marks.push({ x: f.x, y: f.y, h: 1.4, name: 'Food' });
    for (const m of h.marks) this.g.sc.gfx.light(m.x, m.y, 5, 0xffc861, .7);
    // Bring back whatever the lesson needs if it is gone.
    if ((want >= 0 && !t) || (this.i >= 4 && this.i < LAST && !f)) { if ((this.hold += dt) > 3) { this.hold = 0; want >= 0 ? c.link.cmd!('spawn', want) : c.link.cmd!('corpse', K.coil); } } else this.hold = 0;
    if (this.end > 0 && (this.end -= dt) <= 0) this.finish();
  }
  private finish() { this.done = true; this.show([]); this.g.hud.marks = []; this.g.hud.tip(''); this.g.tutorialDone(); }
}
