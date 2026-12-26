import { Mode, Player, World } from '../sim/world';
import { Ev, dist } from '../sim/core';
import { DEFS, K } from '../sim/defs';
import { neutralThink } from '../ai/neutral';
import { botThink } from '../ai/bot';
import { encode, unpackInputs } from './codec';

export interface Seat { name: string; uid: string; bot: number; kind?: number }
export interface Config { seed: number; mode: Mode; seats: Seat[] }
export interface MetaPlayer { n: string; k: number; al: boolean; out: boolean; kl: number; bot: boolean; pl: number; pr: number }
export interface Meta { time: number; pl: MetaPlayer[]; claims?: string; cp?: number; finale: boolean; zero: number; omega: number; winner: number; fm: number }
export interface Post { snap(pid: number, b: ArrayBuffer): void; events(pid: number, e: Ev[]): void; meta(m: Meta): void }

/** Runs the real match. Lives in a worker in the browser, and runs directly in tests. */
export class Host {
  w: World; private seenTracks: Set<number>[] = []; private claimSent = -1; paused = false;
  constructor(public cfg: Config, private post: Post) {
    this.w = new World(cfg.seed, true, cfg.mode); this.w.think = neutralThink; this.w.thinkBot = botThink;
    for (const s of cfg.seats) this.add(s);
  }
  add(s: Seat) { this.seenTracks.push(new Set()); return this.w.addPlayer(s.name, s.uid, s.bot, s.kind ?? -1); }
  input(pid: number, b: ArrayBuffer) {
    const p = this.w.players[pid]; if (!p) return;
    try { for (const i of unpackInputs(b)) { const l = p.q.length ? p.q[p.q.length - 1].seq : p.ack; if (i.seq > l && Number.isFinite(i.view)) p.q.push(i); } } catch { /* malformed packet */ }
    if (p.q.length > 20) p.q.splice(0, p.q.length - 6);
  }
  leave(pid: number) { const p = this.w.players[pid]; if (p) { p.gone = true; p.q.length = 0; } }
  rejoin(pid: number) { const p = this.w.players[pid]; if (p) { p.gone = false; p.q.length = 0; p.ack = 0; this.claimSent = -1; this.seenTracks[pid].clear(); } }
  step() {
    if (this.paused) return; const w = this.w; w.step(); const T = w.tick, evs = w.events.splice(0);
    for (const p of w.players) {
      if (p.bot || p.gone) continue;
      // Seat 0 is on this machine and gets every tick. Remote players get 20 a second.
      if (p.pid === 0 || T % 3 !== 0) this.post.snap(p.pid, encode(w, p));
      const out: Ev[] = []; let eyes: ReturnType<World['eyes']> | null = null; const me = w.ents.get(p.ctrl) ?? p.ent;
      for (const e of evs) {
        if (e.to !== undefined) { if (e.to === p.pid) out.push(e); continue; }
        if (e.g || (e.s !== undefined && (e.s === me.id || e.s === p.ent.id)) || e.t === me.id) { out.push(e); continue; }
        const d = dist(me, e); if (d > 45 && !(e.loud && d < e.loud)) continue;
        eyes ??= w.eyes(p.pid); if (p.out || w.sees(p, e.x, e.y, eyes)) out.push(e);
        else if (e.loud && d < e.loud) out.push({ ...e, s: undefined, t: undefined, d: 'far', c: e.c, a: e.s !== undefined ? w.ents.get(e.s)?.kind : undefined });
      }
      if (T % 8 === p.pid % 8) { const seen = this.seenTracks[p.pid]; eyes ??= w.eyes(p.pid); if (seen.size > 4000) seen.clear(); for (const t of w.tracks) if (!seen.has(t.id) && Math.hypot(t.x - me.x, t.y - me.y) < 24 && w.sees(p, t.x, t.y, eyes)) { seen.add(t.id); out.push({ k: 'track', x: t.x, y: t.y, a: t.a, n: t.kind, r: (T - t.tick) / 30, t: DEFS[t.kind].tier }); } }
      if (out.length) this.post.events(p.pid, out);
    }
    if (T % 15 === 1 || w.over && evs.some(e => e.k === 'over')) this.post.meta(this.meta());
  }
  meta(): Meta {
    const w = this.w, m: Meta = { time: w.time, finale: w.finale, zero: w.zero?.pid ?? -1, omega: w.omega?.pid ?? -1, winner: w.over ? w.winner : -1, fm: w.foodMul, pl: w.players.map((p: Player) => ({ n: p.name, k: p.ent.kind, al: p.alive, out: p.out, kl: p.kills, bot: !!p.bot || p.gone, pl: p.place, pr: Math.round(Math.min(1, p.ent.nut / (w.need(p.ent) || 1)) * 100) || 0 })) };
    if (w.claimDirty !== this.claimSent) { this.claimSent = w.claimDirty; m.claims = w.claims ? packBits(w.claims) : ''; m.cp = w.claimPid; }
    return m;
  }
}
export const packBits = (a: Uint8Array) => { let s = ''; for (let i = 0; i < a.length; i += 6) { let v = 0; for (let k = 0; k < 6; k++) v |= (a[i + k] ? 1 : 0) << k; s += String.fromCharCode(48 + v); } return s; };
export const unpackBits = (s: string, n: number) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = (s.charCodeAt(Math.floor(i / 6)) - 48) >> (i % 6) & 1; return a; };
export { K };
