import type { World } from '../sim/world';
import type { Ent } from '../sim/actor';
import { DEFS } from '../sim/defs';
import { WR } from '../sim/core';
import { obstaclesNear } from '../sim/map';

/** Picks the clearest heading toward a point, so nobody needs a navigation mesh. */
export function steer(w: World, e: Ent, tx: number, ty: number, away = false) {
  const base = away ? Math.atan2(e.y - ty, e.x - tx) : Math.atan2(ty - e.y, tx - e.x), d = DEFS[e.kind], ai = e.ai ?? (e.ai = {});
  if (d.fly) { let a = base; if (away && Math.hypot(e.x + Math.cos(a) * 5, e.y + Math.sin(a) * 5) > WR - 3) a += 1.4; return { x: Math.cos(a), y: Math.sin(a) }; }
  // Unstick: if progress stalls, commit to a sidestep for a moment.
  if (w.tick % 15 === e.id % 15) { const m = Math.hypot(e.x - (ai.sx ?? 0), e.y - (ai.sy ?? 0)); if (m < .5 && ai.trying) { ai.side = w.tick + 18; ai.sgn = w.rng.next() < .5 ? 1 : -1; } ai.sx = e.x; ai.sy = e.y; ai.trying = false; }
  ai.trying = true;
  if (ai.side > w.tick) { const a = base + ai.sgn * 1.5; return { x: Math.cos(a), y: Math.sin(a) }; }
  const obs: { x: number; y: number; r: number }[] = []; obstaclesNear(w.map, e.x, e.y, 5, o => { if (o.solid) obs.push(o); });
  const lim = Math.min(WR, w.maw) - 2.5; let ba = base, bs = -1e9;
  for (let i = 0; i < 9; i++) {
    const off = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .4, a = base + off + (ai.lean ?? 0) * .01, c = Math.cos(a), s = Math.sin(a); let q = -Math.abs(off) * .8;
    for (const o of obs) { const dx = o.x - e.x, dy = o.y - e.y, u = dx * c + dy * s, v = Math.abs(-dx * s + dy * c), rr = o.r + d.r + .15; if (u > 0 && u < 4.5 && v < rr) q -= (4.5 - u) * .7; }
    if (Math.hypot(e.x + c * 4, e.y + s * 4) > lim) q -= away ? 2.6 : 1.2;
    if (q > bs) { bs = q; ba = a; }
  }
  return { x: Math.cos(ba), y: Math.sin(ba) };
}
