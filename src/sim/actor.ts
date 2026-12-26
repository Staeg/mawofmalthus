import { A_ABIL, A_ATK, A_EAT, A_EVO, A_NONE, A_SPC, ABIL, ATK, DT, EAT, Input, SPC, clamp, turnTo, wrap } from './core';
import { collide, heightAt, inWater } from './map';
import { DEFS, K } from './defs';
import type { World } from './world';

/** One timed action. Times are seconds. The same data drives the host, prediction and animation. */
export interface Act {
  name: string; desc: string; icon: string;
  wind: number; act: number; rec: number; cd: number;
  /** Movement and turning multipliers while the action runs. */
  move?: number; turn?: number;
  dmg?: number; range?: number; arc?: number; kb?: number;
  /** Offsets from the end of the wind-up at which fire() runs. */
  hits?: number[];
  dash?: number; dir?: 'aim' | 'move' | 'side' | 'back';
  /** Channel: stays active while the button is held. `act` is then the maximum. */
  hold?: boolean;
  /** Metres within which it is heard through fog. */
  loud?: number;
  /** Targets any point of the map. */
  map?: boolean;
  /** Invulnerable while active. */
  inv?: boolean;
  can?(w: World, e: Ent): boolean;
  start?(w: World, e: Ent): void;
  fire?(w: World, e: Ent, i: number): void;
  tick?(w: World, e: Ent, t: number): void;
  end?(w: World, e: Ent): void;
}

export class Ent {
  id = 0; kind = 0; pid = -1;
  x = 0; y = 0; vx = 0; vy = 0; face = 0; hp = 1; maxHp = 1;
  act = 0; actT = 0; actA = 0; aimX = 0; aimY = 0;
  cd1 = 0; cd2 = 0; cd3 = 0; buf = 0; bufT = 0; prev = 0;
  stun = 0; slow = 0; slowT = 0; poi = 0; poiT = 0; boost = 0; brace = 0; inv = 0; idle = 0; haste = 0;
  nut = 0; mark = 0; stA = 0; stB = 0; carry = 0; poss = 0; sealed = 0;
  mDmg = 1; mSpd = 1; mCd = 1; hoard = 0; nx = 999; ny = 999; dashA = 0;
  /** Envy's last two filling foods, packed. A Brawler's toughness from fighting, 0 to 1. */
  ate = 0; grit = 0;
  // Host only
  dotT = 0; dotV = 0; dotBy = 0; reveal = 0; life = Infinity; hurtT = 99; by = 0; born = 0; rew = 0; moved = 0; owner = 0;
  hx = new Float32Array(8); hy = new Float32Array(8);
  ai: any = null; cloak = 0; dead = false; nap = false;
  /** Last attacker, the tick of the last blow given or taken, and Envy's current meal. */
  foe = 0; clash = -999; ateF = -1; ateN = 0;
}
/** Fields a client needs to continue its own creature exactly. Order is the wire format. */
export const PRED: (keyof Ent)[] = ['x', 'y', 'vx', 'vy', 'face', 'hp', 'maxHp', 'act', 'actT', 'actA', 'aimX', 'aimY', 'cd1', 'cd2', 'cd3', 'buf', 'bufT', 'prev', 'stun', 'slow', 'slowT', 'poi', 'poiT', 'boost', 'brace', 'inv', 'idle', 'haste', 'nut', 'mark', 'stA', 'stB', 'carry', 'poss', 'sealed', 'mDmg', 'mSpd', 'mCd', 'hoard', 'nx', 'ny', 'dashA', 'ate', 'grit'];

export const RELEASE: Act = { name: 'Return', desc: 'Snap back into your own body.', icon: '⟲', wind: 0, act: .1, rec: .1, cd: .3, fire(w, e) { w.unpossess(e); } };

export function getAct(e: Ent, slot: number): Act | undefined {
  if (e.poss && slot === A_ABIL) return RELEASE;
  const d = DEFS[e.kind];
  if (e.kind === K.envy && slot >= A_ABIL) { const s = DEFS[slot === A_ABIL ? e.stA : e.stB]; return s.stealAct ?? s.acts[1]; }
  return d.acts[slot - 1];
}
const cdKey = ['', 'cd1', 'cd2', 'cd3'] as const;
export const cdOf = (e: Ent, slot: number) => e[cdKey[slot] as 'cd1'];
const bitOf = [0, ATK, ABIL, SPC, EAT];

export function speedOf(w: World, e: Ent) {
  const d = DEFS[e.kind]; let s = d.speed * e.mSpd;
  if (e.slowT > 0) s *= 1 - e.slow;
  if (e.haste > 0) s *= 1.35;
  if (e.sealed > 0) s = 0;
  if (!d.fly && inWater(w.map, e.x, e.y)) s *= .74;
  if (e.kind === K.apex) s *= 1 + Math.min(.4, e.nut / 900);
  if (e.kind === K.greed && Math.hypot(e.x - e.nx, e.y - e.ny) < 18) s *= 1 + .06 * Math.min(5, e.hoard);
  if (e.carry) s *= e.kind === K.greed ? .82 : 1;
  if (e.mark) {
    const t = w.ents.get(e.mark);
    if (t) { const to = (t.x - e.x) * e.vx + (t.y - e.y) * e.vy, up = DEFS[t.kind].tier > d.tier; if (up ? to < 0 : to > 0) s *= up ? 1.32 : 1.27; }
  }
  return s;
}

function start(w: World, e: Ent, slot: number, inp: Input) {
  const A = getAct(e, slot)!;
  e.act = slot; e.actT = 0; e.buf = 0; e.aimX = inp.x; e.aimY = inp.y;
  e.actA = Math.atan2(inp.y - e.y, inp.x - e.x);
  const total = A.wind + A.act + A.rec;
  (e as any)[cdKey[slot]] = (A.hold ? 0 : total) + A.cd * e.mCd;
  if (A.dash) {
    const mv = Math.hypot(inp.mx, inp.my) > .2 ? Math.atan2(inp.my, inp.mx) : e.actA;
    e.dashA = A.dir === 'move' ? mv : A.dir === 'back' ? e.actA + Math.PI : A.dir === 'side' ? e.actA + (wrap(mv - e.actA) >= 0 ? 1 : -1) * Math.PI / 2 : e.actA;
  }
  if (slot !== A_SPC || !A.dash) e.face = turnTo(e.face, e.actA, 1.6);
  w.emit({ k: 'start', x: e.x, y: e.y, s: e.id, n: slot, loud: A.loud ?? (slot === A_ATK && DEFS[e.kind].temper === 'brawl' ? 30 : undefined) });
  A.start?.(w, e);
  for (let i = 0, h = A.hits ?? [0]; i < h.length; i++) if (A.wind + h[i] <= 0) fire(w, e, A, i);
}
function fire(w: World, e: Ent, A: Act, i: number) {
  if (e.kind === K.sloth || A.dmg || A.fire) w.emit({ k: 'fire', x: e.x, y: e.y, s: e.id, n: e.act, c: i, loud: A.loud });
  if (A.fire) A.fire(w, e, i); else if (A.dmg) w.hitArc(e, A.range!, A.arc!, A.dmg, { kb: A.kb });
  if (e.act === A_ATK) e.idle = 0;
}
export function stopAct(w: World, e: Ent) { if (e.act >= A_ATK && e.act <= A_SPC) getAct(e, e.act)?.end?.(w, e); e.act = A_NONE; e.actT = 0; }

export function stepActor(w: World, e: Ent, inp: Input) {
  const d = DEFS[e.kind], b = inp.b;
  for (const k of ['cd1', 'cd2', 'cd3', 'bufT', 'stun', 'slowT', 'poiT', 'boost', 'brace', 'inv', 'haste', 'sealed'] as const) if (e[k] > 0) e[k] = Math.max(0, e[k] - DT);
  if (!e.poiT) e.poi = 0;
  e.idle = Math.min(20, e.idle + DT);
  const press = b & ~e.prev; e.prev = b;
  for (let s = 1; s <= 3; s++) if (press & bitOf[s]) { e.buf = s; e.bufT = .14; }
  if (!e.bufT) e.buf = 0;
  let want = e.buf || (b & ATK ? A_ATK : 0);
  const aim = Math.atan2(inp.y - e.y, inp.x - e.x);
  let mv = 1, tr = 1, dashing = 0;

  if (e.stun > 0) { if (e.act && e.act !== A_EVO) stopAct(w, e); mv = 0; tr = .1; if (e.act === A_EVO) e.actT += DT; }
  else {
    if (e.act >= A_ATK && e.act <= A_SPC) {
      const A = getAct(e, e.act);
      if (!A) e.act = A_NONE;
      else {
        const p = e.actT; let end = A.wind + A.act + A.rec;
        e.actT += DT;
        if (e.act === A_ATK || A.hold) e.actA = turnTo(e.actA, aim, (A.turn ?? .6) * d.turn * DT);
        const slot = e.act;
        for (let i = 0, h = A.hits ?? [0]; i < h.length; i++) { const th = A.wind + h[i]; if (th > 0 && p < th && e.actT >= th && e.act === slot) fire(w, e, A, i); }
        if (e.act === slot) {
          const live = e.actT >= A.wind && e.actT < A.wind + A.act;
          if (live) { A.tick?.(w, e, e.actT - A.wind); if (A.dash) dashing = A.dash; if (A.inv) e.inv = Math.max(e.inv, DT * 1.5); }
          if (A.hold && e.act === slot && live && !(b & bitOf[slot])) { e.actT = A.wind + A.act; }
          if (A.hold && p < A.wind + A.act && e.actT >= A.wind + A.act) (e as any)[cdKey[slot]] = A.rec + A.cd * e.mCd * clamp((p - A.wind) / A.act, .25, 1);
          mv = A.move ?? .45; tr = A.turn ?? .6; end = A.wind + A.act + A.rec;
          // The recovery tail of an attack can be cancelled by an ability, and its wind-up by Space.
          if (want > A_ATK && slot === A_ATK && (e.actT > A.wind + A.act || (want === A_SPC && e.actT < A.wind)) && ready(w, e, want)) stopAct(w, e);
          else if (e.actT >= end - 1e-6) stopAct(w, e);
        }
      }
    } else if (e.act === A_EAT) {
      const p = Math.floor(e.actT / .34); e.actT += DT; mv = d.temper === 'avoid' ? 1 : .6; tr = .9;
      if (!(b & EAT) || (want && ready(w, e, want)) || !w.foodNear(e)) stopAct(w, e);
      else if (Math.floor(e.actT / .34) > p) w.chomp(e);
    } else if (e.act === A_EVO) { e.actT += DT; mv = 0; tr = 0; want = 0; if (w.auth && e.actT >= 2) w.finishEvolve(e); }
    if (e.act === A_NONE) {
      if (want && ready(w, e, want)) { start(w, e, want, inp); const A = getAct(e, e.act); if (A) { mv = A.move ?? .45; tr = A.turn ?? .6; if (A.dash && A.wind <= 0) dashing = A.dash; } }
      else if (b & EAT && !(b & ATK) && !want && !d.neutral && w.foodNear(e)) { e.act = A_EAT; e.actT = 0; w.emit({ k: 'start', x: e.x, y: e.y, s: e.id, n: A_EAT }); }
    }
    for (let s = 1; s <= 3; s++) if (press & bitOf[s] && e.act !== s && e.buf === s && (cdOf(e, s) > .14 || (getAct(e, s)?.can && !getAct(e, s)!.can!(w, e)))) { e.buf = 0; w.emit({ k: 'deny', x: e.x, y: e.y, s: e.id, n: s }); }
  }
  e.face = turnTo(e.face, e.act >= A_ATK && e.act <= A_SPC && !dashing ? e.actA : aim, d.turn * tr * DT);

  // Movement
  let mx = inp.mx, my = inp.my; const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  if (dashing) { e.vx = Math.cos(e.dashA) * dashing; e.vy = Math.sin(e.dashA) * dashing; }
  else {
    let s = speedOf(w, e) * mv;
    if (ml > .05 && !d.fly) { const g = heightAt(w.map, e.x + mx * .8, e.y + my * .8) - heightAt(w.map, e.x - mx * .8, e.y - my * .8); s *= clamp(1 - g * .42, .6, 1.35); }
    const k = 1 - Math.exp(-(ml > .05 ? d.acc : d.stop ?? d.acc) * DT);
    e.vx += (mx * s - e.vx) * k; e.vy += (my * s - e.vy) * k;
  }
  const vl = Math.hypot(e.vx, e.vy), n = Math.max(1, Math.ceil(vl * DT / .4));
  for (let i = 0; i < n; i++) {
    e.x += e.vx * DT / n; e.y += e.vy * DT / n;
    if (collide(w.map, e, d.r, d.fly) && dashing) w.bumped(e);
  }
  // Bodies push each other apart softly.
  if (d.r > 0 && !d.fly) for (const t of w.ents.values()) {
    if (t === e || t.dead) continue; const q = DEFS[t.kind]; if (q.fly || !q.r) continue;
    const dx = e.x - t.x, dy = e.y - t.y, m = (d.r + q.r) * .85; if (dx > m || dx < -m || dy > m || dy < -m) continue;
    const l = Math.hypot(dx, dy); if (l < m && l > 1e-3) { const p = Math.min(.16, (m - l) * .4 * clamp(q.mass / d.mass, .2, 1.6)); e.x += dx / l * p; e.y += dy / l * p; }
  }
}
export function ready(w: World, e: Ent, slot: number) { const A = getAct(e, slot); return !!A && cdOf(e, slot) <= 1e-6 && (!A.can || A.can(w, e)); }
