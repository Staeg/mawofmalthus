import { A_EVO, A_NONE, BIG, BLOOM, CN, CS, DT, Ev, FRUIT, FUNGUS, I_CORPSE, I_FRUIT, I_MUTAGEN, I_NEST, I_SNARE, Input, LEAF, LICHEN, NEED, PRED_TICKS_MAX, REED, ROT, Rng, SPARK, TAU, TPS, WR, clamp, dist, idle, wrap } from './core';
import { MapData, blockedAt, collide, genMap, inWater, los, obstaclesNear, JUNGLE, O_BUSH, O_TREE, cell, heightAt } from './map';
import { DEFS, K, PLAYABLE, TIERS } from './defs';
import { FOODS, FRESH, PLANT_TIER, bored, dietMul, foodOf } from './food';
import { Ent, stepActor, stopAct } from './actor';

export interface Item { id: number; t: number; kind: number; x: number; y: number; n: number; max: number; born: number; pid: number; own: number; seen?: number; /** Steps from the end of a hedge. */ e?: number }
export interface Track { id: number; x: number; y: number; a: number; kind: number; tick: number }
export interface Player {
  pid: number; name: string; uid: string; bot: number; ent: Ent; ctrl: number; ess: number[]; scalps: number[];
  alive: boolean; out: boolean; respawn: number; kills: number; deaths: number; place: number; hist: number[];
  q: Input[]; last: Input; ack: number; view: number; brain: any; gone: boolean; dealt: number;
}
export type Mode = 'match' | 'practice' | 'tutorial';
export interface HitOpts { kb?: number; slow?: number; stun?: number; poi?: number; venom?: number; exec?: number; back?: number; any?: number; noRew?: number; quiet?: number }
const ageOf = (w: { tick: number }, it: Item) => (w.tick - it.born) * DT;
const COUNT_SCALPS = (s: number[]) => s[0] + s[1] + s[2] + s[3];
export { FRESH };
export const CORPSE_LIFE = 80;
export const FOOD_ESS = (it: Item, age: number) => it.t === I_FRUIT ? FOODS[it.kind].ess : it.t === I_CORPSE ? (age > FRESH ? ROT : DEFS[it.kind].neutral ? DEFS[it.kind].ess : 0) : 0;

export class World {
  tick = 0; map: MapData; ents = new Map<number, Ent>(); items = new Map<number, Item>(); players: Player[] = [];
  events: Ev[] = []; tracks: Track[] = []; rng: Rng; nid = 1;
  claims: Uint8Array | null = null; claimPid = -1; claimN = 0; claimDirty = 0;
  finale = false; maw = WR + 6; over = false; winner = -1; zero: Ent | null = null; omega: Ent | null = null; foodMul = 1; needMul = 1;
  replay = false; think: (w: World, e: Ent) => Input = idle; thinkBot: (w: World, p: Player) => Input = idle;
  /** Recent sounds, for wild creatures to hear. */
  noises: { x: number; y: number; r: number; t: number; s: number }[] = [];
  private onceKey = new Map<number, Set<number>>();
  constructor(public seed: number, public auth: boolean, public mode: Mode = 'match', map?: MapData) {
    this.map = map ?? genMap(seed, mode !== 'match'); this.rng = new Rng(seed ^ 0x5bd1e995);
    if (auth) this.populate();
  }
  get time() { return this.tick * DT; }
  emit(ev: Ev) {
    if (this.replay) return; this.events.push(ev); if (!this.auth || ev.k === 'chomp' || ev.k === 'far') return;
    const s = ev.k === 'hit' ? this.ents.get(ev.s ?? -1) : undefined, r = ev.k === 'hit' ? { stalk: 5, avoid: 8, opp: 13, brawl: 20 }[DEFS[s?.kind ?? 0].temper ?? 'opp'] : Math.min(30, ev.loud ?? 0); if (r > 0) this.noise(ev.x, ev.y, r, ev.s);
  }
  noise(x: number, y: number, r: number, s = 0) { this.noises.push({ x, y, r, t: this.tick, s }); }
  /** The nearest recent sound this creature did not make itself. `ear` scales how far it hears. */
  heard(e: Ent, ear = 1) { let b = null, bd = 1e9; for (const n of this.noises) { const d = dist(n, e); if (n.s !== e.id && d < n.r * ear && d < bd) { bd = d; b = n; } } return b; }

  // ---------- setup ----------
  populate() {
    const ripe = new Map<number, boolean>();
    if (this.mode !== 'tutorial') for (const f of this.map.plants) { if (!ripe.has(f.g)) ripe.set(f.g, this.rng.next() < .7); const it = this.plant(f.f, f.x, f.y, f.g); it.e = f.e; if (!ripe.get(f.g)) it.n = 0; it.seen = this.rng.range(8, 30); }
    if (this.mode === 'match') for (let i = 0; i < DEFS.length; i++) { const a = DEFS[i].ai; if (a) for (let k = 0; k < a.count; k += a.group ?? 1) this.spawnNeutral(i, true); }
    if (this.mode === 'match') for (let k = 0; k < 16; k++) this.remains();
  }
  addPlayer(name: string, uid: string, bot = 0, kind = -1) {
    if (kind < 0) { const used = new Set(this.players.map(p => p.ent.kind)); const free = TIERS[1].filter(k => !used.has(k)); kind = this.rng.pick(free.length ? free : TIERS[1]); }
    const e = new Ent(); e.id = this.nid++; e.pid = this.players.length;
    const p: Player = { pid: e.pid, name, uid, bot, ent: e, ctrl: e.id, ess: [0, 0, 0, 0], scalps: [0, 0, 0, 0], alive: true, out: false, respawn: 0, kills: 0, deaths: 0, place: 0, hist: [kind], q: [], last: idle(), ack: 0, view: 0, brain: null, gone: false, dealt: 0 };
    this.players.push(p); this.setKind(e, kind); this.placePlayer(p); return p;
  }
  setKind(e: Ent, kind: number) {
    const p = e.pid >= 0 ? this.players[e.pid] : null; const d = DEFS[kind];
    e.kind = kind; e.act = A_NONE; e.actT = 0; e.cd1 = e.cd2 = e.cd3 = 0; e.stun = e.slowT = e.poi = e.poiT = e.boost = e.brace = e.haste = e.dotT = e.mark = e.carry = e.poss = 0; e.idle = 0; e.hoard = 0; e.nx = e.ny = 999; e.ate = e.grit = e.ateN = 0; e.ateF = -1;
    const s = p?.scalps ?? [0, 0, 0, 0];
    e.mDmg = 1 + .05 * s[0]; e.mSpd = 1 + .03 * s[2]; e.mCd = 1 - .07 * s[3];
    e.maxHp = d.hp * (1 + .07 * s[1]); e.hp = e.maxHp; e.stA = K.traveler; e.stB = K.crimson; e.inv = 1.2;
    if (d.key === 'zero' && this.auth && p) { this.zero = e; }
    if (d.key === 'omega') this.omega = e;
    if (d.key === 'ultimate' && this.auth && !this.claims) { this.claims = new Uint8Array(CN * CN); this.claimPid = e.pid; this.claimN = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) this.claim(e.x + i * CS, e.y + j * CS); }
  }
  placePlayer(p: Player) {
    const e = p.ent; let best = this.map.spawns[0], bs = -1;
    for (const s of this.map.spawns) {
      let m = 60; for (const q of this.players) if (q !== p && this.ents.has(q.ent.id)) m = Math.min(m, dist(q.ent, s));
      for (const t of this.ents.values()) if (t.pid < 0 && DEFS[t.kind].tier >= 2 && dist(t, s) < 14) m -= 14;
      m += this.rng.next() * 12; if (Math.hypot(s.x, s.y) > this.maw - 4) m -= 100; if (m > bs || bs < 0) { bs = m; best = s; }
    }
    e.x = best.x; e.y = best.y; e.vx = e.vy = 0; e.face = Math.atan2(-e.y, -e.x); e.hp = e.maxHp; e.dead = false; e.inv = 2; e.hurtT = 99; e.act = 0; e.stun = 0; e.dotT = 0; e.poi = 0;
    e.hx.fill(e.x); e.hy.fill(e.y); this.ents.set(e.id, e); p.alive = true; p.ctrl = e.id;
  }
  item(t: number, kind: number, x: number, y: number, n: number, pid: number, own = 0): Item { const it = { id: this.nid++ & 0xffff, t, kind, x, y, n, max: n, born: this.tick, pid, own }; this.items.set(it.id, it); return it; }
  plant(f: number, x: number, y: number, g = 0): Item { const it = this.item(I_FRUIT, f, x, y, FOODS[f].n, -1, g); it.max = FOODS[f].n; return it; }
  private growTime(it: Item) { const g = FOODS[it.kind].grow; return it.kind === LEAF ? g[0] + (it.e ?? 0) * 2.5 : this.rng.range(g[0], g[1]); } // hedges come back from their ends
  /** Takes one bite from a plant and starts it growing back. Fungus does not return. */
  graze(it: Item) { it.n--; if (it.kind === FUNGUS && it.n < 1) this.items.delete(it.id); else if (!(it.seen! > 0) || it.n === it.max - 1) it.seen = this.growTime(it); }
  /** A corpse that darkened leaves fungus behind, more for a bigger body. */
  private rot(c: Item) { this.items.delete(c.id); if ((this.tick - c.born) * DT < FRESH) return; let n = 0; for (const i of this.items.values()) if (i.t === I_FRUIT && i.kind === FUNGUS) n++; for (let k = 1 + +(c.max > 30) + +(c.max > 70); k > 0 && n < 45; k--, n++) { const s = this.freeSpot(c.x, c.y, .3, 1.9, .3), f = this.plant(FUNGUS, s.x, s.y); f.n = 0; f.seen = this.growTime(f); } }
  freeSpot(cx: number, cy: number, r0: number, r1: number, cr: number) {
    for (let k = 0; k < 40; k++) { const a = this.rng.range(0, TAU), r = this.rng.range(r0, r1), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (!blockedAt(this.map, x, y, cr + .3) && Math.hypot(x, y) < Math.min(WR - 2, this.maw - 2)) return { x, y }; }
    return { x: cx, y: cy };
  }
  /** Something that died of natural causes, already dark. Keeps scavengers fed between fights. */
  private remains() { const s = this.freeSpot(0, 0, 8, WR - 8, 1); if (inWater(this.map, s.x, s.y) || this.players.some(p => p.alive && dist(p.ent, s) < 24)) return; const k = this.rng.pick([K.mite, K.geode, K.hind, K.monolith, K.watcher]); this.corpse(k, s.x, s.y, DEFS[k].nut).born = this.tick - Math.round((FRESH + this.rng.range(1, 18)) * TPS); }
  spawnActor(kind: number, x: number, y: number, pid = -1): Ent {
    const e = new Ent(), d = DEFS[kind]; e.id = this.nid++ & 0xffff; e.kind = kind; e.pid = pid; e.x = x; e.y = y; e.hp = e.maxHp = d.hp; e.face = this.rng.range(-3, 3); e.born = this.tick;
    e.hx.fill(x); e.hy.fill(y); e.ai = { hx: x, hy: y }; if (DEFS[kind].ai?.style === 'lurk') e.cloak = 1; this.ents.set(e.id, e); return e;
  }
  spawnNeutral(kind: number, init = false) {
    const d = DEFS[kind], g = d.ai!.group ?? 1; let s = { x: 0, y: 0 };
    const homes = this.homes(d.ai!.home);
    for (let k = 0; k < 40; k++) {
      const h = homes.length && k < 32 ? this.rng.pick(homes) : null; if (h && Math.hypot(h.x, h.y) > this.maw - 4) continue;
      s = h ? this.freeSpot(h.x, h.y, 1.5, 5, d.r) : this.freeSpot(0, 0, d.tier >= 3 ? 20 : 4, WR - 6, d.r); if (inWater(this.map, s.x, s.y) && k < 30) continue;
      if (d.tier >= 3 && k < 12 && kind === K.reclaimer && dist(s, this.map.peak) > 24) continue;
      const lim = init ? (d.tier >= 2 ? 20 : 5) : 26;
      const pts = init ? this.map.spawns : this.players.filter(p => p.alive).map(p => p.ent);
      if (pts.every(p => dist(p, s) > lim)) break;
    }
    const pack = this.nid;
    for (let i = 0; i < g; i++) { const q = i ? this.freeSpot(s.x, s.y, .8, 2.5, d.r) : s, e = this.spawnActor(kind, q.x, q.y); e.ai.pack = pack; e.ai.size = g; if (kind === K.reclaimer) { e.ai.nest = this.item(I_NEST, kind, q.x, q.y, 1, -1, e.id).id; this.corpse(K.watcher, q.x + 1, q.y, 90); } }
  }
  private homeCache = new Map<string, { x: number; y: number }[]>();
  /** Every place of a kind that a wild creature could call home. */
  homes(h?: string) {
    if (!h) return []; let l = this.homeCache.get(h); if (l) return l; const m = this.map, P = (f: number) => m.plants.filter(p => p.f === f);
    l = h === 'water' ? P(REED) : h === 'leaf' ? P(LEAF).filter(p => p.e > 0) : h === 'crystal' ? P(LICHEN) : h === 'fruit' ? P(FRUIT) : h === 'tree' ? m.obs.filter(o => o.t === O_TREE) : h === 'bush' ? m.obs.filter(o => o.t === O_BUSH) : [m.peak];
    this.homeCache.set(h, l); return l;
  }
  corpse(kind: number, x: number, y: number, n: number) { const c = this.item(I_CORPSE, kind, x, y, n, -1); const p = { x, y }; collide(this.map, p, .4); c.x = p.x; c.y = p.y; return c; }

  // ---------- queries ----------
  team(e: Ent) { return e.pid >= 0 ? e.pid : this.zero && DEFS[e.kind].neutral && e.kind !== K.dummy ? this.zero.pid : -1; }
  foe(a: Ent, b: Ent, any = 0) { if (a === b || b.dead) return false; const t = this.team(a), u = this.team(b); return t !== u || (t === -1 && any > 0); }
  posAt(t: Ent, back: number) { if (!this.auth || back <= 0) return t; const i = (this.tick - Math.min(back, PRED_TICKS_MAX)) & 7; return { x: t.hx[i], y: t.hy[i] }; }
  foodNear(e: Ent) {
    if (this.full(e)) return null; let b: Item | null = null, bs = -99; const rr = DEFS[e.kind].r + 1.2;
    for (const it of this.items.values()) { const d = dist(e, it); if (d > rr || !this.edible(e, it)) continue; const s = this.worth(e, it) * 9 - d; if (s > bs) { bs = s; b = it; } }
    return b;
  }
  /** Ready to evolve, so more food would be wasted. */
  full(e: Ent) { return !e.owner && DEFS[e.kind].tier < 4 && e.nut >= this.need(e); }
  /** Can be eaten right now. Greed never eats what it carries or keeps in its nest. */
  edible(e: Ent, it: Item) { if (it.t === I_FRUIT) return it.n >= 1; if (it.t === I_MUTAGEN) return true; return it.t === I_CORPSE && it.n > 0 && !(e.kind === K.greed && (it.id === e.carry || Math.hypot(it.x - e.nx, it.y - e.ny) < 7)); }
  /** How well this item suits this creature's diet: 1, 2 or 3. */
  worth(e: Ent, it: Item) { return dietMul(e, foodOf(it, (this.tick - it.born) * DT)); }
  corpseNear(e: Ent, r: number) { let b: Item | null = null, bd = r + DEFS[e.kind].r; for (const it of this.items.values()) if (it.t === I_CORPSE && it.n > 0) { const d = dist(e, it); if (d < bd) { bd = d; b = it; } } return b; }
  playerOf(e: Ent) { return e.pid >= 0 ? this.players[e.pid] : undefined; }
  sight(e: Ent) {
    let s = DEFS[e.kind].sight; if (e.kind === K.eye) return s; if (e.kind === K.splitter && e.owner) s = 8;
    if (this.map.biome[cell(e.x, e.y)] === JUNGLE && !this.map.arena && s > 7) s *= .78;
    return s * (1 + clamp(heightAt(this.map, e.x, e.y), 0, 14) * .018);
  }
  /** Everything this player sees from: x, y, radius, and whether line of sight applies. */
  eyes(pid: number) {
    const o: { x: number; y: number; r: number; l: boolean }[] = [];
    for (const e of this.ents.values()) if (this.team(e) === pid && !e.dead) o.push({ x: e.x, y: e.y, r: e.pid === pid ? this.sight(e) : 7, l: e.kind !== K.eye });
    return o;
  }
  sees(p: Player, x: number, y: number, eyes = this.eyes(p.pid)) {
    for (const s of eyes) { const d = Math.hypot(s.x - x, s.y - y); if (d < s.r && (!s.l || d < 1.5 || los(this.map, s.x, s.y, x, y))) return true; }
    return this.claims !== null && this.claimPid === p.pid && this.claimed(x, y);
  }
  visible(p: Player, t: Ent, eyes = this.eyes(p.pid)) {
    if (this.team(t) === p.pid || p.out) return true; if (this.mode === 'tutorial') return true; // lessons must never lose their target in the fog
    if (t.reveal > 0 && t.by === p.pid + 1) return true;
    const me = p.ent; if (me.mark === t.id && dist(me, t) < 40) return true;
    if (t.cloak && !eyes.some(s => Math.hypot(s.x - t.x, s.y - t.y) < 4.5)) return false;
    return this.sees(p, t.x, t.y, eyes);
  }

  // ---------- damage ----------
  hitArc(e: Ent, range: number, arc: number, dmg: number, o: HitOpts = {}) {
    let n = 0; const R = range + DEFS[e.kind].r;
    for (const t of this.ents.values()) {
      if (!this.foe(e, t, o.any)) continue; const p = this.posAt(t, e.rew), r = DEFS[t.kind].r || .5, dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
      if (d - r > R) continue; const slack = Math.atan2(r, Math.max(.3, d));
      if (d > r + .4 && Math.abs(wrap(Math.atan2(dy, dx) - e.actA)) > arc / 2 + slack) continue;
      this.hurt(t, dmg, e, o); n++;
    }
    return n;
  }
  hitCircle(e: Ent, x: number, y: number, r: number, dmg: number, o: HitOpts = {}) {
    let n = 0;
    for (const t of this.ents.values()) { if (!this.foe(e, t, o.any)) continue; const p = o.noRew ? t : this.posAt(t, e.rew); if (Math.hypot(p.x - x, p.y - y) < r + DEFS[t.kind].r) { this.hurt(t, dmg, e, o, x, y); n++; } }
    return n;
  }
  hitLine(e: Ent, len: number, w: number, dmg: number, o: HitOpts = {}) {
    const c = Math.cos(e.actA), s = Math.sin(e.actA);
    for (const t of this.ents.values()) {
      if (!this.foe(e, t, o.any)) continue; const p = this.posAt(t, e.rew), dx = p.x - e.x, dy = p.y - e.y, u = dx * c + dy * s, v = Math.abs(-dx * s + dy * c), r = DEFS[t.kind].r || .5;
      if (u > -r && u < len + r + DEFS[e.kind].r && v < w + r && los(this.map, e.x, e.y, p.x, p.y)) this.hurt(t, dmg, e, o);
    }
  }
  /** Contact damage during a dash: each target is hit once per action. */
  hitOnce(e: Ent, r: number, dmg: number, o: HitOpts = {}) {
    let s = this.onceKey.get(e.id); if (!s) { s = new Set(); this.onceKey.set(e.id, s); }
    for (const t of this.ents.values()) { if (!this.foe(e, t, o.any) || s.has(t.id)) continue; const p = this.posAt(t, e.rew); if (Math.hypot(p.x - e.x, p.y - e.y) < r + DEFS[t.kind].r) { s.add(t.id); this.hurt(t, dmg, e, o); } }
  }
  clearOnce(e: Ent) { this.onceKey.delete(e.id); }
  beamLen(e: Ent, len: number) {
    const c = Math.cos(e.actA), s = Math.sin(e.actA); let L = len;
    obstaclesNear(this.map, e.x + c * len / 2, e.y + s * len / 2, len / 2 + 4, o => { if (!o.solid) return; const dx = o.x - e.x, dy = o.y - e.y, u = dx * c + dy * s, v = Math.abs(-dx * s + dy * c); if (u > 0 && v < o.r) L = Math.min(L, Math.max(.5, u - Math.sqrt(o.r * o.r - v * v))); });
    return L;
  }
  beam(e: Ent, len: number, dmg: number) {
    const L = this.beamLen(e, len), c = Math.cos(e.actA), s = Math.sin(e.actA); let b: Ent | null = null, bu = L;
    for (const t of this.ents.values()) { if (!this.foe(e, t)) continue; const p = this.posAt(t, e.rew), dx = p.x - e.x, dy = p.y - e.y, u = dx * c + dy * s, v = Math.abs(-dx * s + dy * c); if (u > 0 && u < bu + DEFS[t.kind].r && v < .55 + DEFS[t.kind].r) { bu = u; b = t; } }
    if (b) this.hurt(b, dmg, e, { kb: .8, quiet: 1 });
    e.vx -= c * 1.1; e.vy -= s * 1.1;
  }
  hurt(t: Ent, dmg: number, src: Ent | null, o: HitOpts = {}, fx = src?.x ?? t.x, fy = src?.y ?? t.y) {
    if (t.dead) return;
    if (t.inv > 0 && src) { this.emit({ k: 'dodge', x: t.x, y: t.y, s: src.id, t: t.id }); return; }
    if (src) {
      dmg *= src.mDmg * (src.boost > 0 ? 2.5 : 1);
      if (src.kind === K.greed && Math.hypot(src.x - src.nx, src.y - src.ny) < 18) dmg *= 1 + .1 * Math.min(5, src.hoard);
      if (o.exec) dmg += o.exec * (t.maxHp - t.hp);
      if (o.back && Math.abs(wrap(Math.atan2(src.y - t.y, src.x - t.x) - t.face)) > 1.5) dmg *= o.back;
    }
    if (t.brace > 0) dmg *= .3; if (t.sealed > 0) dmg *= .06;
    let b = 0; const tm = src && DEFS[src.kind].temper;
    if (tm === 'opp' && this.hurting(src!, t)) { dmg *= 1.25; b = 1; } else if (tm === 'stalk') { if (this.unaware(src!, t)) { dmg *= 1.7; b = 2; } else dmg *= .93; }
    if (t.grit > 0) dmg *= 1 - .35 * t.grit;
    const heavy = dmg / t.maxHp;
    this.emit({ k: 'hit', b, x: t.x, y: t.y, s: src?.id, t: t.id, n: Math.round(dmg), a: Math.atan2(t.y - fy, t.x - fx), c: o.quiet, r: heavy });
    if (!this.auth) return;
    t.hp -= dmg; t.hurtT = 0; t.cloak = 0; t.clash = this.tick; if (src) { t.foe = src.id; src.clash = this.tick; }
    if (src) {
      t.ai && (t.ai.hit = src.id); const sp = this.playerOf(src) ?? (this.zero && this.team(src) === this.zero.pid ? this.players[this.zero.pid] : undefined);
      if (sp) { (t as any).lastP = sp.pid + 1; (t as any).lastPT = this.tick; sp.dealt += dmg; if (DEFS[t.kind].nut > 0) this.feed(sp, Math.min(dmg, t.maxHp) * .06, SPARK, true); if (src.kind === K.envy && src === sp.ent) this.envy(src, t.kind); }
      if (o.kb && !DEFS[t.kind].still) { const m = clamp(1.6 / DEFS[t.kind].mass, .12, 1.8) * (t.brace > 0 ? .2 : 1), l = Math.hypot(t.x - fx, t.y - fy) || 1; t.vx += (t.x - fx) / l * o.kb * m * 1.6; t.vy += (t.y - fy) / l * o.kb * m * 1.6; }
      if (o.slow) { t.slow = Math.max(t.slowT > 0 ? t.slow : 0, o.slow); t.slowT = 1.6; }
      if (o.stun && !t.brace) t.stun = Math.max(t.stun, o.stun);
      if (o.poi) { t.poi = Math.min(6, t.poi + 1); t.poiT = 5; t.slow = Math.min(.5, .18 + .05 * t.poi); t.slowT = 2; }
      if (o.venom) { t.dotV = 5 + 5 * t.poi; t.dotT = 4; t.dotBy = src.id; t.poi = 0; }
    }
    if (t.hp <= 0) this.kill(t, src);
  }
  /** Wounded, or busy with somebody else. */
  hurting(src: Ent, t: Ent) { return t.hp < t.maxHp * .6 || (t.foe > 0 && t.foe !== src.id && t.hurtT < 3); }
  /** Asleep, or untouched, unalarmed and looking elsewhere. */
  unaware(src: Ent, t: Ent) { if (t.nap) return true; const a = t.ai; if (t.hurtT < 3 || DEFS[t.kind].still || (a && (a.fear > this.tick || a.hit || a.lock))) return false; return Math.abs(wrap(Math.atan2(src.y - t.y, src.x - t.x) - t.face)) > 1.4; }
  kill(t: Ent, src: Ent | null) {
    t.dead = true; const d = DEFS[t.kind], p = t.owner ? undefined : this.playerOf(t);
    let kp = src ? this.playerOf(src) ?? (this.zero && this.team(src) === this.zero.pid ? this.players[this.zero.pid] : undefined) : undefined;
    if (!kp && (t as any).lastP && this.tick - (t as any).lastPT < 8 * TPS) kp = this.players[(t as any).lastP - 1];
    if (kp && kp.pid === t.pid) kp = undefined;
    if (src?.ai && src.pid < 0) src.ai.fed = this.tick;
    this.emit({ k: 'die', x: t.x, y: t.y, t: t.id, s: src?.id, n: t.kind, loud: d.tier >= 2 || p ? 45 : 16 });
    this.ents.delete(t.id); this.onceKey.delete(t.id);
    if (d.nut > 0 && !t.owner) this.corpse(t.kind, t.x, t.y, d.nut * (p ? 1 + .15 * Math.min(1, t.nut / 100) : src && this.team(src) === -1 ? .7 : 1)); // a wild hunter eats part of its kill
    if (this.zero === t) { this.zero = null; } if (this.omega === t) this.omega = null;
    for (const q of this.players) if (q.ctrl === t.id && q.ent !== t) { q.ctrl = q.ent.id; q.ent.poss = 0; }
    if (p && p.ent === t) {
      p.alive = false; p.deaths++; if (kp) kp.kills++; t.poss = 0; p.ctrl = t.id;
      if (t.kind === K.ultimate) { this.claims = null; this.claimDirty++; for (const x of [...this.ents.values()]) if (x.kind === K.tentacle && x.pid === p.pid) this.ents.delete(x.id); }
      for (const x of [...this.ents.values()]) if (x.pid === p.pid && (x.kind === K.eye || x.owner)) this.ents.delete(x.id);
      this.emit({ k: 'kill', x: t.x, y: t.y, n: p.pid, t: kp ? kp.pid : -1, d: src ? DEFS[src.kind].name : Math.hypot(t.x, t.y) > this.maw ? 'The Maw' : 'Poison', g: 1, c: this.finale ? 1 : 0 });
      if (this.finale && this.mode === 'match') { p.out = true; p.place = this.players.filter(q => !q.out).length + 1; this.checkEnd(); }
      else { p.respawn = 5; t.nut *= .5; for (let i = 0; i < 4; i++) p.ess[i] *= .5; }
    }
  }
  checkEnd() {
    if (this.over || this.players.length < 2) return; const l = this.players.filter(p => !p.out);
    if (l.length <= 1) { this.over = true; const w = l[0] ?? this.players.find(p => p.place === 1) ?? this.players[0]; w.place = 1; this.winner = w.pid; this.emit({ k: 'over', x: w.ent.x, y: w.ent.y, n: w.pid, g: 1 }); }
  }

  // ---------- food and evolution ----------
  need(e: Ent) { return NEED[DEFS[e.kind].tier] * this.needMul; }
  /** `mul` is the diet bonus. It speeds up growth but not essence, so a favourite food never decides your evolution for you. */
  feed(p: Player, n: number, ess: number, quiet = false, mul = 1) {
    if (!p.alive) return; const e = p.ent; n *= this.foodMul;
    e.nut = Math.min(e.nut + n * mul, DEFS[e.kind].tier === 4 ? 2000 : this.need(e)); p.ess[ess] += n;
    if (!quiet) { e.hp = Math.min(e.maxHp, e.hp + n * .55); this.emit({ k: 'food', x: e.x, y: e.y, s: e.id, n: Math.round(n * mul), c: ess, r: mul, to: p.pid }); }
    if (e.kind === K.zero && !quiet) { e.hoard += n; while (e.hoard > 30) { e.hoard -= 30; if (this.puppets().length < 60) { const k = this.rng.pick(e.nut > 200 ? [K.lurker, K.furnace, K.coil, K.watcher] : [K.mite, K.watcher, K.lurker]); const s = this.freeSpot(e.x, e.y, 2, 5, 1); this.spawnActor(k, s.x, s.y); this.emit({ k: 'ring', x: s.x, y: s.y, r: 2, c: 0xfff0c2 }); } } }
  }
  chomp(e: Ent) {
    const it = this.foodNear(e); if (!it) return;
    this.emit({ k: 'chomp', x: it.x, y: it.y, s: e.id, n: it.t, c: it.kind, loud: 9 }); if (!this.auth) return;
    const p = this.playerOf(e); if (!p) return;
    if (it.t === I_MUTAGEN) { this.items.delete(it.id); const o = TIERS[DEFS[e.kind].tier].filter(k => k !== e.kind && k !== K.ultimate && k !== K.zero); const nut = e.nut, h = e.hp / e.maxHp; this.setKind(e, this.rng.pick(o)); e.nut = nut; e.hp = e.maxHp * Math.max(.5, h); this.emit({ k: 'evolve', x: e.x, y: e.y, s: e.id, n: e.kind, t: p.pid, loud: 40 }); return; }
    const me = p.ent, age = (this.tick - it.born) * DT, food = foodOf(it, age), mul = e.owner ? 1 : dietMul(me, food), /* copies are not picky */ ess = FOOD_ESS(it, age);
    if (it.t === I_FRUIT) { const n = FOODS[food].v * PLANT_TIER[DEFS[me.kind].tier]; this.graze(it); this.feed(p, n, ess, false, mul); p.ess[ess] -= n * .4 * this.foodMul; this.tasted(me, food, n); return; }
    const bite = Math.min(it.n, 7 + 4 * DEFS[e.kind].tier); it.n -= bite; this.feed(p, bite, ess, false, mul); this.tasted(me, food, bite); if (it.kind !== undefined && age <= FRESH && ess !== 0) { p.ess[ess] -= bite * this.foodMul * .5; p.ess[0] += bite * this.foodMul * .5; } if (it.n <= .5) this.rot(it);
  }
  /** Envy tires of a food once it has filled up on it. */
  private tasted(e: Ent, f: number, n: number) { if (e.kind !== K.envy) return; if (f !== e.ateF) { e.ateF = f; e.ateN = 0; } if ((e.ateN += n) > 60 && f !== BIG && !bored(e.ate).includes(f)) { e.ate = f + 1 + 9 * (e.ate % 9); e.ateN = 0; } }
  finishEvolve(e: Ent) {
    const p = this.playerOf(e); e.act = A_NONE; if (!p) return; const t = DEFS[e.kind].tier; if (t >= 4) return;
    const next = TIERS[t + 1], sum = p.ess.reduce((a, b) => a + b, 0) || 1; let r = this.rng.next(), k = next[0];
    const taken = new Set(t === 3 ? this.players.filter(q => q !== p && !q.out && q.alive).map(q => q.ent.kind) : []);
    const wt = next.map(i => (.1 + .6 * p.ess[DEFS[i].ess] / sum) * (taken.has(i) ? 0 : 1)), s = wt.reduce((a, b) => a + b, 0) || 1;
    for (let i = 0; i < 4; i++) { r -= wt[i] / s; if (r <= 0 && wt[i] > 0) { k = next[i]; break; } }
    this.evolveTo(p, k);
  }
  evolveTo(p: Player, k: number) {
    const e = p.ent; this.setKind(e, k); e.nut = 0; p.ess = [0, 0, 0, 0]; p.hist.push(k); this.clearSummons(p);
    this.emit({ k: 'evolve', x: e.x, y: e.y, s: e.id, n: k, t: p.pid, loud: 60 });
    if (DEFS[k].tier === 4 && this.mode === 'match') { this.emit({ k: 'finale', x: e.x, y: e.y, n: p.pid, t: k, g: 1, c: this.finale ? 1 : 0 }); this.finale = true; }
  }
  clearSummons(p: Player) { for (const x of [...this.ents.values()]) if (x.pid === p.pid && x !== p.ent && (x.kind === K.eye || x.kind === K.tentacle)) this.ents.delete(x.id); }

  // ---------- ability helpers (safe to call during prediction) ----------
  blink(e: Ent, r: number) {
    const d = Math.min(r, Math.hypot(e.aimX - e.x, e.aimY - e.y)), a = e.actA; this.emit({ k: 'blink', x: e.x, y: e.y, s: e.id, a, r: d });
    const s = this.blinkSpot(e, a, d); e.x = s.x; e.y = s.y; this.emit({ k: 'blink2', x: e.x, y: e.y, s: e.id });
  }
  blinkSpot(e: Ent, a: number, d: number) { const r = DEFS[e.kind].r; for (let q = d; q > .5; q -= .5) { const x = e.x + Math.cos(a) * q, y = e.y + Math.sin(a) * q; if (!blockedAt(this.map, x, y, r)) return { x, y }; } return { x: e.x, y: e.y }; }
  revealNear(e: Ent, r: number, t: number, below = 2) { this.emit({ k: 'ring', x: e.x, y: e.y, r: Math.min(r, 20), s: e.id, c: DEFS[e.kind].glow }); if (this.auth) for (const q of this.ents.values()) if (this.foe(e, q) && dist(e, q) < r && q.hp / q.maxHp < below) { q.reveal = t; q.by = e.pid + 1; q.cloak = 0; } }
  scalpRoom(e: Ent) { const p = this.playerOf(e); return !this.auth || !p || COUNT_SCALPS(p.scalps) < 5; }
  scalp(e: Ent) {
    const it = this.corpseNear(e, 3.2); if (!it) return; e.actT = 99; this.emit({ k: 'scalp', x: it.x, y: it.y, s: e.id }); if (!this.auth) return; const p = this.playerOf(e); if (!p) return;
    const s = DEFS[it.kind].ess; this.items.delete(it.id); p.scalps[s]++; const h = e.hp / e.maxHp; e.mDmg = 1 + .05 * p.scalps[0]; e.mSpd = 1 + .03 * p.scalps[2]; e.mCd = 1 - .07 * p.scalps[3]; e.maxHp = DEFS[e.kind].hp * (1 + .07 * p.scalps[1]); e.hp = e.maxHp * h;
    this.emit({ k: 'scalped', x: e.x, y: e.y, n: s, to: p.pid });
  }
  clones(pid: number) { let n = 0; for (const x of this.ents.values()) if (x.pid === pid && x.owner) n++; return n; }
  cloneRoom(e: Ent) { return !e.owner && this.clones(e.pid) < 3; }
  split(e: Ent) {
    e.nut -= 12; this.emit({ k: 'ring', x: e.x, y: e.y, r: 2, s: e.id, c: 0x8dffcf }); if (!this.auth) return;
    const s = this.freeSpot(e.x, e.y, 1, 2, .5), c = this.spawnActor(K.splitter, s.x, s.y, e.pid); c.owner = e.id; c.hp = c.maxHp = 45; c.life = 50; c.vx = (s.x - e.x) * 8; c.vy = (s.y - e.y) * 8;
  }
  pickTarget(e: Ent, r: number, ar: number) { let b: Ent | null = null, bd = ar; for (const t of this.ents.values()) { if (!this.foe(e, t) || t.kind === K.eye || dist(e, t) > r) continue; const d = Math.hypot(t.x - e.aimX, t.y - e.aimY); if (d < bd) { bd = d; b = t; } } return b; }
  markTarget(e: Ent) { const t = this.pickTarget(e, 24, 7); if (!t) return; e.mark = t.id; this.emit({ k: 'mark', x: t.x, y: t.y, s: e.id, t: t.id }); }
  pay(e: Ent, hp: number, nut: number) { e.nut = Math.max(0, e.nut - nut); e.hp -= e.maxHp * hp; this.emit({ k: 'frenzy', x: e.x, y: e.y, s: e.id }); }
  plantEye(e: Ent) {
    let bx = e.x, by = e.y, bd = 7; obstaclesNear(this.map, e.x, e.y, 9, o => { if (!o.solid) return; const d = Math.hypot(o.x - e.x, o.y - e.y) - o.r; if (d < bd) { bd = d; bx = o.x; by = o.y; } });
    this.emit({ k: 'plant', x: bx, y: by, s: e.id }); if (!this.auth) return;
    const mine = [...this.ents.values()].filter(x => x.kind === K.eye && x.pid === e.pid); if (mine.length >= 5) this.ents.delete(mine[0].id);
    this.spawnActor(K.eye, bx, by, e.pid);
  }
  eyeAim(e: Ent) { let b: Ent | null = null, bd = .5; for (const x of this.ents.values()) if (x.kind === K.eye && x.pid === e.pid) { const d = Math.abs(wrap(Math.atan2(x.y - e.y, x.x - e.x) - e.actA)); if (d < bd && dist(x, e) > 3) { bd = d; b = x; } } if (b) e.dashA = Math.atan2(b.y - e.y, b.x - e.x); }
  envy(e: Ent, k: number) { const d = DEFS[k], c = d.neutral ? (d.steal ? K[d.steal] : -1) : k; if (c < 0 || c === K.envy || c === e.stA || c === e.stB) return; e.stB = e.stA; e.stA = c; this.emit({ k: 'steal', x: e.x, y: e.y, s: e.id, n: c, to: e.pid }); }
  hoardToggle(e: Ent) {
    if (e.carry) { const it = this.items.get(e.carry); e.carry = 0; if (it) { if (e.nx > 900) { e.nx = it.x; e.ny = it.y; if (this.auth) this.item(I_NEST, e.kind, it.x, it.y, 1, e.pid, e.id); } this.emit({ k: 'drop', x: it.x, y: it.y, s: e.id }); } return; }
    const it = this.corpseNear(e, 5); if (it) { e.carry = it.id; this.emit({ k: 'hook', x: it.x, y: it.y, s: e.id }); }
  }
  snare(e: Ent) {
    this.emit({ k: 'plant', x: e.x, y: e.y, s: e.id }); if (!this.auth) return;
    const mine = [...this.items.values()].filter(i => i.t === I_SNARE && i.pid === e.pid); if (mine.length >= 1 + e.hoard) this.items.delete(mine[0].id); this.item(I_SNARE, 0, e.x, e.y, 1, e.pid, e.id);
  }
  tele(e: Ent, r: number, t: number) { this.emit({ k: 'tele', x: e.aimX, y: e.aimY, r, n: t, s: e.id, c: DEFS[e.kind].glow, loud: r > 2.5 ? 200 : 26 }); }
  jumpTo(e: Ent, x: number, y: number) { this.emit({ k: 'blink', x: e.x, y: e.y, s: e.id }); const p = { x, y }; collide(this.map, p, DEFS[e.kind].r); collide(this.map, p, DEFS[e.kind].r); e.x = p.x; e.y = p.y; e.vx = e.vy = 0; this.emit({ k: 'blink2', x: e.x, y: e.y, s: e.id, loud: 40 }); }
  snatch(e: Ent) { if (!this.auth) return; const h = this.pickTarget({ ...e, aimX: e.x + Math.cos(e.actA) * 1.6, aimY: e.y + Math.sin(e.actA) * 1.6, id: e.id } as Ent, 5, 3); if (!h) return; this.hurt(h, 32, e, {}); if (!h.dead && !h.inv && DEFS[h.kind].tier <= 3 && !DEFS[h.kind].still) { e.carry = h.id; e.ai.grab = this.tick; e.ai.ghp = e.hp; } }

  // Ultimate
  ci(x: number, y: number) { const i = Math.floor((x + 80) / CS), j = Math.floor((y + 80) / CS); return i < 0 || j < 0 || i >= CN || j >= CN ? -1 : j * CN + i; }
  claimed(x: number, y: number) { const c = this.ci(x, y); return !!this.claims && c >= 0 && this.claims[c] === 1; }
  claim(x: number, y: number) { const c = this.ci(x, y); if (c < 0 || !this.claims || this.claims[c] || Math.hypot(x, y) > WR - 1) return false; this.claims[c] = 1; this.claimN++; this.claimDirty++; return true; }
  slamAim(e: Ent, strict = false) {
    if (!this.claims || this.claimPid !== e.pid) { const d = Math.hypot(e.aimX - e.x, e.aimY - e.y) || 1, q = Math.min(d, 8); e.aimX = e.x + (e.aimX - e.x) / d * q; e.aimY = e.y + (e.aimY - e.y) / d * q; return; }
    let bx = e.x, by = e.y, bd = 1e9; for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) if (this.claims[j * CN + i]) { const x = (i + .5) * CS - 80, y = (j + .5) * CS - 80, d = Math.hypot(x - e.aimX, y - e.aimY); if (d < bd) { bd = d; bx = x; by = y; } }
    const reach = strict ? 2 : 6.5; if (bd > reach) { e.aimX = bx + (e.aimX - bx) / bd * reach; e.aimY = by + (e.aimY - by) / bd * reach; }
  }
  tentacles(pid: number) { let n = 0; for (const x of this.ents.values()) if (x.kind === K.tentacle && x.pid === pid) n++; return n; }
  sproutRoom(e: Ent) { return this.tentacles(e.pid) < 3 + Math.floor(e.nut / 50); }
  sprout(e: Ent) { this.emit({ k: 'quake', x: e.aimX, y: e.aimY, r: 1.4, s: e.id, loud: 18 }); this.hitCircle(e, e.aimX, e.aimY, 1.5, 18, { kb: 8 }); if (this.auth) { const t = this.spawnActor(K.tentacle, e.aimX, e.aimY, e.pid); t.life = 28; } }
  // Zero
  puppets() { return [...this.ents.values()].filter(t => t.pid < 0 && DEFS[t.kind].neutral && t.kind !== K.dummy && DEFS[t.kind].acts.length > 0); }
  hasPuppet(e: Ent) { return !this.auth || (this.zero === e && this.puppets().length > 0); }
  possess(e: Ent) {
    if (!this.auth || this.zero !== e) return; const p = this.players[e.pid]; let b: Ent | null = null, bd = 1e9;
    for (const t of this.puppets()) { const d = Math.hypot(t.x - e.aimX, t.y - e.aimY); if (d < bd) { bd = d; b = t; } }
    if (!b) return; stopAct(this, e); e.poss = 1; p.ctrl = b.id; b.poss = 1; b.buf = 0; b.prev = 15; this.emit({ k: 'possess', x: b.x, y: b.y, s: b.id, to: p.pid });
  }
  unpossess(e: Ent) { if (!this.auth) return; for (const p of this.players) if (p.ctrl === e.id && p.ent !== e) { e.poss = 0; p.ent.poss = 0; p.ctrl = p.ent.id; p.ent.prev = 15; this.emit({ k: 'possess', x: p.ent.x, y: p.ent.y, s: p.ent.id, to: p.pid }); } }
  chorus(e: Ent) { const o = { kb: 3 }; this.hitCircle(e, e.x, e.y, 3.8, 30, o); this.emit({ k: 'ring', x: e.x, y: e.y, r: 3.8, s: e.id, c: 0xfff0c2 }); if (this.zero === e && this.auth) for (const t of this.puppets()) if (dist(t, e) < 18) { this.hitCircle(e, t.x, t.y, 2.4, 18, { ...o, noRew: 1 }); this.emit({ k: 'ring', x: t.x, y: t.y, r: 2.4, c: 0xfff0c2 }); } }
  converge(e: Ent) { this.emit({ k: 'ring', x: e.aimX, y: e.aimY, r: 5, s: e.id, c: 0xfff0c2 }); if (this.auth) for (const t of this.puppets()) { t.ai.cx = e.aimX; t.ai.cy = e.aimY; t.ai.ct = this.tick + 8 * TPS; t.haste = 5; } }
  bumped(e: Ent) { if (DEFS[e.kind].key === 'ram' && this.auth && e.act === 2 && e.actT > .9) { stopAct(this, e); e.stun = 2.4; this.emit({ k: 'quake', x: e.x, y: e.y, r: 2, loud: 40 }); } }

  // ---------- host step ----------
  step() {
    this.tick++; while (this.noises.length && this.noises[0].t < this.tick - 8) this.noises.shift(); const T = this.tick, sec = T % TPS === 0;
    for (const p of this.players) {
      if (!p.alive) { if (!p.out && !this.over) { p.respawn -= DT; if (p.respawn <= 0) this.placePlayer(p); } while (p.q.length > 1) { const i = p.q.shift()!; p.ack = i.seq; } continue; }
      const e = this.ents.get(p.ctrl) ?? p.ent;
      if (p.bot || p.gone) { p.last = this.thinkBot(this, p); e.rew = 0; this.drive(e, p.last); }
      else {
        // One input per tick; catch up gently if the network delivered a burst.
        const n = p.q.length > 4 ? 2 : 1;
        for (let i = 0; i < n; i++) { const q = p.q.shift(); if (q) { p.last = q; p.ack = q.seq; p.view = q.view; } e.rew = clamp(Math.round(T - p.view), 0, PRED_TICKS_MAX); this.drive(e, p.last); }
      }
      if (e !== p.ent) this.drive(p.ent, { ...idle(), x: p.ent.x + Math.cos(p.ent.face), y: p.ent.y + Math.sin(p.ent.face) });
      this.playerTick(p, sec);
    }
    for (const e of [...this.ents.values()]) {
      if (e.dead) continue; const p = this.playerOf(e);
      if (!(p && p.ent === e) && !(e.poss && this.players.some(q => q.ctrl === e.id))) this.drive(e, this.think(this, e));
      if (e.dead) continue;
      e.hurtT += DT; if (e.reveal > 0) e.reveal -= DT;
      if (e.poi > 0 && T % 10 === 0) this.dot(e, e.poi * .9 / 3);
      if (e.dotT > 0) { e.dotT -= DT; if (T % 10 === 0) this.dot(e, e.dotV / 3, this.ents.get(e.dotBy)); }
      if (e.dead) continue;
      if ((e.life -= DT) <= 0) { this.emit({ k: 'fade', x: e.x, y: e.y, t: e.id }); this.ents.delete(e.id); continue; }
      const d = DEFS[e.kind];
      if (e.hurtT > 6 && e.hp < e.maxHp && !this.omega && !d.still) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * (d.neutral ? .03 : .012) * DT);
      if (inWater(this.map, e.x, e.y) && e.hurtT > 2 && !d.still) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * .05 * DT);
      if (!d.fly && !d.still && d.tier > 0) { e.moved += Math.hypot(e.vx, e.vy) * DT; if (e.moved > 1.7) { e.moved = 0; this.tracks.push({ id: this.nid++, x: e.x, y: e.y, a: Math.atan2(e.vy, e.vx), kind: e.kind, tick: T }); } }
      const i = T & 7; e.hx[i] = e.x; e.hy[i] = e.y;
    }
    while (this.tracks.length && T - this.tracks[0].tick > 45 * TPS) this.tracks.shift();
    this.itemsTick(sec); if (this.claims) this.spread(); if (this.mode === 'match' && !this.over) this.director(sec);
  }
  drive(e: Ent, i: Input) { const a = e.act, t = e.actT; stepActor(this, e, i); if (e.act !== a || e.actT < t) this.clearOnce(e); }
  private dot(e: Ent, n: number, src?: Ent, calm = false) { if (e.inv > 0) return; if (e.brace > 0) n *= .5; e.hp -= n; if (!calm) e.hurtT = Math.min(e.hurtT, 1); this.emit({ k: 'dot', x: e.x, y: e.y, t: e.id, n }); if (e.hp <= 0) this.kill(e, src ?? null); }
  private playerTick(p: Player, sec: boolean) {
    const e = p.ent; if (!p.alive) return;
    if (e.act === A_NONE && e.nut >= this.need(e) && e.hurtT > 2 && !e.poss && DEFS[e.kind].tier < 4) { e.act = A_EVO; e.actT = 0; e.inv = 0; this.emit({ k: 'start', x: e.x, y: e.y, s: e.id, n: A_EVO, loud: 30 }); }
    if (e.mark) { const t = this.ents.get(e.mark); if (!t || dist(t, e) > 60) e.mark = 0; }
    const tm = DEFS[e.kind].temper; if (tm === 'brawl') e.grit = clamp(e.grit + (this.tick - e.clash < 3 * TPS ? DT / 8 : -DT / 4), 0, 1);
    if (tm === 'avoid' && sec) { const eyes = this.eyes(p.pid); let b: Ent | null = null, bd = 27; for (const t of this.ents.values()) { const d = dist(e, t), D = DEFS[t.kind]; if (d > bd || !D.tier || !D.acts.length || D.still || !this.foe(e, t) || (t.pid < 0 && !['hunt', 'lurk', 'fixate', 'reclaim'].includes(D.ai?.style ?? '')) || ((e.x - t.x) * t.vx + (e.y - t.y) * t.vy) / (d || 1) < 1 || this.visible(p, t, eyes)) continue; bd = d; b = t; } if (b) this.emit({ k: 'danger', x: b.x, y: b.y, to: p.pid }); }
    if (e.kind === K.greed) {
      if (e.carry) { const it = this.items.get(e.carry); if (!it) e.carry = 0; else { const d = dist(e, it), m = 2.2; if (d > m) { it.x = e.x + (it.x - e.x) / d * m; it.y = e.y + (it.y - e.y) / d * m; } } }
      if (sec) { let n = 0; for (const it of this.items.values()) if (it.t === I_CORPSE && it.id !== e.carry && Math.hypot(it.x - e.nx, it.y - e.ny) < 7) { n++; it.born = Math.max(it.born, this.tick - 40 * TPS); } e.hoard = n; }
      if (e.hoard && Math.hypot(e.x - e.nx, e.y - e.ny) < 18) e.hp = Math.min(e.maxHp, e.hp + e.hoard * 1.2 * DT);
    }
    if (e.kind === K.onyx && sec) for (const t of this.ents.values()) if (this.foe(e, t) && t.hp < t.maxHp * .65 && dist(e, t) < 40 && DEFS[t.kind].nut) this.emit({ k: 'sense', x: t.x, y: t.y, to: p.pid, n: t.hp / t.maxHp });
    if (Math.hypot(e.x, e.y) > this.maw && sec) { e.hp -= e.maxHp * .07; this.emit({ k: 'dot', x: e.x, y: e.y, t: e.id, n: 5 }); if (e.hp <= 0) this.kill(e, null); }
  }
  private itemsTick(sec: boolean) {
    for (const it of this.items.values()) {
      const age = (this.tick - it.born) * DT;
      if (it.t === I_CORPSE && age > CORPSE_LIFE) this.rot(it);
      else if (it.t === I_FRUIT && sec) {
        if (it.kind === FUNGUS && it.n >= 1 && age > 110) this.items.delete(it.id);
        else if (it.n < it.max && (it.seen = (it.seen ?? 1) - 1) <= 0) { it.n++; it.born = this.tick; if (it.n < it.max) it.seen = this.growTime(it); if (it.kind === FRUIT) for (const o of this.items.values()) if (o.t === I_FRUIT && o.kind === FRUIT && o.own === it.own) { o.n = o.max; o.seen = 0; } } // a ring ripens together
      }
      else if (it.t === I_NEST && sec) { const o = this.ents.get(it.own); if (!o || (it.pid >= 0 && o.kind !== K.greed)) this.items.delete(it.id); }
      else if (it.t === I_SNARE) { if (age > 90 || !this.players[it.pid]?.alive || this.players[it.pid].ent.kind !== K.greed) { this.items.delete(it.id); continue; }
        for (const e of this.ents.values()) if (this.team(e) !== it.pid && !DEFS[e.kind].fly && !DEFS[e.kind].still && dist(e, it) < 1.1 + DEFS[e.kind].r * .5) { const o = this.players[it.pid].ent; this.hurt(e, 26, o, { stun: 1.3 }, it.x, it.y); this.emit({ k: 'snap', x: it.x, y: it.y, loud: 50 }); this.items.delete(it.id); break; } }
    }
  }
  private spread() {
    const p = this.players[this.claimPid], e = p?.ent; if (!e || e.kind !== K.ultimate || !p.alive || !this.claims) return;
    const cap = 60 + e.nut * .9;
    if (this.tick % 12 === 0 && this.claimN < cap) for (let q = 0; q < 1 + Math.floor(e.nut / 150); q++) for (let k = 0, own = [...this.claims.keys()].filter(c => this.claims![c]); k < 40 && own.length; k++) {
      const c = this.rng.pick(own); const x = (c % CN + .5) * CS - 80, y = (Math.floor(c / CN) + .5) * CS - 80, a = this.rng.int(4); if (this.claim(x + [CS, -CS, 0, 0][a], y + [0, 0, CS, -CS][a])) break;
    }
    if (this.tick % 15) return;
    for (const it of [...this.items.values()]) if (this.claimed(it.x, it.y)) { if (it.t === I_CORPSE && it.n > 0) { const b = Math.min(it.n, 5); it.n -= b; this.feed(p, b * .8, ROT); if (it.n <= .5) this.rot(it); } else if (it.t === I_FRUIT && it.n >= 1) { const f = FOODS[it.kind]; this.graze(it); this.feed(p, f.v * .9, f.ess); } }
    for (const t of [...this.ents.values()]) if (this.team(t) !== p.pid && !DEFS[t.kind].fly && this.claimed(t.x, t.y)) { t.slow = Math.max(t.slowT > 0 ? t.slow : 0, .22); t.slowT = Math.max(t.slowT, .8); this.dot(t, DEFS[t.kind].tier <= 1 && t.pid < 0 ? 6 : 2.6, e); }
  }
  private director(sec: boolean) {
    if (!sec) return; const t = this.time;
    this.foodMul = !this.finale && t > 720 ? 2 : this.finale ? 1.4 : 1;
    if (t > 960 && this.maw > 10) { if (this.maw > WR) { this.maw = WR; this.emit({ k: 'maw', x: 0, y: 0, g: 1 }); } this.maw -= 68 / 210; }
    if (this.omega) for (const p of this.players) if (p.alive && p.ent !== this.omega && p.ent.inv <= 0) this.dot(p.ent, Math.min(6, 1.3 + this.omega.nut * .009), this.omega, true);
    const n = new Map<number, number>(); for (const e of this.ents.values()) if (e.pid < 0) n.set(e.kind, (n.get(e.kind) ?? 0) + 1);
    if (this.maw >= WR - 20) for (let i = 0; i < DEFS.length; i++) { const a = DEFS[i].ai; if (!a?.count) continue; const g = a.group ?? 1; if ((n.get(i) ?? 0) + g <= a.count && this.rng.next() < (DEFS[i].tier >= 3 ? .02 : DEFS[i].tier === 2 ? .06 : .16)) this.spawnNeutral(i); }
    if (this.maw >= WR - 20 && this.rng.next() < .4) { let c = 0; for (const it of this.items.values()) if (it.t === I_CORPSE && ageOf(this, it) > FRESH) c++; if (c < 15) this.remains(); }
    if (this.tick % (75 * TPS) === 0) { const s = this.freeSpot(0, 0, 5, 55, 1); if (this.rng.next() < .5) { this.item(I_MUTAGEN, 0, s.x, s.y, 1, -1); this.emit({ k: 'rare', x: s.x, y: s.y, n: 0, g: 1 }); } else { this.spawnActor(K.glimmer, s.x, s.y).life = 90; this.emit({ k: 'rare', x: s.x, y: s.y, n: 1, g: 1 }); } }
  }
  /** Practice arena controls. */
  command(pid: number, c: string, n: number) {
    if (this.mode === 'match') return; const p = this.players[pid]; if (!p) return;
    if (c === 'kind' && PLAYABLE.includes(n)) { this.clearSummons(p); this.zero = this.omega = null; this.claims = null; this.claimDirty++; for (const x of [...this.ents.values()]) if (x.owner) this.ents.delete(x.id); if (!p.alive) this.placePlayer(p); this.setKind(p.ent, n); p.ent.nut = Math.min(60, this.need(p.ent) - 1); this.emit({ k: 'evolve', x: p.ent.x, y: p.ent.y, s: p.ent.id, n, t: pid }); }
    if (c === 'spawn') { const m = p.ent, near = this.mode === 'tutorial'; let s = this.freeSpot(m.x, m.y, 5, 9, 1); for (let k = 0; near && k < 40; k++) { s = this.freeSpot(m.x, m.y, 4, 6, 1); if (Math.abs(s.y - m.y) < 3 && los(this.map, m.x, m.y, s.x, s.y)) break; } this.spawnActor(n, s.x, s.y).face = Math.atan2(m.y - s.y, m.x - s.x); }
    if (c === 'feed') p.ent.nut = Math.max(p.ent.nut, Math.min(n, this.need(p.ent) - 1));
    if (c === 'corpse') { const s = this.freeSpot(p.ent.x, p.ent.y, 2, 4, 1); this.corpse(n, s.x, s.y, 40); }
    if (c === 'plant') { const s = this.freeSpot(p.ent.x, p.ent.y, 2.4, 4, .6); this.plant(n, s.x, s.y); }
    if (c === 'clear') for (const x of [...this.ents.values()]) if (x.pid < 0) this.ents.delete(x.id);
    if (c === 'need') this.needMul = n;
  }
}
