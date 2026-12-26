import type { Config, Meta } from '../host/host';
import type { Ev } from '../sim/core';
import type { Link } from '../client/client';
import type { LocalHost } from '../client/local';

export const PROTO = 1;
export interface LobbySeat { name: string; uid: string; peer: string; host: boolean; ping: number }
export interface Lobby { seats: LobbySeat[]; bots: number; level: number; playing: boolean }
type Msg = { k: 'hello'; name: string; uid: string; v: number } | { k: 'lobby'; l: Lobby } | { k: 'start'; cfg: Config; pid: number } | { k: 'ev'; e: Ev[] } | { k: 'meta'; m: Meta } | { k: 'no'; why: string } | { k: 'bye' };

/** The one seam between the game and whatever carries its packets. */
export interface Wire { id: string; send(peer: string, m: Msg): void; fast(peer: string, b: ArrayBuffer): void; onMsg: (peer: string, m: Msg) => void; onFast: (peer: string, b: ArrayBuffer) => void; onJoin: (peer: string) => void; onLeave: (peer: string) => void; onFail: (why: string) => void; ping(peer: string): Promise<number>; leave(): void }
const blank = () => ({ onMsg: () => { }, onFast: () => { }, onJoin: () => { }, onLeave: () => { }, onFail: () => { } });

async function trystero(code: string): Promise<Wire> {
  const { joinRoom } = await import('trystero'); const room = joinRoom({ appId: 'maw-of-malthus-v1', password: 'maw' + code, identity: 'none' } as Parameters<typeof joinRoom>[0], code);
  const msg = room.makeAction<string>('m'), bin = room.makeAction<ArrayBuffer>('b'), ch = new Map<string, RTCDataChannel>();
  const w: Wire = { id: '', ...blank(), send: (p, m) => void msg.send(JSON.stringify(m), { target: p }).catch(() => { }),
    fast: (p, b) => { const c = ch.get(p); if (c?.readyState === 'open') { if (c.bufferedAmount < 60000) try { c.send(b); } catch { /* closing */ } } else void bin.send(b, { target: p }).catch(() => { }); },
    ping: p => room.ping(p), leave: () => { ch.forEach(c => c.close()); void room.leave(); } };
  room.onPeerJoin(({ peerId }) => {
    // A second channel that never resends. Both sides open it by number, so it needs no announcement.
    try { const pc = room.getPeers()[peerId]?.connection; if (pc) { const c = pc.createDataChannel('fast', { negotiated: true, id: 101, ordered: false, maxRetransmits: 0 }); c.binaryType = 'arraybuffer'; c.onmessage = e => w.onFast(peerId, e.data); ch.set(peerId, c); } } catch { /* the reliable channel still works */ }
    w.onJoin(peerId);
  });
  room.onPeerLeave(({ peerId }) => { ch.get(peerId)?.close(); ch.delete(peerId); w.onLeave(peerId); });
  msg.onMessage((d, c) => { try { w.onMsg(c.peerId, JSON.parse(d)); } catch { /* not ours */ } }); bin.onMessage((d, c) => { const u = d as unknown as ArrayBuffer | Uint8Array; w.onFast(c.peerId, u instanceof ArrayBuffer ? u : (u.slice().buffer as ArrayBuffer)); });
  room.onError(e => { const s = String((e as any)?.message ?? (e as any)?.code ?? e); if (/full|password|turn|connect/i.test(s)) w.onFail(s); }); return w;
}
/** Same-browser stand-in for tests: ?net=tab&lag=100&loss=0.05 */
function tabs(code: string): Wire {
  const q = new URLSearchParams(location.search), lag = Number(q.get('lag') ?? 0) / 2, loss = Number(q.get('loss') ?? 0), id = Math.random().toString(36).slice(2), bc = new BroadcastChannel('maw' + code), known = new Set<string>(); const later = (f: () => void) => lag ? setTimeout(f, lag * (.85 + Math.random() * .3)) : f();
  let tail = 0; const w: Wire = { id, ...blank(), send: (p, m) => { const at = tail = Math.max(tail, performance.now() + lag); setTimeout(() => bc.postMessage({ to: p, from: id, m }), at - performance.now()); }, fast: (p, b) => { if (Math.random() >= loss) later(() => bc.postMessage({ to: p, from: id, b })); }, ping: async () => lag * 2, leave: () => { bc.postMessage({ from: id, bye: 1 }); setTimeout(() => bc.close(), 50); } };
  const meet = (p: string) => { if (!known.has(p)) { known.add(p); bc.postMessage({ from: id, hi: 1 }); w.onJoin(p); } };
  bc.onmessage = ({ data: d }) => { if (d.hi) { meet(d.from); return; } if (d.bye) { if (known.delete(d.from)) w.onLeave(d.from); return; } if (d.to !== id) return; meet(d.from); if (d.m) w.onMsg(d.from, d.m); else w.onFast(d.from, d.b); }; setTimeout(() => bc.postMessage({ from: id, hi: 1 }), 30); addEventListener('pagehide', () => bc.postMessage({ from: id, bye: 1 })); return w;
}
const open = (code: string) => new URLSearchParams(location.search).get('net') === 'tab' ? Promise.resolve(tabs(code)) : trystero(code);
export const makeCode = () => { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(5)); return [...r].map(v => a[v % a.length]).join(''); };
export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
const cleanName = (s: unknown) => String(s ?? '').replace(/[^\p{L}\p{N} _.'-]/gu, '').trim().slice(0, 14) || 'Guest';

export class HostRoom {
  lobby: Lobby; onLobby: (l: Lobby) => void = () => { }; private host: LocalHost | null = null; private cfg: Config | null = null; private pids = new Map<string, number>(); private timer = 0; onNote: (s: string) => void = () => { };
  constructor(public code: string, private w: Wire, name: string, uid: string) {
    this.lobby = { seats: [{ name: cleanName(name), uid, peer: w.id, host: true, ping: 0 }], bots: 2, level: 2, playing: false };
    w.onJoin = p => this.w.send(p, { k: 'lobby', l: this.lobby }); w.onFail = s => this.onNote(s); w.onFast = (p, b) => { const i = this.pids.get(p); if (i !== undefined) this.host?.input(i, b); };
    w.onLeave = p => { const i = this.pids.get(p); if (i !== undefined) { this.pids.delete(p); this.host?.post('leave', i); } const s = this.lobby.seats.find(s => s.peer === p); if (s) this.onNote(s.name + (this.lobby.playing ? ' dropped. A bot is filling in.' : ' left.')); this.lobby.seats = this.lobby.seats.filter(s => s.peer !== p); this.share(); };
    w.onMsg = (p, m) => {
      if (m.k !== 'hello') return; if (m.v !== PROTO) { w.send(p, { k: 'no', why: 'You and the host have different versions. Both should reload the page.' }); return; } const uid = String(m.uid).slice(0, 40);
      if (this.cfg && this.lobby.playing) { const i = this.cfg.seats.findIndex(s => s.uid === uid && !s.bot); if (i < 0) { w.send(p, { k: 'no', why: 'This match has already started. Try again when it ends.' }); return; } this.pids.set(p, i); this.host?.post('rejoin', i); this.seat(p, m.name, uid); w.send(p, { k: 'start', cfg: this.cfg, pid: i }); this.onNote(cleanName(m.name) + ' is back.'); return; }
      if (this.lobby.seats.length >= 6 && !this.lobby.seats.some(s => s.uid === uid)) { w.send(p, { k: 'no', why: 'This room is full.' }); return; } this.seat(p, m.name, uid);
    };
    this.timer = window.setInterval(() => { for (const s of this.lobby.seats) if (!s.host) w.ping(s.peer).then(v => { s.ping = Math.round(v); }).catch(() => { }); if (!this.lobby.playing) this.share(); }, 2500);
  }
  private seat(p: string, name: string, uid: string) { this.lobby.seats = this.lobby.seats.filter(s => s.peer !== p && s.uid !== uid); let n = cleanName(name); for (let i = 2; this.lobby.seats.some(s => s.name === n); i++) n = cleanName(name).slice(0, 12) + ' ' + i; this.lobby.seats.push({ name: n, uid, peer: p, host: false, ping: 0 }); this.share(); }
  share() { this.lobby.bots = Math.max(this.lobby.seats.length < 2 ? 1 : 0, Math.min(this.lobby.bots, 6 - this.lobby.seats.length)); for (const s of this.lobby.seats) if (!s.host) this.w.send(s.peer, { k: 'lobby', l: this.lobby }); this.onLobby(this.lobby); }
  begin(cfg: Config, h: LocalHost) {
    this.cfg = cfg; this.host = h; this.pids.clear(); this.lobby.playing = true; this.lobby.seats.forEach((s, i) => { if (!s.host) { this.pids.set(s.peer, i); this.w.send(s.peer, { k: 'start', cfg, pid: i }); } });
    const peer = (pid: number) => { for (const [p, i] of this.pids) if (i === pid) return p; return null; }; h.route = (pid, k, d) => { const p = peer(pid); if (p) k === 'snap' ? this.w.fast(p, d) : this.w.send(p, { k: 'ev', e: d }); }; h.onMeta = m => { for (const p of this.pids.keys()) this.w.send(p, { k: 'meta', m }); };
  }
  finish() { this.lobby.playing = false; this.cfg = null; this.host = null; this.pids.clear(); this.share(); }
  close() { clearInterval(this.timer); for (const s of this.lobby.seats) if (!s.host) this.w.send(s.peer, { k: 'bye' }); setTimeout(() => this.w.leave(), 120); }
}
export class GuestRoom {
  lobby: Lobby | null = null; hostPeer = ''; onLobby: (l: Lobby) => void = () => { }; onStart: (cfg: Config, pid: number, link: Link) => void = () => { }; onEnd: (why: string) => void = () => { }; onNote: (s: string) => void = () => { }; private link: Link | null = null; private lost = 0; private wait = 0; private dead = false;
  constructor(public code: string, private w: Wire, private name: string, private uid: string) {
    w.onJoin = p => { if (!this.dead) this.hello(p); }; w.onFail = s => this.onNote(s); this.wait = window.setTimeout(() => { if (!this.hostPeer) this.end('No room answered to ' + code + '. Check the code, and that the host still has the page open. Some strict networks also block direct connections.'); }, 25000);
    w.onLeave = p => { if (p !== this.hostPeer || this.dead) return; this.hostPeer = ''; this.onNote('Connection lost. Trying to get back…'); this.lost = window.setTimeout(() => this.end('The host left, so the match is over.'), 12000); };
    w.onFast = (p, b) => { if (p === this.hostPeer) this.link?.onSnap?.(b); };
    w.onMsg = (p, m) => { if (this.dead) return; switch (m.k) { case 'lobby': clearTimeout(this.wait); clearTimeout(this.lost); if (this.hostPeer !== p) { this.hostPeer = p; } this.lobby = m.l; this.onLobby(m.l); break; case 'start': { clearTimeout(this.wait); clearTimeout(this.lost); this.hostPeer = p; const l: Link = this.link = { remote: true, send: b => this.w.fast(this.hostPeer, b), close: () => { this.link = null; } }; this.onStart(m.cfg, m.pid, l); break; } case 'ev': if (p === this.hostPeer) this.link?.onEvents?.(m.e); break; case 'meta': if (p === this.hostPeer) this.link?.onMeta?.(m.m); break; case 'no': this.end(m.why); break; case 'bye': if (p === this.hostPeer) this.end('The host closed the room.'); } };
  }
  private hello(p: string) { this.w.send(p, { k: 'hello', name: this.name, uid: this.uid, v: PROTO }); }
  ping() { return this.hostPeer ? this.w.ping(this.hostPeer) : Promise.resolve(0); }
  private end(why: string) { if (this.dead) return; this.close(); this.onEnd(why); }
  close() { this.dead = true; clearTimeout(this.wait); clearTimeout(this.lost); this.w.leave(); }
}
export const openHost = async (code: string, name: string, uid: string) => new HostRoom(code, await open(code), name, uid);
export const openGuest = async (code: string, name: string, uid: string) => new GuestRoom(code, await open(code), name, uid);
