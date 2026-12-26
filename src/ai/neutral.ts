import type { World } from '../sim/world';
import type { Ent } from '../sim/actor';
import { ATK, ABIL, DT, EAT, FRUIT, LEAF, LICHEN, I_CORPSE, I_FRUIT, Input, TPS, dist, idle } from '../sim/core';
import { DEFS, K } from '../sim/defs';
import { los } from '../sim/map';
import { steer } from './steer';

const T = TPS;
function nearestFoe(w: World, e: Ent, r: number, pred?: (t: Ent) => boolean, any = 0) {
  let b: Ent | null = null, bd = r;
  for (const t of w.ents.values()) { if (!w.foe(e, t, any) || (DEFS[t.kind].still && t.kind !== K.dummy) || (pred && !pred(t))) continue; const d = dist(e, t); if (d < bd && (d < 3 || los(w.map, e.x, e.y, t.x, t.y))) { bd = d; b = t; } }
  return b;
}
/** The nearest ripe plant of a kind. */
function ripe(w: World, e: { x: number; y: number }, f: number, r: number) { let b = null, bd = r; for (const i of w.items.values()) if (i.t === I_FRUIT && i.kind === f && i.n >= 1) { const d = dist(i, e); if (d < bd) { bd = d; b = i; } } return b; }
/** The nearest living wild creature of a kind. */
function nearKind(w: World, e: Ent, kind: number, r: number) { let b: Ent | null = null, bd = r; for (const t of w.ents.values()) if (t.kind === kind && !t.dead && t !== e) { const d = dist(t, e); if (d < bd) { bd = d; b = t; } } return b; }
export function neutralThink(w: World, e: Ent): Input {
  const o = idle(), d = DEFS[e.kind], ai = e.ai ?? (e.ai = {}), spec = d.ai, tick = w.tick; o.x = e.x + Math.cos(e.face) * 3; o.y = e.y + Math.sin(e.face) * 3;
  if (e.owner) return cloneThink(w, e, o);
  const go = (x: number, y: number, m = 1, away = false) => { const s = steer(w, e, x, y, away); o.mx = s.x * m; o.my = s.y * m; o.x = e.x + s.x * 4; o.y = e.y + s.y * 4; };
  const face = (t: Ent) => { o.x = t.x; o.y = t.y; };
  const reach = (d.acts[0]?.range ?? 2) + d.r - .2;
  const fight = (t: Ent, m = 1) => { const q = dist(e, t); if (q > reach + DEFS[t.kind].r * .6) go(t.x, t.y, m); face(t); if (q < reach + DEFS[t.kind].r * .8) o.b |= ATK; };
  const wander = (m = .45) => { if (!(ai.wt > tick)) { ai.wt = tick + w.rng.range(2, 6) * T; const s = w.freeSpot(ai.hx ?? e.x, ai.hy ?? e.y, 1, 11, d.r); ai.wx = s.x; ai.wy = s.y; ai.rest = w.rng.next() < .35; } if (!ai.rest && Math.hypot(ai.wx - e.x, ai.wy - e.y) > 1) go(ai.wx, ai.wy, m); };

  if (e.kind === K.tentacle) { const t = nearestFoe(w, e, 6.2); if (t) { face(t); if (dist(e, t) < 5.6) o.b = ATK; } return o; }
  if (!spec || spec.style === 'still') return o;

  // Asleep: only pain, noise, or something running right up to it breaks it.
  if (w.zero) ai.sleep = 0;
  if (ai.sleep > tick) {
    const n = w.heard(e, .7), close = spec.style !== 'roost' && nearestFoe(w, e, 2.8, q => Math.hypot(q.vx, q.vy) > 3.5);
    if (e.hurtT > .2 && !n && !close) { e.nap = true; return o; } ai.sleep = 0; if (spec.style === 'roost') { const h = w.ents.get(ai.hit); ai.fear = tick + 2.6 * T; ai.fx = n?.x ?? h?.x ?? e.x - 1; ai.fy = n?.y ?? h?.y ?? e.y; }
  }
  e.nap = false;
  // A living Zero directs every wild creature.
  if (w.zero) {
    const armed = d.acts.length > 0;
    if (ai.ct > tick) { const t = nearestFoe(w, e, 7); if (t && armed) fight(t); else if (Math.hypot(ai.cx - e.x, ai.cy - e.y) > 2) go(ai.cx, ai.cy); return o; }
    if (armed) { const t = nearestFoe(w, e, 15); if (t) { fight(t); return o; } if (dist(e, w.zero) > 16 && dist(e, w.zero) < 45) { go(w.zero.x, w.zero.y, .7); return o; } }
    wander(); return o;
  }
  const scan = (tick + e.id) % 6 === 0;
  const hitter = ai.hit ? w.ents.get(ai.hit) : undefined; if (ai.hit && (!hitter || dist(hitter, e) > 26)) ai.hit = 0;

  const scare = (x: number, y: number, sec: number) => { ai.fear = tick + sec * T; ai.fx = x; ai.fy = y; ai.eat = 0; };
  /** Walks to a ripe plant and eats it. Returns true once a bite was taken. */
  const browse = (f: number, r: number, every: number, m: number) => { let i = ai.eat ? w.items.get(ai.eat) : undefined; if (i && i.n < 1) i = undefined; if (!i && scan && !(ai.look > tick)) { ai.look = tick + 2 * T; i = ripe(w, e, f, r) ?? undefined; } ai.eat = i?.id ?? 0; if (!i) return 0; if (dist(i, e) > d.r + 1) { go(i.x, i.y, m); ai.bite = tick + every * T; } else { o.x = i.x; o.y = i.y; if (tick > ai.bite) { w.graze(i); ai.bite = tick + every * T; return 2; } } return 1; };
  if (ai.fed) { ai.fed = 0; ai.hungry = tick + w.rng.range(50, 95) * T; ai.prey = 0; if (e.kind === K.lurker) { ai.sleep = tick + 15 * T; e.cloak = 0; } }
  /** Wild hunters take wild prey now and then, and leave the remains. */
  const prowl = () => {
    if (!spec.eats) return false; ai.hungry ??= tick + w.rng.range(15, 70) * T; if (ai.hungry > tick) return false;
    let t = ai.prey ? w.ents.get(ai.prey) : undefined; if (t && (t.dead || dist(t, e) > 20 || tick > ai.give)) { ai.hungry = tick + 20 * T; ai.prey = 0; return false; }
    if (!t && scan) { t = nearestFoe(w, e, 14, q => q.pid < 0 && DEFS[q.kind].tier <= 1 && !DEFS[q.kind].fly && q.kind !== K.monolith, 1) ?? undefined; if (t) { ai.prey = t.id; ai.give = tick + 8 * T; } }
    if (!t) return false; e.cloak = 0; go(t.x, t.y); face(t); if (dist(t, e) < reach + DEFS[t.kind].r && e.cd1 <= 0) { e.cd1 = 1.1; w.hurt(t, 24, e); } return true;
  };

  switch (spec.style) {
    case 'graze': { // sits among crystals and looks like one
      if (e.hurtT < .3 && hitter) scare(hitter.x, hitter.y, 2.4); else if (scan) { const t = nearestFoe(w, e, 1.7); if (t) scare(t.x, t.y, 1.6); }
      if (ai.fear > tick) { go(ai.fx, ai.fy, 1, true); return o; } if (scan) ai.still = nearestFoe(w, e, spec.notice) ? 1 : 0; if (ai.still) return o;
      if (!browse(LICHEN, 13, 5, .4)) wander(.35); return o;
    }
    case 'herd': {
      if (e.hurtT < .3 && hitter) scare(hitter.x, hitter.y, 2.8);
      else if (scan) {
        const t = nearestFoe(w, e, spec.notice, q => Math.hypot(q.vx, q.vy) > 2.4 || dist(q, e) < spec.notice * .5) ?? nearestFoe(w, e, 6, q => !q.nap && !q.cloak && DEFS[q.kind].tier > 1, 1), n = w.heard(e), s = t ?? n;
        if (s) { if (!(ai.fear > tick)) w.emit({ k: 'bolt', x: e.x, y: e.y, s: e.id }); scare(s.x, s.y, 2.6); for (const q of w.ents.values()) if (q !== e && q.ai?.pack === ai.pack && q.kind === e.kind && dist(q, e) < 12 && !(q.ai.fear > tick + T)) { q.ai.fear = tick + 2.4 * T; q.ai.fx = s.x; q.ai.fy = s.y; q.ai.eat = 0; } }
      }
      if (ai.fear > tick) { ai.lean = (e.id % 5 - 2) * 14; go(ai.fx, ai.fy, 1, true); return o; } ai.lean = 0;
      let n = 0, cx = 0, cy = 0; for (const t of w.ents.values()) if (t.ai?.pack === ai.pack && t.kind === e.kind) { n++; cx += t.x; cy += t.y; } cx /= n || 1; cy /= n || 1; if (Math.hypot(cx - e.x, cy - e.y) > 9) { go(cx, cy, .6); return o; }
      if (browse(LEAF, 16, 2.6, .4)) { ai.hx = e.x; ai.hy = e.y; return o; }
      // Nothing left to eat here: the herd moves on to another hedge.
      const l = w.homes('leaf'); if (l.length && !(ai.move > tick)) { ai.move = tick + 25 * T; const h = l[Math.floor((ai.pack * 7 + tick / (25 * T)) % l.length)]; ai.hx = h.x; ai.hy = h.y; } if (Math.hypot(ai.hx - e.x, ai.hy - e.y) > 5) go(ai.hx, ai.hy, .45); else wander(.35); return o;
    }
    case 'roost': {
      if (e.hurtT < .3 && hitter) scare(hitter.x, hitter.y, 2.6); else if (scan) { const n = w.heard(e, .8), t = nearestFoe(w, e, spec.notice, q => Math.hypot(q.vx, q.vy) > 2.4 || dist(q, e) < 3) ?? n; if (t) scare(t.x, t.y, 2.4); }
      if (ai.fear > tick) { ai.tree = null; if (ai.zig !== Math.floor(tick / 14)) { ai.zig = Math.floor(tick / 14); ai.lean = w.rng.range(-70, 70); } go(ai.fx, ai.fy, 1, true); return o; }
      if (!ai.tree) { const l = w.homes('tree'); let b = null, bd = 1e9; for (let k = 0; k < 10 && l.length; k++) { const h = w.rng.pick(l), q = dist(h, e) + (dist(h, e) < 4 ? 40 : 0); if (q < bd) { bd = q; b = h; } } if (!b) { wander(.5); return o; } const a = w.rng.range(0, 6.28); ai.tree = { x: b.x + Math.cos(a) * 1.5, y: b.y + Math.sin(a) * 1.5 }; }
      if (dist(ai.tree, e) > .6) go(ai.tree.x, ai.tree.y, .45); else { ai.tree = null; ai.sleep = tick + w.rng.range(13, 26) * T; } return o;
    }
    case 'flee': {
      if (scan) { const t = nearestFoe(w, e, spec.notice * (ai.fear > tick ? 1.8 : 1), q => Math.hypot(q.vx, q.vy) > 2.4 || dist(q, e) < spec.notice * .5); if (t || e.hurtT < .3) { ai.fear = tick + 2.2 * T; ai.from = (t ?? hitter)?.id; } }
      if (ai.fear > tick) { const f = w.ents.get(ai.from); if (f) { if (ai.zig !== Math.floor(tick / 14)) { ai.zig = Math.floor(tick / 14); ai.lean = w.rng.range(-70, 70); } go(f.x, f.y, 1, true); return o; } }
      ai.lean = 0; wander(d.fly ? .5 : .4); return o;
    }
    case 'pack': {
      let n = 0, cx = 0, cy = 0; for (const t of w.ents.values()) if (t.ai?.pack === ai.pack && t.kind === e.kind) { n++; cx += t.x; cy += t.y; if (t.ai.hit && !ai.hit && dist(t, e) < 12) ai.hit = t.ai.hit; }
      if (n <= ai.size / 2) { const t = nearestFoe(w, e, 9); if (t) { go(t.x, t.y, 1, true); return o; } ai.hit = 0; }
      else if (hitter) { fight(hitter); return o; }
      cx /= n || 1; cy /= n || 1; if (Math.hypot(cx - e.x, cy - e.y) > 5) { go(cx, cy, .7); return o; }
      // Skitter: short dashes with sudden stops, mostly along the shore.
      if (!(ai.bt > tick)) { ai.dash = !ai.dash; ai.bt = tick + (ai.dash ? w.rng.range(.25, .7) : w.rng.range(.15, 1.1)) * T; if (ai.dash) { ai.shore ??= w.homes('water').filter(p => Math.hypot(p.x - ai.hx, p.y - ai.hy) < 13); const h = ai.shore.length && w.rng.next() < .6 ? w.rng.pick(ai.shore as { x: number; y: number }[]) : e; ai.wx = h.x + w.rng.range(-4, 4); ai.wy = h.y + w.rng.range(-4, 4); } }
      if (ai.dash) go(ai.wx, ai.wy, .95); return o;
    }
    case 'seal': {
      if (e.hurtT < DT * 2 && !ai.sealAt) ai.sealAt = tick + 3.2 * T;
      if (ai.sealAt && tick > ai.sealAt) { e.sealed = 5; ai.sealAt = 0; w.emit({ k: 'seal', x: e.x, y: e.y, t: e.id }); }
      if (e.sealed > 0) return o; if (hitter && dist(hitter, e) < 5) { fight(hitter); return o; } wander(.5); return o;
    }
    case 'wary': {
      if (tick % (2 * T) === e.id % (2 * T)) { const h = nearKind(w, e, K.hind, 50); if (h) { ai.hx = h.x; ai.hy = h.y; } } // stands guard over the nearest herd
      const t = nearestFoe(w, e, spec.notice, q => DEFS[q.kind].tier > 0); if (t) ai.fear = tick + T; if (t && dist(t, e) < 12 && !(ai.cry > tick)) { ai.cry = tick + 12 * T; w.emit({ k: 'alarm', x: e.x, y: e.y, s: e.id, loud: 24 }); }
      if (t) { const q = dist(t, e); if (q < 2.6 && e.hp > d.hp * .3 && w.map && Math.hypot(e.vx, e.vy) < 1.5) { fight(t); return o; } if (q < 11) go(t.x, t.y, 1, true); else face(t); return o; } wander(.5); return o;
    }
    case 'lurk': {
      if (e.hp < d.hp * .35 && hitter && dist(hitter, e) < 14) { e.cloak = 0; go(hitter.x, hitter.y, 1, true); return o; } // no taste for an open fight
      const t = hitter && dist(hitter, e) < 12 ? hitter : nearestFoe(w, e, e.cloak ? 7 : 13, q => DEFS[q.kind].tier > 0 && DEFS[q.kind].tier < 4);
      if (t) { const q = dist(t, e); face(t); if (q < 6.5 && q > 2.4 && e.cd2 <= 0) { o.b = ABIL; e.cloak = 0; } else if (!e.cloak || q < 3) { e.cloak = 0; fight(t); } ai.calm = tick + 5 * T; return o; }
      if (prowl()) return o; if (scan && !(ai.trail > tick)) { ai.trail = tick + 4 * T; const h = nearKind(w, e, K.hind, 45); if (h) { ai.hx = h.x; ai.hy = h.y; } }
      if (!(ai.calm > tick)) { e.cloak = 1; if (!ai.moved) { ai.moved = 1; } } if (Math.hypot(ai.hx - e.x, ai.hy - e.y) > 13) { go(ai.hx, ai.hy, .4); return o; } if (tick % (12 * T) < 3 * T) wander(.35); return o;
    }
    case 'hunt': { const t = hitter ?? nearestFoe(w, e, spec.notice, q => DEFS[q.kind].tier > 0 && DEFS[q.kind].tier < 4); if (t && Math.hypot(e.x - ai.hx, e.y - ai.hy) < 26) { fight(t); return o; } if (prowl()) return o; wander(.45); return o; }
    case 'enrage': {
      const rage = e.hp < d.hp * .55; if (rage && !ai.rage) { ai.rage = 1; w.emit({ k: 'frenzy', x: e.x, y: e.y, t: e.id, s: e.id, loud: 28 }); } if (rage) { e.haste = .2; e.mDmg = 1.7; } else { ai.rage = 0; e.mDmg = 1; }
      if (hitter) { fight(hitter); return o; } const t = nearestFoe(w, e, 3.6); if (t && DEFS[t.kind].tier > 0) { fight(t); return o; }
      const b = browse(FRUIT, 20, 1.2, .5); if (b === 2 && (ai.meal = (ai.meal ?? 0) + 1) >= 3) { ai.meal = 0; ai.sleep = tick + 17 * T; } if (!b) wander(.4); return o;
    }
    case 'fixate': {
      let t = ai.lock ? w.ents.get(ai.lock) : undefined; if (t && (t.dead || dist(t, e) > 24 || tick - ai.lt > 11 * T)) { t = undefined; ai.bored = tick + 9 * T; }
      if (!t && scan && !(ai.bored > tick && !hitter)) { let bh = 1e9; for (const q of w.ents.values()) if (w.foe(e, q, 1) && DEFS[q.kind].tier > 0 && DEFS[q.kind].tier < 4 && !DEFS[q.kind].still && q.kind !== e.kind && dist(q, e) < spec.notice && q.hp < bh && los(w.map, e.x, e.y, q.x, q.y)) { bh = q.hp; t = q; } if (t) { ai.lt = tick; w.emit({ k: 'lock', x: t.x, y: t.y, s: e.id, t: t.id, loud: 26 }); } }
      ai.lock = t?.id ?? 0; if (t) { fightAny(t); return o; } wander(.4); return o;
    }
    case 'reclaim': {
      const nest = w.items.get(ai.nest), nx = nest?.x ?? ai.hx, ny = nest?.y ?? ai.hy;
      if (e.carry) { const t = w.ents.get(e.carry); const over = !t || tick - ai.grab > 2.2 * T || e.hp < (ai.ghp ?? 0) - 40; if (over) { e.carry = 0; ai.back = tick + 5 * T; } else { t.x += (e.x - t.x) * .5; t.y += (e.y - t.y) * .5; t.vx = e.vx; t.vy = e.vy; t.stun = Math.max(t.stun, .12); go(nx, ny, .75); return o; } }
      if (hitter && dist(hitter, e) < 14 && e.cd1 > 0) { go(nx, ny, .8); return o; }
      const t = !(ai.back > tick) && e.cd1 <= 0 ? nearestFoe(w, e, spec.notice, q => DEFS[q.kind].tier > 0 && DEFS[q.kind].tier < 4 && Math.hypot(q.x - nx, q.y - ny) < 24) : null;
      if (t) { fight(t); return o; } if (Math.hypot(nx - e.x, ny - e.y) > 1) go(nx, ny, .7); return o;
    }
    case 'ram': {
      if (e.hp < d.hp * .8 && hitter) { const q = dist(hitter, e); if (e.act === 2) { return { ...o, x: e.x + Math.cos(e.actA) * 9, y: e.y + Math.sin(e.actA) * 9 }; } if (q > 4 && q < 20 && e.cd2 <= 0) { face(hitter); o.b = ABIL; return o; } fight(hitter); return o; }
      if (hitter && dist(hitter, e) < 4) { fight(hitter); return o; }
      // Marches between the mountain and the water, flattening hedges and scaring herds.
      if (!ai.to || dist(ai.to, e) < 5 || tick > ai.late) { ai.leg = !ai.leg; const l = w.homes(ai.leg ? 'water' : 'crystal'); ai.to = l.length ? w.rng.pick(l) : { x: ai.hx, y: ai.hy }; ai.late = tick + 70 * T; }
      if (tick % 10 === e.id % 10) for (const i of w.items.values()) if (i.t === I_FRUIT && i.kind === LEAF && i.n >= 1 && dist(i, e) < 2.2) { i.n = 0; i.seen = 25; }
      if (tick % (2 * T) === e.id % (2 * T)) w.noise(e.x, e.y, 12, e.id); go(ai.to.x, ai.to.y, .45); return o;
    }
  }
  return o;
  function fightAny(t: Ent) { fight(t); if (w.team(t) === -1 && o.b & ATK && e.act === 0) { /* wild against wild */ if (e.cd1 <= 0) { w.hurt(t, 30, e); e.cd1 = 1.1; } o.b = 0; } }
}
/** A Splitter copy forages for its owner. */
function cloneThink(w: World, e: Ent, o: Input): Input {
  const ai = e.ai; const go = (x: number, y: number, away = false) => { const s = steer(w, e, x, y, away); o.mx = s.x; o.my = s.y; o.x = e.x + s.x * 3; o.y = e.y + s.y * 3; };
  if ((w.tick + e.id) % 8 === 0) {
    ai.f = 0; ai.p = 0; let bd = 24;
    for (const i of w.items.values()) if ((i.t === I_CORPSE && i.n > 0) || (i.t === I_FRUIT && i.n >= 1)) { const d = dist(i, e); if (d < bd) { bd = d; ai.f = i.id; } }
    for (const t of w.ents.values()) if (w.foe(e, t) && DEFS[t.kind].tier === 0 && !DEFS[t.kind].still && !DEFS[t.kind].fly) { const d = dist(t, e) + 5; if (d < bd) { bd = d; ai.p = t.id; ai.f = 0; } }
  }
  const f = ai.f && w.items.get(ai.f), p = ai.p && w.ents.get(ai.p);
  if (f) { if (dist(f, e) > 1.7) go(f.x, f.y); else o.b = EAT; } else if (p) { go(p.x, p.y); if (dist(p, e) < 3) { o.x = p.x; o.y = p.y; o.b = ATK; } }
  else { const own = w.ents.get(e.owner); if (own && dist(own, e) > 5) go(own.x, own.y); }
  return o;
}
