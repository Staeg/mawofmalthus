import { FRUIT, LEAF, LICHEN, REED, Rng, WR, TAU, clamp, noise, smooth, wrap } from './core';

export const JUNGLE = 0, MOUNTAIN = 1, DESERT = 2;
export const O_TREE = 0, O_ROCK = 1, O_CRYSTAL = 2, O_SPIRE = 3, O_BUSH = 4;
export const GN = 160, GH = 80;
export interface Obs { x: number; y: number; r: number; t: number; s: number; solid: boolean }
/** A place where food grows. `g` groups plants that ripen together, `e` counts steps from the end of a hedge. */
export interface Plant { x: number; y: number; f: number; g: number; e: number }
export interface Pool { x: number; y: number; r: number }
export interface MapData {
  seed: number; arena: boolean; h: Float32Array; biome: Uint8Array; water: Uint8Array; block: Uint8Array;
  obs: Obs[]; hash: Obs[][]; spawns: { x: number; y: number }[]; plants: Plant[];
  pools: Pool[]; peak: { x: number; y: number };
}
const HC = 4, HN = GN / HC;
export const cell = (x: number, y: number) => clamp(Math.floor(y + GH), 0, GN - 1) * GN + clamp(Math.floor(x + GH), 0, GN - 1);
const hcell = (v: number) => clamp(Math.floor((v + GH) / HC), 0, HN - 1);

export function genMap(seed: number, arena = false): MapData {
  const rng = new Rng(seed * 7919 + 13), V = GN + 1;
  const rot = rng.range(0, TAU), rivA = rng.range(0, TAU), rivP = rng.range(0, TAU), ns = rng.int(1e6);
  const mirror = rng.next() < .5 ? 1 : -1;
  const biomeAt = (x: number, y: number) => {
    if (arena) return JUNGLE;
    const a = Math.atan2(y, x) * mirror + rot + (noise(x * .06, y * .06, ns) - .5) * 1.1;
    return Math.floor(((a % TAU) + TAU) % TAU / (TAU / 3)) % 3;
  };
  const sector = (k: number, r: number) => { const a = (((k + .5) * TAU / 3) - rot) * mirror; return { x: Math.cos(a) * r, y: Math.sin(a) * r }; };
  const peak = sector(MOUNTAIN, 46), des = sector(DESERT, 46), jun = sector(JUNGLE, 46);
  const pools: Pool[] = arena ? [{ x: 14, y: 10, r: 4 }] : [{ x: 0, y: 0, r: 7 }];
  if (!arena) {
    const off = (c: { x: number; y: number }, d: number, r: number) => { const a = rng.range(0, TAU); pools.push({ x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d, r }); };
    off(des, 4, 4.2); off(des, 20, 3.4); off(des, 21, 3.2); off(jun, 12, 3.6); off(jun, 20, 3); off(peak, 27, 3.2); off(peak, 27, 2.8);
  }
  const ca = Math.cos(rivA), sa = Math.sin(rivA);
  const wet = (x: number, y: number) => { // >0 inside water, metres of depth from the shore
    let d = -99;
    if (!arena) {
      const u = x * ca + y * sa, v = -x * sa + y * ca;
      const pk = Math.hypot(x - peak.x, y - peak.y);
      if (pk > 27) d = 2.7 - Math.abs(v - 11 * Math.sin(u * .055 + rivP) - Math.sin(rivP) * -11);
    }
    for (const p of pools) d = Math.max(d, p.r - Math.hypot(x - p.x, y - p.y));
    return d;
  };
  const h = new Float32Array(V * V), biome = new Uint8Array(GN * GN), water = new Uint8Array(GN * GN), block = new Uint8Array(GN * GN);
  for (let j = 0; j < V; j++) for (let i = 0; i < V; i++) {
    const x = i - GH, y = j - GH, pd = Math.hypot(x - peak.x, y - peak.y);
    let z = noise(x * .09, y * .09, ns + 1) * 1.1;
    if (!arena) { z += 15 * smooth(1 - pd / 34) + 2.2 * smooth(1 - pd / 30) * noise(x * .22, y * .22, ns + 2); }
    const w = wet(x, y); z -= smooth((w + 1.6) / 2.6) * 1.3;
    const edge = Math.hypot(x, y) - WR; if (edge > -3) z -= smooth((edge + 3) / 9) * 9;
    h[j * V + i] = z;
  }
  for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) {
    const x = i - GH + .5, y = j - GH + .5;
    biome[j * GN + i] = !arena && Math.hypot(x - peak.x, y - peak.y) < 25 ? MOUNTAIN : biomeAt(x, y);
    water[j * GN + i] = wet(x, y) > 0 ? 1 : 0;
  }
  const spawns: { x: number; y: number }[] = [], a0 = rng.range(0, TAU);
  for (let i = 0; i < 12; i++) for (let k = 0; k < 20; k++) {
    const a = a0 + i * TAU / 12 + rng.range(-.12, .12), r = arena ? 6 : rng.range(48, 62), x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (wet(x, y) < -1 && (arena || Math.hypot(x - peak.x, y - peak.y) > 16)) { spawns.push({ x, y }); break; }
  }
  const obs: Obs[] = [], hash: Obs[][] = Array.from({ length: HN * HN }, () => []);
  const near = (x: number, y: number, d: number) => {
    for (let j = hcell(y - d - 2.6); j <= hcell(y + d + 2.6); j++) for (let i = hcell(x - d - 2.6); i <= hcell(x + d + 2.6); i++)
      for (const o of hash[j * HN + i]) if (Math.hypot(o.x - x, o.y - y) < d + o.r) return true;
    return false;
  };
  const put = (x: number, y: number, r: number, t: number) => {
    const o = { x, y, r, t, s: rng.next(), solid: t !== O_BUSH }; obs.push(o); hash[hcell(y) * HN + hcell(x)].push(o);
  };
  const scatter = (n: number, b: number, t: number, r0: number, r1: number, gap: number) => {
    for (let k = 0, c = 0; k < n * 14 && c < n; k++) {
      const a = rng.range(0, TAU), q = Math.sqrt(rng.next()) * (WR - 3), x = Math.cos(a) * q, y = Math.sin(a) * q, r = rng.range(r0, r1);
      if (biome[cell(x, y)] !== b || wet(x, y) > -1.2 - r || near(x, y, r + gap) || spawns.some(s => Math.hypot(s.x - x, s.y - y) < 4 + r)) continue;
      if (!arena && Math.hypot(x - peak.x, y - peak.y) < 5) continue;
      put(x, y, r, t); c++;
    }
  };
  if (arena) {
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; put(Math.cos(a) * 25, Math.sin(a) * 25, rng.range(1.2, 2), i % 2 ? O_ROCK : O_CRYSTAL); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + .3; put(Math.cos(a) * 16, Math.sin(a) * 16, .7, O_TREE); }
    put(-9, 9, 1.7, O_BUSH); put(-11, 7, 1.5, O_BUSH);
  } else {
    scatter(230, JUNGLE, O_TREE, .5, .9, 1.5); scatter(85, JUNGLE, O_BUSH, 1.3, 2, .5);
    scatter(75, MOUNTAIN, O_ROCK, .9, 2.4, 1.9); scatter(45, MOUNTAIN, O_CRYSTAL, .5, .9, 1.8); scatter(12, MOUNTAIN, O_BUSH, 1.2, 1.7, 1);
    scatter(34, DESERT, O_SPIRE, .5, 1.2, 4); scatter(12, DESERT, O_ROCK, .8, 1.7, 4); scatter(12, DESERT, O_TREE, .5, .7, 3);
  }
  for (const o of obs) for (let j = Math.floor(o.y - o.r); j <= o.y + o.r; j++) for (let i = Math.floor(o.x - o.r); i <= o.x + o.r; i++)
    if (Math.hypot(i + .5 - o.x, j + .5 - o.y) < o.r + .25) { const c = cell(i + .5, j + .5); if (block[c] !== 1) block[c] = o.solid ? 1 : 2; }
  // Food. Each plant has a recognisable place and pattern.
  const plants: Plant[] = []; let grp = 0;
  const grow = (f: number, x: number, y: number, g: number, e = 0, gap = 2.2, dry = .6, clear = .7) => { if (Math.hypot(x, y) > (arena ? 25 : WR - 4) || wet(x, y) > -dry || near(x, y, clear) || plants.some(p => Math.hypot(p.x - x, p.y - y) < gap)) return false; plants.push({ x, y, f, g, e }); return true; };
  /** Leaf grows in long, gently curving hedges. */
  const hedge = (x: number, y: number, n: number) => { let a = rng.range(0, TAU); const at: Plant[] = [], g = ++grp; for (let i = 0; i < n; i++) { if (grow(LEAF, x, y, g, 0, 1.25)) at.push(plants[plants.length - 1]); x += Math.cos(a) * 1.4; y += Math.sin(a) * 1.4; a += rng.range(-.3, .3); } at.forEach((p, i) => { p.e = Math.min(i, at.length - 1 - i); }); return at.length; };
  // Every start gets the same access to food, so no spawn is unfair.
  for (const s of spawns) {
    for (let k = 0, c = 0; k < 40 && c < 2; k++) { const a = rng.range(0, TAU), r = rng.range(5, 11); if (grow(FRUIT, s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, ++grp)) c++; }
    for (let k = 0; !arena && k < 12; k++) { const a = rng.range(0, TAU), r = rng.range(7, 12), x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r; if (wet(x, y) < -2 && !near(x, y, 1) && hedge(x, y, 4) > 0) break; }
  }
  if (arena) for (const [i, f] of [LEAF, REED, LICHEN].entries()) for (let k = 0; k < 3; k++) grow(f, 8 - k * 1.5, -13 + i * 3.2, ++grp, 0, 1.2);
  else {
    // Fruit: a ring around each of the largest trees. The whole ring ripens at once.
    let rings = 0; for (const o of obs.filter(o => o.t === O_TREE && biome[cell(o.x, o.y)] === JUNGLE).sort((p, q) => q.r - p.r)) {
      if (rings >= 11) break; if (plants.some(p => p.f === FRUIT && Math.hypot(p.x - o.x, p.y - o.y) < 11)) continue; const g = ++grp, a0 = rng.range(0, TAU), n0 = plants.length; for (let i = 0; i < 6; i++) grow(FRUIT, o.x + Math.cos(a0 + i * TAU / 6) * (o.r + 1.7), o.y + Math.sin(a0 + i * TAU / 6) * (o.r + 1.7), g, 0, 1.9, .6, .45); if (plants.length - n0 >= 3) rings++; else plants.length = n0;
    }
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; grow(FRUIT, peak.x + Math.cos(a) * 2.6, peak.y + Math.sin(a) * 2.6, grp + 1); } grp++;
    for (let k = 0, c = 0; k < 200 && c < 11; k++) { const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * 68, x = Math.cos(a) * r, y = Math.sin(a) * r; if (biome[cell(x, y)] === MOUNTAIN || near(x, y, 1.2) || wet(x, y) > -3 || plants.some(p => p.f === LEAF && Math.hypot(p.x - x, p.y - y) < 14)) continue; if (hedge(x, y, 9) > 4) c++; }
    // Reed: short lines on the shore of the river and every pool.
    for (let k = 0, c = 0; k < 6000 && c < 62; k++) { const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * (WR - 5), x = Math.cos(a) * r, y = Math.sin(a) * r, d = wet(x, y); if (d < -1.5 || d > -.5) continue; if (noise(x * .13, y * .13, ns + 9) > .42 && grow(REED, x, y, ++grp, 0, 1.5, .4, .4)) c++; }
    // Lichen: at the foot of mountain crystals.
    let c = 0; for (const o of obs) { if (o.t !== O_CRYSTAL || c >= 26) continue; const a = rng.range(0, TAU); if (grow(LICHEN, o.x + Math.cos(a) * (o.r + .8), o.y + Math.sin(a) * (o.r + .8), ++grp, 0, 2, .6, .35)) c++; }
  }
  return { seed, arena, h, biome, water, block, obs, hash, spawns, plants, pools, peak };
}

export function heightAt(m: MapData, x: number, y: number) {
  const u = clamp(x + GH, 0, GN - .001), v = clamp(y + GH, 0, GN - .001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, V = GN + 1, k = j * V + i, h = m.h;
  return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + V] * (1 - a) + h[k + V + 1] * a) * b;
}
export const inWater = (m: MapData, x: number, y: number) => m.water[cell(x, y)] === 1;

/** Pushes a circle out of solid obstacles and the world edge. Returns true if it touched something. */
export function collide(m: MapData, e: { x: number; y: number }, r: number, fly = false) {
  let hit = false;
  if (!fly) for (let j = hcell(e.y - r - 2.6); j <= hcell(e.y + r + 2.6); j++) for (let i = hcell(e.x - r - 2.6); i <= hcell(e.x + r + 2.6); i++)
    for (const o of m.hash[j * HN + i]) {
      if (!o.solid) continue;
      const dx = e.x - o.x, dy = e.y - o.y, d = Math.hypot(dx, dy), q = o.r + r;
      if (d < q) { hit = true; const k = d > 1e-4 ? q / d : 1; e.x = o.x + (d > 1e-4 ? dx * k : q); e.y = o.y + dy * k; }
    }
  const d = Math.hypot(e.x, e.y), lim = (m.arena ? 27 : WR) - r;
  if (d > lim) { e.x *= lim / d; e.y *= lim / d; hit = true; }
  return hit;
}
export function blockedAt(m: MapData, x: number, y: number, r: number) {
  if (Math.hypot(x, y) > (m.arena ? 27 : WR) - r) return true;
  for (let j = hcell(y - r - 2.6); j <= hcell(y + r + 2.6); j++) for (let i = hcell(x - r - 2.6); i <= hcell(x + r + 2.6); i++)
    for (const o of m.hash[j * HN + i]) if (o.solid && Math.hypot(o.x - x, o.y - y) < o.r + r) return true;
  return false;
}
/** Line of sight. Solids always block. Bushes hide what is inside or behind them unless you share the bush. */
export function los(m: MapData, x0: number, y0: number, x1: number, y1: number) {
  const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy), n = Math.ceil(d / .6);
  const inBush = m.block[cell(x0, y0)] === 2;
  for (let i = 1; i < n; i++) {
    const t = i / n, b = m.block[cell(x0 + dx * t, y0 + dy * t)];
    if (b === 1 && d * (1 - t) > .9 && d * t > .9) return false;
    if (b === 2 && d * t > (inBush ? 3.4 : 2.6)) return false;
  }
  return !(m.block[cell(x1, y1)] === 2 && d > (inBush ? 3.4 : 2.6));
}
export function obstaclesNear(m: MapData, x: number, y: number, d: number, f: (o: Obs) => void) {
  for (let j = hcell(y - d); j <= hcell(y + d); j++) for (let i = hcell(x - d); i <= hcell(x + d); i++) for (const o of m.hash[j * HN + i]) f(o);
}
export const angDiff = (a: number, b: number) => Math.abs(wrap(a - b));
