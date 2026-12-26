import type { World } from '../sim/world';
import type { Ent } from '../sim/actor';
import { ATK, ABIL, DT, EAT, I_CORPSE, I_FRUIT, Input, TPS, dist, idle } from '../sim/core';
import { DEFS, K } from '../sim/defs';
import { los } from '../sim/map';
import { steer } from './steer';

const T = TPS;
function nearestFoe(w: World, e: Ent, r: number, pred?: (t: Ent) => boolean, any = 0) {
  let b: Ent | null = null, bd = r;
  for (const t of w.ents.values()) { if (!w.foe(e, t, any) || (DEFS[t.kind].still && t.kind !== K.dummy) || (pred && !pred(t))) continue; const d = dist(e, t); if (d < bd && (d < 3 || los(w.map, e.x, e.y, t.x, t.y))) { bd = d; b = t; } }
  return b;
}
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

  // A living Zero directs every wild creature.
  if (w.zero) {
    const armed = d.acts.length > 0;
    if (ai.ct > tick) { const t = nearestFoe(w, e, 7); if (t && armed) fight(t); else if (Math.hypot(ai.cx - e.x, ai.cy - e.y) > 2) go(ai.cx, ai.cy); return o; }
    if (armed) { const t = nearestFoe(w, e, 15); if (t) { fight(t); return o; } if (dist(e, w.zero) > 16 && dist(e, w.zero) < 45) { go(w.zero.x, w.zero.y, .7); return o; } }
    wander(); return o;
  }
  const scan = (tick + e.id) % 6 === 0;
  const hitter = ai.hit ? w.ents.get(ai.hit) : undefined; if (ai.hit && (!hitter || dist(hitter, e) > 26)) ai.hit = 0;

  switch (spec.style) {
    case 'flee': case 'graze': {
      if (scan) { const t = nearestFoe(w, e, spec.notice * (ai.fear > tick ? 1.8 : 1), q => Math.hypot(q.vx, q.vy) > 2.4 || dist(q, e) < spec.notice * .5); if (t || e.hurtT < .3) { ai.fear = tick + 2.2 * T; ai.from = (t ?? hitter)?.id; } }
      if (ai.fear > tick) { const f = w.ents.get(ai.from); if (f) { if (spec.style === 'flee' && ai.zig !== Math.floor(tick / 14)) { ai.zig = Math.floor(tick / 14); ai.lean = w.rng.range(-70, 70); } go(f.x, f.y, 1, true); return o; } }
      ai.lean = 0; wander(d.fly ? .5 : .4); return o;
    }
    case 'pack': {
      let n = 0, cx = 0, cy = 0; for (const t of w.ents.values()) if (t.ai?.pack === ai.pack && t.kind === e.kind) { n++; cx += t.x; cy += t.y; if (t.ai.hit && !ai.hit && dist(t, e) < 12) ai.hit = t.ai.hit; }
      if (n <= ai.size / 2) { const t = nearestFoe(w, e, 9); if (t) { go(t.x, t.y, 1, true); return o; } ai.hit = 0; }
      else if (hitter) { fight(hitter); return o; }
      cx /= n || 1; cy /= n || 1; if (Math.hypot(cx - e.x, cy - e.y) > 3.5) go(cx, cy, .6); else wander(.4); return o;
    }
    case 'seal': {
      if (e.hurtT < DT * 2 && !ai.sealAt) ai.sealAt = tick + 3.2 * T;
      if (ai.sealAt && tick > ai.sealAt) { e.sealed = 5; ai.sealAt = 0; w.emit({ k: 'seal', x: e.x, y: e.y, t: e.id }); }
      if (e.sealed > 0) return o; if (hitter && dist(hitter, e) < 5) { fight(hitter); return o; } wander(.5); return o;
    }
    case 'wary': {
      const t = nearestFoe(w, e, spec.notice, q => DEFS[q.kind].tier > 0); if (t) { const q = dist(t, e); if (q < 2.6 && e.hp > d.hp * .3 && w.map && Math.hypot(e.vx, e.vy) < 1.5) { fight(t); return o; } if (q < 11) go(t.x, t.y, 1, true); else face(t); return o; } wander(.5); return o;
    }
    case 'lurk': {
      const t = hitter && dist(hitter, e) < 12 ? hitter : nearestFoe(w, e, e.cloak ? 7 : 13, q => DEFS[q.kind].tier > 0 && DEFS[q.kind].tier < 4);
      if (t) { const q = dist(t, e); face(t); if (q < 6.5 && q > 2.4 && e.cd2 <= 0) { o.b = ABIL; e.cloak = 0; } else if (!e.cloak || q < 3) { e.cloak = 0; fight(t); } ai.calm = tick + 5 * T; return o; }
      if (!(ai.calm > tick)) { e.cloak = 1; if (!ai.moved) { ai.moved = 1; } } if (tick % (12 * T) < 3 * T) wander(.35); return o;
    }
    case 'hunt': { const t = hitter ?? nearestFoe(w, e, spec.notice, q => DEFS[q.kind].tier > 0 && DEFS[q.kind].tier < 4); if (t && Math.hypot(e.x - ai.hx, e.y - ai.hy) < 26) { fight(t); return o; } wander(.45); return o; }
    case 'enrage': {
      const rage = e.hp < d.hp * .55; if (rage && !ai.rage) { ai.rage = 1; w.emit({ k: 'frenzy', x: e.x, y: e.y, t: e.id, s: e.id, loud: 28 }); } if (rage) { e.haste = .2; e.mDmg = 1.7; } else { ai.rage = 0; e.mDmg = 1; }
      if (hitter) { fight(hitter); return o; } const t = nearestFoe(w, e, 3.6); if (t && DEFS[t.kind].tier > 0) { fight(t); return o; } wander(.4); return o;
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
      if (hitter && dist(hitter, e) < 4) { fight(hitter); return o; } wander(.4); return o;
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
