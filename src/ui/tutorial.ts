import type { Game } from '../main';
import type { Ev } from '../sim/core';
import { K, DEFS } from '../sim/defs';
/** Seven short lessons. Each one waits for you to do the thing. */
export class Tutorial {
  i = -1; n = 0; done = false; private from = { x: 0, y: 0 }; private hold = 0;
  constructor(private g: Game) { this.next(); }
  private get steps() {
    const t = this.g.ctl.touch, k = (s: string) => `<b>${s}</b>`; return [
      { t: `Move with ${k(t ? 'your left thumb' : 'W A S D')}`, s: 'You are a Traveler, a Tier 1 creature.' },
      { t: `Hit the dummy with ${k(t ? 'the big button' : 'left click')}`, s: t ? 'Tap to aim automatically. Drag from the button to aim yourself.' : 'You always face your cursor.' },
      { t: `Blink with ${k(t ? 'the lower small button' : 'right click')}`, s: 'Every creature has its own ability here. Try it twice.' },
      { t: 'Kill the Mite', s: 'It bites back, but not hard. Killing leaves a corpse to eat.' },
      { t: `Hold ${k(t ? 'Eat' : 'E')} beside a corpse or glowing fruit`, s: 'Food fills the bar under your health. It also heals you.' },
      { t: 'Keep eating until you evolve', s: 'The coloured ring shows your diet. It decides what you are most likely to become.' },
      { t: 'You evolved', s: 'New body, new buttons. Try them on the dummy.' }];
  }
  private next() {
    this.i++; this.n = 0; const c = this.g.client!, cmd = c.link.cmd!, s = this.steps[this.i]; if (!s) { this.finish(); return; } this.g.hud.tip(`${s.t}<small>${s.s}</small><small>${this.i + 1} of ${this.steps.length}</small>`);
    if (this.i === 0) { cmd('need', .35); } if (this.i === 1) cmd('spawn', K.dummy); if (this.i === 3) cmd('spawn', K.mite); if (this.i === 4) cmd('corpse', K.watcher); if (this.i === 5) { cmd('corpse', K.watcher); cmd('corpse', K.lurker); cmd('corpse', K.coil); } if (this.i === 6) this.hold = 9;
  }
  event(e: Ev) { const id = this.g.client?.me?.id; if (this.i === 1 && e.k === 'hit' && e.s === id && e.to !== -1 && ++this.n >= 3) this.next(); else if (this.i === 2 && e.k === 'blink2' && e.s === id && ++this.n >= 2) this.next(); else if (this.i === 3 && e.k === 'die' && e.n === K.mite) this.next(); else if (this.i === 4 && e.k === 'food' && ++this.n >= 1) this.next(); else if (this.i <= 5 && this.i >= 0 && e.k === 'evolve' && DEFS[e.n!].tier === 2) { this.i = 5; this.next(); } }
  frame(dt: number) {
    const me = this.g.client?.me; if (!me || this.done) return; if (this.i === 0) { this.n += Math.hypot(me.x - this.from.x, me.y - this.from.y) < 3 ? Math.hypot(me.x - this.from.x, me.y - this.from.y) : 0; this.from = { x: me.x, y: me.y }; if (this.n > 7) this.next(); } if (this.i === 3 || this.i === 5) { this.hold += dt; if (this.i === 3 && this.hold > 14) { this.hold = 0; if (![...this.g.client!.views.values()].some(v => v.kind === K.mite)) this.g.client!.link.cmd!('spawn', K.mite); } if (this.i === 5 && this.hold > 5) { this.hold = 0; if (!this.g.client!.items.some(i => i.t === 1)) this.g.client!.link.cmd!('corpse', K.coil); } } else if (this.i === 6 && (this.hold -= dt) <= 0) this.finish();
  }
  private finish() { this.done = true; this.g.hud.tip(''); this.g.tutorialDone(); }
}
