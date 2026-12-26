import type { Player, World } from '../sim/world';
import { Ent, cdOf, ready } from '../sim/actor';
import { ABIL, ATK, EAT, I_CORPSE, I_FRUIT, I_MUTAGEN, Input, SPC, TPS, dist, idle } from '../sim/core';
import { DEFS, K } from '../sim/defs';
import { FOODS, PLANT_TIER, dietMul, gameOf } from '../sim/food';
import { los } from '../sim/map';
import { slothPower } from '../sim/creatures/tier3';
import { steer } from './steer';

/** 1 easy, 2 normal, 3 hard. Skill changes reactions, aim and judgement, never health or damage. */
const SKILL = [{ react: 14, err: 1, dodge: .1, greed: 1 }, { react: 14, err: 1.1, dodge: .12, greed: .75 }, { react: 7, err: .5, dodge: .4, greed: 1 }, { react: 3, err: .15, dodge: .8, greed: 1.15 }];
const DPS = [3, 22, 36, 46, 85];
const power = (e: Ent) => Math.pow(Math.max(1, e.hp), .9) * DPS[DEFS[e.kind].tier] * (e.boost ? 2 : 1) * (DEFS[e.kind].neutral ? .62 : 1);

/** Decides like a player, with auto-eat on. */
export function botThink(w: World, p: Player): Input { const o = decide(w, p), me = p.ent; if (!(o.b & ATK) && p.ctrl === me.id && (p.brain.mode !== 'flee' || DEFS[me.kind].temper === 'avoid') && !(me.kind === K.collector && p.brain.scalp)) o.b |= EAT; return o; }
function decide(w: World, p: Player): Input {
  const o = idle(), me = p.ent, sk = SKILL[p.bot || 2], tick = w.tick, d = DEFS[me.kind], b = p.brain ?? (p.brain = { ox: 0, oy: 0, eff: 0 });
  const e = w.ents.get(p.ctrl) ?? me; if (e !== me) { return puppetPlay(w, e); }
  if (!(b.next > tick)) { b.next = tick + sk.react; think(w, p, b, sk); b.ox = w.rng.range(-1, 1) * sk.err; b.oy = w.rng.range(-1, 1) * sk.err; }
  const go = (x: number, y: number, away = false) => { const s = steer(w, me, x, y, away); o.mx = s.x; o.my = s.y; if (!o.b) { o.x = me.x + s.x * 5; o.y = me.y + s.y * 5; } };
  o.x = me.x + Math.cos(me.face) * 4; o.y = me.y + Math.sin(me.face) * 4;
  const t: Ent | undefined = b.tgt ? w.ents.get(b.tgt) : undefined;
  if (me.act === 5) return o;
  if (b.mode === 'flee' && b.threat) { const q = w.ents.get(b.threat); if (q) { go(q.x, q.y, true); escape(w, me, q, o, tick); return o; } }
  if (b.mode === 'item') { const it = w.items.get(b.item); if (it && w.edible(me, it)) { if (dist(it, me) > d.r + .8) go(it.x, it.y); else o.b = EAT; b.scalp = me.kind === K.collector && it.t === I_CORPSE && p.scalps.reduce((a, c) => a + c, 0) < 3 && me.hp > me.maxHp * .5; if (b.scalp && dist(it, me) < 2.4) o.b = ABIL; if (dist(it, me) > 14) travel(w, me, it, o); return o; } }
  if (b.mode === 'heal') { if (Math.hypot(b.hx - me.x, b.hy - me.y) > 1) go(b.hx, b.hy); return o; }
  if (b.mode === 'hunt' && t && !t.dead) { fight(w, p, me, t, o, b, sk, go); return o; }
  if (b.gx === undefined || Math.hypot(b.gx - me.x, b.gy - me.y) < 3 || tick > b.gt) { const s = pasture(w, me) ?? w.freeSpot(me.x * .4, me.y * .4, 10, 50, 1); b.gx = s.x; b.gy = s.y; b.gt = tick + 14 * TPS; }
  go(b.gx, b.gy); idlePlay(w, p, me, o, b); return o;
}

/** Somewhere a favourite plant is known to grow, not too far off. */
function pasture(w: World, me: Ent) { const l = w.map.plants.filter(q => { const s = dist(q, me); return s > 9 && s < 55 && Math.hypot(q.x, q.y) < w.maw - 5 && dietMul(me, q.f) > 1; }); if (!l.length || w.rng.next() < .3) return null; let b = l[0], bs = 0; for (let k = 0; k < 5; k++) { const q = w.rng.pick(l), s = dietMul(me, q.f) / (18 + dist(q, me)); if (s > bs) { bs = s; b = q; } } return b; }
function think(w: World, p: Player, b: any, sk: typeof SKILL[0]) {
  const me = p.ent, eyes = w.eyes(p.pid), my = power(me) * sk.greed, tier = DEFS[me.kind].tier, tm = DEFS[me.kind].temper, shy = tm === 'avoid' && !w.finale; b.mode = 'roam'; b.scalp = false; b.threat = 0;
  let threat = 0, td = 1e9, best = 0, bs = 0; const old = b.tgt;
  for (const t of w.ents.values()) {
    if (!w.foe(me, t) || t.kind === K.eye || t.kind === K.dummy) continue; const q = dist(me, t); if (q > 32 || !w.visible(p, t, eyes)) continue;
    const dt = DEFS[t.kind], pw = power(t), hostile = !dt.neutral || (dt.tier > 0 && (t.ai?.hit === me.id || ['hunt', 'lurk', 'fixate', 'reclaim'].includes(dt.ai!.style) || w.zero !== null));
    if (hostile && pw > my * (shy ? 1.05 : tm === 'brawl' ? 1.5 : 1.35) && q < (dt.neutral ? 11 : 17) && q < td) { td = q; threat = t.id; }
    if (dt.still && t.kind !== K.tentacle) continue;
    if (pw < my * 1.15 || (w.finale && !dt.neutral && dt.tier === 4 && alliesNear(w, p, t) > 0)) {
      if (t.sealed > 0) continue; const chase = Math.max(0, dt.speed - DEFS[me.kind].speed + .3);
      let s = (dt.nut * (.4 + .6 * dietMul(me, gameOf(t.kind))) + (dt.neutral ? 0 : tier === 4 ? 200 : shy ? 0 : 26) + (t.hp < t.maxHp * .5 ? 12 : 0)) / (5 + q + chase * 13 + t.hp / DPS[tier]); if (t.id === old) s *= 1.35; if (tm === 'opp' && w.hurting(me, t)) s *= 1.5; if (tm === 'stalk' && w.unaware(me, t)) s *= 1.4; if (s > bs) { bs = s; best = t.id; }
    }
  }
  if (threat && (td < 13 || me.hp < me.maxHp * .6)) { b.mode = 'flee'; b.threat = threat; return; }
  let item = 0, is = bs;
  for (const it of w.items.values()) {
    if ((it.t !== I_CORPSE && it.t !== I_FRUIT && it.t !== I_MUTAGEN) || (it.t !== I_CORPSE && it.n < 1) || (it.t === I_MUTAGEN && tier === 4)) continue; const q = dist(me, it); if (q > 34 || !w.edible(me, it)) continue;
    if (q > 22 && !w.sees(p, it.x, it.y, eyes)) continue; if (Math.hypot(it.x, it.y) > w.maw - 2) continue;
    const m = w.worth(me, it), s = ((it.t === I_CORPSE ? it.n * 1.5 * (.4 + .6 * m) : it.t === I_FRUIT ? FOODS[it.kind].v * PLANT_TIER[tier] * Math.min(it.n, 3) * m * .75 : 12) + (me.hp < me.maxHp * .6 ? 10 : 0)) / (4 + q); if (s > is) { is = s; item = it.id; }
  }
  const danger = !!w.ents.get(threat) && td < 16;
  if (me.hp < me.maxHp * (tier === 4 ? .3 : .42) && !danger && !(best && (w.ents.get(best)?.hp ?? 99) < 20)) { let bd = 45; for (const q of w.map.pools) { const s = dist(me, q); if (s < bd && Math.hypot(q.x, q.y) < w.maw - 4) { bd = s; b.mode = 'heal'; b.hx = q.x; b.hy = q.y; } } if (b.mode === 'heal') { if (item && is > .9) { b.mode = 'item'; b.item = item; } return; } }
  if (item) { b.mode = 'item'; b.item = item; return; }
  if (best) { b.mode = 'hunt'; b.tgt = best; return; }
  b.tgt = 0;
  // In the finale the strongest go looking for whoever is left.
  if (w.finale && (tier === 4 || w.time > 900)) { let bd = 1e9; for (const q of w.players) if (q !== p && q.alive) { const s = dist(q.ent, me); if (s < bd) { bd = s; b.gx = q.ent.x + w.rng.range(-9, 9); b.gy = q.ent.y + w.rng.range(-9, 9); b.gt = w.tick + 90; b.prey = q.ent.id; } } }
  else if (Math.hypot(me.x, me.y) > w.maw - 8) { b.gx = b.gy = 0; b.gt = w.tick + 200; }
}
function alliesNear(w: World, p: Player, t: Ent) { let n = 0; for (const q of w.players) if (q !== p && q.alive && q.ent !== t && dist(q.ent, t) < 14) n++; return n; }
function travel(w: World, me: Ent, to: { x: number; y: number }, o: Input) { if ((me.kind === K.traveler || me.kind === K.apex) && me.kind === K.traveler && ready(w, me, 2) && w.tick % 9 === 0) { o.b |= ABIL; o.x = to.x; o.y = to.y; } }

function escape(w: World, me: Ent, q: Ent, o: Input, tick: number) {
  const near = dist(me, q) < 8, k = DEFS[me.kind].key, away = () => { o.x = me.x + o.mx * 8; o.y = me.y + o.my * 8; }; if (!near || tick % 4) return;
  if (k === 'traveler' && ready(w, me, 2)) { o.b |= ABIL; away(); return; }
  if (k === 'marker' && me.mark !== q.id && ready(w, me, 2)) { o.b |= ABIL; o.x = q.x; o.y = q.y; return; }
  if (k === 'turquoise') { if (ready(w, me, 3)) { o.b |= SPC; o.x = q.x; o.y = q.y; } return; }
  if (k === 'pride' && dist(me, q) < 4.5) { o.b |= SPC; return; }
  if (k === 'greed') { o.b |= SPC; return; }
  if (ready(w, me, 3) && k !== 'traveler' && k !== 'zero' && k !== 'ultimate') { o.b |= SPC; away(); }
}
function idlePlay(w: World, p: Player, me: Ent, o: Input, b: any) {
  const k = DEFS[me.kind].key, r = w.rng.next();
  if (k === 'ochre' && ready(w, me, 2) && r < .05 && [...w.ents.values()].filter(x => x.kind === K.eye && x.pid === p.pid && dist(x, me) < 13).length === 0) o.b |= ABIL;
  if (k === 'splitter' && me.nut > 40 && r < .02) o.b |= ABIL;
  if (k === 'greed' && r < .01) o.b |= SPC;
  if (k === 'ultimate') { o.mx = o.my = 0; const q = nearestClaimedFoe(w, me); if (q) { o.x = q.x; o.y = q.y; o.b = w.sproutRoom(me) && ready(w, me, 2) ? ABIL : ATK; } else if (ready(w, me, 2) && w.sproutRoom(me) && r < .06) { o.x = me.x + w.rng.range(-20, 20); o.y = me.y + w.rng.range(-20, 20); o.b = ABIL; } }
  if ((k === 'omega' || k === 'apex') && ready(w, me, 2) && r < (k === 'omega' ? .08 : .04)) { const q = w.players.filter(x => x !== p && x.alive); if (q.length) { const t = w.rng.pick(q).ent; o.x = t.x + t.vx * (k === 'omega' ? .8 : 1) + w.rng.range(-6, 6); o.y = t.y + t.vy * .8 + w.rng.range(-6, 6); o.b = ABIL; b.nukes = (b.nukes ?? 0) + 1; } }
  if (k === 'zero' && ready(w, me, 3)) { const q = w.players.filter(x => x !== p && x.alive); if (q.length && r < .05) { const t = w.rng.pick(q).ent; o.x = t.x; o.y = t.y; o.b = SPC; } }
}
function nearestClaimedFoe(w: World, me: Ent) { let b: Ent | null = null, bd = 99; for (const t of w.ents.values()) if (w.foe(me, t) && t.kind !== K.eye && DEFS[t.kind].tier > 0) { const near = w.claimed(t.x, t.y) || w.claimed(t.x + 5, t.y) || w.claimed(t.x - 5, t.y) || w.claimed(t.x, t.y + 5) || w.claimed(t.x, t.y - 5); const d = dist(t, me) - (t.pid >= 0 ? 40 : 0); if (near && d < bd) { bd = d; b = t; } } return b; }
function puppetPlay(w: World, e: Ent): Input { const o = idle(); let b: Ent | null = null, bd = 30; for (const t of w.ents.values()) if (w.foe(e, t) && t.pid >= 0) { const d = dist(t, e); if (d < bd) { bd = d; b = t; } } if (!b) { o.b = w.tick % 20 === 0 ? ABIL : 0; o.x = e.x + 1; o.y = e.y; return o; } const s = steer(w, e, b.x, b.y); o.mx = s.x; o.my = s.y; o.x = b.x; o.y = b.y; if (bd < 3.4) o.b = ATK; return o; }

function fight(w: World, p: Player, me: Ent, t: Ent, o: Input, b: any, sk: typeof SKILL[0], go: (x: number, y: number, away?: boolean) => void) {
  const k = DEFS[me.kind].key, q = dist(me, t), r = w.rng.next(), A = DEFS[me.kind].acts, reach = (A[0].range ?? 2.5) + DEFS[me.kind].r + DEFS[t.kind].r * .6, big = DEFS[t.kind].tier > 0;
  const aim = (lead = .12) => { o.x = t.x + t.vx * lead + b.ox; o.y = t.y + t.vy * lead + b.oy; }, use = (bit: number) => { if (w.tick % 3 === 0) o.b |= bit; };
  let want = reach * .8; if (k === 'pride') want = 10; if (k === 'ultimate') want = 0;
  if (q > want && k !== 'ultimate') go(t.x + t.vx * .2, t.y + t.vy * .2); else if (k === 'pride' && q < 7 && big) go(t.x, t.y, true); else { const a = Math.atan2(t.y - me.y, t.x - me.x) + 1.6 * ((p.pid + (w.tick >> 6)) % 2 ? 1 : -1); o.mx = Math.cos(a) * .7; o.my = Math.sin(a) * .7; }
  aim();
  if (t.act > 0 && t.actT < .12 && t.act < 4 && q < 5 && r < sk.dodge * .3 && ready(w, me, 3) && ['collector', 'marker', 'splitter', 'turquoise', 'omega'].includes(k)) { o.b = SPC; return; }
  if (q < reach) { if (k === 'sloth' && slothPower(me.idle) < Math.min(110, t.hp) && big && me.hurtT > .3) { /* wait for a heavier blow */ } else o.b = ATK; }
  switch (k) {
    case 'traveler': if (q > 4.5 && q < 11 && ready(w, me, 2)) { use(ABIL); aim(0); } break;
    case 'splitter': if (big && me.nut > 30 && r < .01) use(ABIL); break;
    case 'marker': if (me.mark !== t.id && q > 4 && ready(w, me, 2)) { use(ABIL); aim(0); } break;
    case 'crimson': if (big && q < 6 && t.hp > 70 && me.hp > me.maxHp * .45 && me.nut > 30 && !me.boost) use(ABIL); else if (q > 4 && q < 8) use(SPC); break;
    case 'ochre': if (big && q > 5 && q < 9 && r < .06) use(SPC); break;
    case 'turquoise': if (q < 5 && t.poi >= 2) use(ABIL); break;
    case 'onyx': if (q < 9 && q > 2 && t.hp < t.maxHp * .6 && big) use(ABIL); else if (q > 7 && r < .1) use(SPC); break;
    case 'pride': if (q < 13.5 && (me.cd2 <= 0 || me.act === 2) && los(w.map, me.x, me.y, t.x, t.y)) o.b = ABIL; if (q < 4.6 && big) use(SPC); break;
    case 'envy': if (cdOf(me, 2) <= 0 && q < 10 && r < .2) use(ABIL); else if (cdOf(me, 3) <= 0 && q < 8 && r < .1) use(SPC); break;
    case 'sloth': if (me.hurtT < .4 && q < 5 && slothPower(me.idle) < 60 && r < .1) o.b |= ABIL; if (me.act === 2 && me.actT < 1.2) o.b |= ABIL; if (q > 4 && q < 8 && r < .1) use(SPC); break;
    case 'greed': if (q < 6 && r < .06 && big) use(SPC); break;
    case 'apex': if (q > 5 && q < 9) use(SPC); break;
    case 'omega': if (big && q < 30 && t.pid >= 0 && r < .1) { use(ABIL); aim(.9); } if (me.hurtT < .2 && r < .1) use(SPC); break;
    case 'ultimate': { const c = nearestClaimedFoe(w, me); if (c) { o.x = c.x + c.vx * .25; o.y = c.y + c.vy * .25; if (ready(w, me, 2) && w.sproutRoom(me)) o.b = ABIL; else o.b = ATK; } o.mx = o.my = 0; break; }
    case 'zero': if (ready(w, me, 3) && r < .2) use(SPC); if (q < 8 && t.pid >= 0 && me.hp < me.maxHp * .8) go(t.x, t.y, true); break;
  }
}
