import { World } from '../sim/world';
import { Ent, PRED, stepActor } from '../sim/actor';
import { CN, DT, Ev, Input, TPS, WR, lerp, wrap } from '../sim/core';
import { K } from '../sim/defs';
import { MapData } from '../sim/map';
import { F_BRACE, F_CLOAK, F_GRIT, F_INV, F_MINI, F_SEAL, F_SLOW, NetEnt, NetItem, Snap, decode, packInputs, quantize } from '../host/codec';
import { Meta, unpackBits } from '../host/host';

export interface Link { send(b: ArrayBuffer): void; cmd?(c: string, n: number): void; close(): void; remote: boolean; onSnap?: (b: ArrayBuffer) => void; onEvents?: (e: Ev[]) => void; onMeta?: (m: Meta) => void; onEnd?: (why: string) => void; ping?: number }
/** What the renderer needs to draw one creature. */
export interface View extends NetEnt { vx: number; vy: number; me: boolean; nut: number; mark: number; hot?: boolean }

const LOCAL = new Set(['start', 'fire', 'blink', 'blink2', 'ring', 'deny', 'tele', 'quake', 'plant', 'chomp', 'mark', 'frenzy', 'hook', 'drop', 'nuke', 'scalp']);

/** Predicts your creature with the host's own code and smooths everyone else. */
export class Client {
  w: World; me: Ent | null = null; snap: Snap | null = null; meta: Meta | null = null; snaps: Snap[] = [];
  seq = 0; pending: Input[] = []; ex = 0; ey = 0; off = Infinity; acc = 0; events: Ev[] = []; views = new Map<number, View>(); items: NetItem[] = []; corrections = 0; lastSnapAt = 0;
  /** An even clock and an even offset: raw timer readings wobble by a few milliseconds, which shows as shaking on anything that moves. */
  private clk = 0; private offS = Infinity;
  /** Metres per second actually covered last tick (a wall or a neighbour can make that less than `vx`), and the facing one tick ago with its own fading remainder. */
  private lvx = 0; private lvy = 0; private pf = 0; private ef = 0;
  constructor(public link: Link, public pid: number, public map: MapData, public seed: number, mode: 'match' | 'practice' | 'tutorial') {
    this.w = new World(seed, false, mode, map);
    link.onSnap = b => this.onSnap(decode(b)); link.onMeta = m => this.onMeta(m);
    link.onEvents = e => { for (const x of e) if (!(LOCAL.has(x.k) && x.s !== undefined && x.s === this.me?.id && x.n !== 5)) this.events.push(x); };
  }
  onMeta(m: Meta) { if (m.claims === undefined && this.meta) { m.claims = this.meta.claims; m.cp = this.meta.cp; } else { this.w.claims = m.claims ? unpackBits(m.claims, CN * CN) : null; this.w.claimPid = m.cp ?? -1; } this.meta = m; }
  onSnap(s: Snap) {
    const now = performance.now(); this.lastSnapAt = now; const o = now * TPS / 1000 - s.tick; this.off = this.off === Infinity ? o : Math.min(o, this.off + .02);
    if (this.snap && s.tick <= this.snap.tick) return;
    this.snap = s; this.snaps.push(s); if (this.snaps.length > 14) this.snaps.shift();
    this.w.maw = s.maw; this.w.tick = s.tick; this.items = s.items;
    this.w.items.clear(); for (const i of s.items) this.w.items.set(i.id, { id: i.id, t: i.t, kind: i.kind, x: i.x, y: i.y, n: i.n, max: 1, born: s.tick - i.age * TPS, pid: i.mine ? this.pid : -1, own: 0 });
    if (!s.own) { this.me = null; this.pending.length = 0; return; }
    const me = this.me, fresh = !me || me.id !== s.ctrl, e = me && !fresh ? me : (this.me = new Ent()); const px = e.x, py = e.y;
    e.id = s.ctrl; e.pid = this.pid;
    for (let i = 0; i < PRED.length; i++) (e as any)[PRED[i]] = s.own[i];
    e.kind = s.kind;
    this.pending = this.pending.filter(i => i.seq > s.ack);
    this.w.replay = true; for (const i of this.pending) stepActor(this.w, e, i); this.w.replay = false;
    const dx = px - e.x, dy = py - e.y, d = Math.hypot(dx, dy);
    if (!fresh && d < 4) { if (d > .02) this.corrections += d; this.ex += dx; this.ey += dy; }
    if (fresh) { this.ex = this.ey = this.lvx = this.lvy = 0; this.acc = this.ef = 0; this.pf = e.face; }
  }
  get delay() { return this.link.remote ? 3.6 : 1.7; }
  renderTick() { return this.clk * TPS / 1000 - this.offS - this.delay; }

  /** `edge` is true on the frame a button changes: the tick runs now instead of waiting its turn. */
  update(dt: number, input: () => Input, edge: boolean) {
    this.clk += dt * 1000; const late = performance.now() - this.clk; this.clk += Math.abs(late) > 50 ? late : late * Math.min(1, dt * 3);
    this.offS = Math.abs(this.off - this.offS) < 3 ? this.offS + (this.off - this.offS) * Math.min(1, dt * 4) : this.off;
    this.interpolate(); this.acc += Math.min(dt, .2); let n = 0;
    if (edge && this.acc < DT && this.acc > -DT) { this.tick(input()); n++; }
    while (this.acc >= DT && n < 7) { this.tick(input()); n++; }
    const k = Math.exp(-dt * 14); this.ex *= k; this.ey *= k; this.ef *= Math.exp(-dt * 25);
  }
  private tick(i: Input) {
    const was = this.acc, face = this.drawnFace(); this.acc -= DT; i.seq = ++this.seq; i.view = this.renderTick(); quantize(i);
    this.pending.push(i); if (this.pending.length > 40) this.pending.shift();
    this.link.send(packInputs(this.pending.slice(-(this.link.remote ? 4 : 1))));
    if (this.me && this.snap?.alive) { this.w.ents.set(this.me.id, this.me); const m = this.me, a = m.act, t = m.actT, x = m.x, y = m.y, f = m.face, v0 = Math.hypot(m.vx, m.vy); stepActor(this.w, m, i); this.carry(m, x, y, was, v0); this.pf = f; this.ef = 0; this.ef = wrap(face - this.drawnFace()); if (this.me.act !== a || this.me.actT < t) this.w.clearOnce(this.me); }
    for (const e of this.w.events.splice(0)) { if (e.k === 'hit' || e.k === 'dodge') e.to = -1; this.events.push(e); }
  }
  /** Whatever this tick did differently from what was already drawn is handed to `ex`, which fades, so the drawn position never hops. */
  private carry(m: Ent, x: number, y: number, was: number, v0: number) {
    const dx = m.x - x, dy = m.y - y; if (Math.hypot(dx, dy) > Math.max(v0, Math.hypot(m.vx, m.vy)) * DT + .5) { this.lvx = m.vx; this.lvy = m.vy; return; } // a blink is meant to jump
    const nx = dx / DT, ny = dy / DT; this.ex += x + this.lvx * was - m.x - nx * this.acc; this.ey += y + this.lvy * was - m.y - ny * this.acc; this.lvx = nx; this.lvy = ny;
  }
  private drawnFace() { const e = this.me; return e ? this.pf + wrap(e.face - this.pf) * this.acc / DT + this.ef : 0; }
  private interpolate() {
    const T = this.renderTick(), s = this.snaps; if (!s.length) return; let b = s.length - 1; while (b > 0 && s[b - 1].tick > T) b--; const B = s[b], A = s[Math.max(0, b - 1)];
    const f = B.tick > A.tick ? Math.min(1.25, Math.max(0, (T - A.tick) / (B.tick - A.tick))) : 1, prev = new Map(A.ents.map(e => [e.id, e])); const w = this.w, dt = (B.tick - A.tick) * DT || DT;
    const old = this.views; this.views = new Map(); w.ents.clear();
    for (const e of B.ents) {
      if (e.id === this.me?.id) continue; const a = prev.get(e.id) ?? e, jump = Math.hypot(e.x - a.x, e.y - a.y) > 5 || a.kind !== e.kind;
      const same = a.act === e.act && e.actT >= a.actT; const v: View = { ...e, x: jump ? e.x : lerp(a.x, e.x, f), y: jump ? e.y : lerp(a.y, e.y, f), face: a.face + wrap(e.face - a.face) * Math.min(1, f), vx: jump ? 0 : (e.x - a.x) / dt, vy: jump ? 0 : (e.y - a.y) / dt, actT: same ? lerp(a.actT, e.actT, f) : e.actT + (f - 1) * dt, me: false, nut: 0, mark: 0 };
      const o = old.get(e.id); if (o) { v.vx = lerp(o.vx, v.vx, .4); v.vy = lerp(o.vy, v.vy, .4); } this.views.set(e.id, v);
      const q = new Ent(); q.id = e.id; q.kind = e.kind; q.pid = e.team; q.x = v.x; q.y = v.y; q.vx = v.vx; q.vy = v.vy; q.face = v.face; q.maxHp = 100; q.hp = e.hp * 100; q.inv = e.fl & F_INV ? .1 : 0; q.brace = e.fl & F_BRACE ? .1 : 0; q.sealed = e.fl & F_SEAL ? .1 : 0; q.owner = e.fl & F_MINI ? 1 : 0; q.cloak = e.fl & F_CLOAK ? 1 : 0; w.ents.set(e.id, q);
    }
    if (this.me && this.snap?.alive) w.ents.set(this.me.id, this.me);
  }
  /** Your creature as drawn this frame. Extrapolated by the leftover time, so motion is smooth at any frame rate. */
  mine(): View | null {
    const e = this.me; if (!e || !this.snap?.alive) return null; const fl = (e.stun > 0 ? 1 : 0) | (e.slowT > 0 ? F_SLOW : 0) | (e.boost > 0 ? 4 : 0) | (e.brace > 0 ? F_BRACE : 0) | (e.inv > 0 ? F_INV : 0) | (e.sealed > 0 ? F_SEAL : 0) | (e.poi > 0 ? 256 : 0) | (e.grit > .25 ? F_GRIT : 0);
    return { id: e.id, kind: e.kind, x: e.x + this.lvx * this.acc + this.ex, y: e.y + this.lvy * this.acc + this.ey, vx: e.vx, vy: e.vy, face: this.drawnFace(), hp: e.hp / e.maxHp, act: e.act, actT: Math.max(0, e.actT + (e.act ? this.acc : 0)), actA: e.act >= 1 && e.act <= 3 ? e.actA : e.face, fl, team: this.pid, ex: e.kind === K.envy ? (e.act === 3 ? e.stB : e.stA) : e.kind === K.sloth ? 20 + 15 * Math.min(8, e.idle) : Math.min(255, e.nut / 4), me: true, nut: e.nut, mark: e.mark };
  }
  get stale() { return this.lastSnapAt > 0 && performance.now() - this.lastSnapAt > 2500; }
}
export const inWorld = (x: number, y: number) => Math.hypot(x, y) < WR;
