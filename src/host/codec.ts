import type { World, Player } from '../sim/world';
import { Ent, PRED } from '../sim/actor';
import { DEFS, K } from '../sim/defs';
import { I_CORPSE, I_FRUIT, I_SNARE, TAU, dist } from '../sim/core';
import { slothPower } from '../sim/creatures/tier3';

/** A creature as others see it. */
export interface NetEnt { id: number; kind: number; x: number; y: number; face: number; hp: number; act: number; actT: number; actA: number; fl: number; team: number; ex: number }
export interface NetItem { id: number; t: number; kind: number; x: number; y: number; n: number; age: number; mine: boolean }
export interface Snap { tick: number; ack: number; ctrl: number; body: number; alive: boolean; out: boolean; respawn: number; ess: number[]; scalps: number[]; maw: number; finale: boolean; over: boolean; own: Float32Array | null; kind: number; bodyKind: number; ents: NetEnt[]; items: NetItem[]; bodyHp: number; bx: number; by: number; nut: number }
// Status flags
export const F_STUN = 1, F_SLOW = 2, F_BOOST = 4, F_BRACE = 8, F_INV = 16, F_SEAL = 32, F_CLOAK = 64, F_MINI = 128, F_POISON = 256, F_PUPPET = 512, F_REVEAL = 1024, F_NAP = 2048, F_GRIT = 4096;

const P2 = 1 / 400, A2 = 65535 / TAU;
class W { b = new ArrayBuffer(4096); v = new DataView(this.b); o = 0; u8(n: number) { this.v.setUint8(this.o++, Math.max(0, Math.min(255, n | 0))); } u16(n: number) { this.v.setUint16(this.o, n & 0xffff); this.o += 2; } u32(n: number) { this.v.setUint32(this.o, n >>> 0); this.o += 4; } f(n: number) { this.v.setFloat32(this.o, n); this.o += 4; } p(n: number) { this.v.setInt16(this.o, Math.max(-32767, Math.min(32767, Math.round(n / P2)))); this.o += 2; } a(n: number) { this.u16(Math.round(((n % TAU) + TAU) % TAU * A2)); } }
class R { o = 0; v: DataView; constructor(b: ArrayBuffer) { this.v = new DataView(b); } u8() { return this.v.getUint8(this.o++); } u16() { this.o += 2; return this.v.getUint16(this.o - 2); } u32() { this.o += 4; return this.v.getUint32(this.o - 4); } f() { this.o += 4; return this.v.getFloat32(this.o - 4); } p() { this.o += 2; return this.v.getInt16(this.o - 2) * P2; } a() { return this.u16() / A2; } }

/** Encodes only what this player is allowed to know. */
export function encode(w: World, p: Player): ArrayBuffer {
  const o = new W(), c = w.ents.get(p.ctrl), eyes = w.eyes(p.pid), team = p.pid, me = p.ent, cx = c?.x ?? me.x, cy = c?.y ?? me.y;
  o.u8(1); o.u32(w.tick); o.u32(p.ack); o.u16(p.ctrl); o.u16(me.id);
  o.u8((p.alive ? 1 : 0) | (p.out ? 2 : 0) | (w.finale ? 4 : 0) | (w.over ? 8 : 0) | (c && p.alive ? 16 : 0));
  o.u8(p.respawn * 20); for (const e of p.ess) o.u16(e * 8); for (const s of p.scalps) o.u8(s); o.f(w.maw); o.u8(me.hp / me.maxHp * 255); o.p(me.x); o.p(me.y); o.f(me.nut);
  o.u8(me.kind); if (c && p.alive) { o.u8(c.kind); } if (c && p.alive) for (const k of PRED) o.f(c[k] as number);
  const seen: Ent[] = []; for (const e of w.ents.values()) if (e !== c && w.visible(p, e, eyes)) seen.push(e);
  if (seen.length > 90) { seen.sort((a, b) => (a.pid >= 0 ? 0 : 9) + Math.hypot(a.x - cx, a.y - cy) - (b.pid >= 0 ? 0 : 9) - Math.hypot(b.x - cx, b.y - cy)); seen.length = 90; }
  o.u8(seen.length);
  for (const e of seen) {
    o.u16(e.id); o.u8(e.kind); o.p(e.x); o.p(e.y); o.a(e.face); o.u8(e.hp / e.maxHp * 255); o.u8(e.act); o.u8(e.actT * 70); o.a(e.act >= 1 && e.act <= 3 ? e.actA : e.face);
    o.u16((e.stun > 0 ? F_STUN : 0) | (e.slowT > 0 ? F_SLOW : 0) | (e.boost > 0 ? F_BOOST : 0) | (e.brace > 0 ? F_BRACE : 0) | (e.inv > 0 ? F_INV : 0) | (e.sealed > 0 ? F_SEAL : 0) | (e.cloak ? F_CLOAK : 0) | (e.owner ? F_MINI : 0) | (e.poi > 0 || e.dotT > 0 ? F_POISON : 0) | (w.zero && w.team(e) === w.zero.pid && e.pid < 0 ? F_PUPPET : 0) | (e.reveal > 0 ? F_REVEAL : 0) | (e.nap ? F_NAP : 0) | (e.grit > .25 ? F_GRIT : 0));
    o.u8(w.team(e) + 1); o.u8(e.kind === K.envy ? (e.act === 3 ? e.stB : e.stA) : e.kind === K.sloth ? slothPower(e.idle) : Math.min(255, e.nut / 4));
  }
  const items = [...w.items.values()].filter(i => dist(i, { x: cx, y: cy }) < 46 && !(i.t === I_FRUIT && i.n < 1) && (i.t === I_SNARE ? i.pid === team || dist(i, { x: cx, y: cy }) < 3.2 : w.sees(p, i.x, i.y, eyes) || i.id === c?.carry || (i.t !== I_CORPSE && i.t !== I_FRUIT && i.pid === team)));
  if (items.length > 90) { items.sort((a, b) => dist(a, { x: cx, y: cy }) - dist(b, { x: cx, y: cy })); items.length = 90; }
  o.u8(items.length); for (const i of items) { o.u16(i.id); o.u8(i.t | (i.pid === team ? 128 : 0)); o.u8(i.kind); o.p(i.x); o.p(i.y); o.u8(i.n); o.u8((w.tick - i.born) / 30 * 3); }
  return o.b.slice(0, o.o);
}
export function decode(b: ArrayBuffer): Snap {
  const r = new R(b); r.u8(); const tick = r.u32(), ack = r.u32(), ctrl = r.u16(), body = r.u16(), f = r.u8(), respawn = r.u8() / 20, ess = [r.u16() / 8, r.u16() / 8, r.u16() / 8, r.u16() / 8], scalps = [r.u8(), r.u8(), r.u8(), r.u8()], maw = r.f(), bodyHp = r.u8() / 255, bx = r.p(), by = r.p(), nut = r.f();
  const bodyKind = r.u8(); let kind = bodyKind; let own: Float32Array | null = null; if (f & 16) { kind = r.u8(); own = new Float32Array(PRED.length); for (let i = 0; i < own.length; i++) own[i] = r.f(); }
  const ents: NetEnt[] = []; for (let n = r.u8(); n > 0; n--) ents.push({ id: r.u16(), kind: r.u8(), x: r.p(), y: r.p(), face: r.a(), hp: r.u8() / 255, act: r.u8(), actT: r.u8() / 70, actA: r.a(), fl: r.u16(), team: r.u8() - 1, ex: r.u8() });
  const items: NetItem[] = []; for (let n = r.u8(); n > 0; n--) { const id = r.u16(), t = r.u8(); items.push({ id, t: t & 127, mine: t > 127, kind: r.u8(), x: r.p(), y: r.p(), n: r.u8(), age: r.u8() / 3 }); }
  return { tick, ack, ctrl, body, alive: !!(f & 1), out: !!(f & 2), finale: !!(f & 4), over: !!(f & 8), respawn, ess, scalps, maw, own, kind, bodyKind, ents, items, bodyHp, bx, by, nut };
}
/** Last few inputs are repeated in every packet, so a lost packet costs nothing. */
export function packInputs(list: { seq: number; mx: number; my: number; x: number; y: number; b: number; view: number }[]) {
  const o = new W(); o.u8(2); o.u8(list.length); for (const i of list) { o.u32(i.seq); o.u8(Math.round(i.mx * 100) + 100); o.u8(Math.round(i.my * 100) + 100); o.p(i.x); o.p(i.y); o.u8(i.b); o.f(i.view); } return o.b.slice(0, o.o);
}
export function unpackInputs(b: ArrayBuffer) { const r = new R(b); r.u8(); const a = []; for (let n = Math.min(8, r.u8()); n > 0; n--) a.push({ seq: r.u32(), mx: (r.u8() - 100) / 100, my: (r.u8() - 100) / 100, x: r.p(), y: r.p(), b: r.u8() & 15, view: r.f() }); return a; }
/** Rounds an input exactly as the wire does, so prediction and host see the same numbers. */
export const quantize = (i: { mx: number; my: number; x: number; y: number }) => { i.mx = Math.round(i.mx * 100) / 100; i.my = Math.round(i.my * 100) / 100; const c = (v: number) => Math.max(-81.9, Math.min(81.9, Math.round(v * 400) / 400)); i.x = c(i.x); i.y = c(i.y); };
export const defOf = (e: { kind: number }) => DEFS[e.kind];
