import { afterEach, expect, test, vi } from 'vitest';
import * as T from 'three';
import { Client, Link } from '../src/client/client';
import { Host } from '../src/host/host';
import { buildRig } from '../src/render/models';
import { DT, idle, Input } from '../src/sim/core';
import { DEFS, K } from '../src/sim/defs';
import { genMap } from '../src/sim/map';

afterEach(() => { vi.restoreAllMocks(); });

/** Largest change of speed between two frames, over every solid part of a creature, in metres per frame. */
function worstJump(kind: number, speed: number, fps: number) {
  const map = genMap(5, true); map.h.fill(0); const r = buildRig(kind, map), dt = 1 / fps, m: T.Object3D[] = []; r.body.traverse(o => { if ((o as T.Mesh).isMesh) m.push(o); });
  const P = m.map(() => [new T.Vector3(), new T.Vector3(), new T.Vector3()]); let worst = 0;
  for (let i = 0; i < 16 * fps; i++) {
    const t = i * dt; r.update({ id: 1, kind, x: -60 + speed * t, y: 30, vx: speed, vy: 0, face: 0, hp: 1, act: 0, actT: 0, actA: 0, fl: 0, team: 0, ex: 0, me: false, nut: 0, mark: 0 }, dt, t);
    m.forEach((o, j) => { const [a, b, c] = P[j]; a.copy(b); b.copy(c); o.updateMatrixWorld(true); c.set(.3, .1, .1).applyMatrix4(o.matrixWorld); if (i > fps) { const q = Math.hypot(c.x - 2 * b.x + a.x, c.y - 2 * b.y + a.y, c.z - 2 * b.z + a.z); worst = Number.isNaN(q) ? Infinity : Math.max(worst, q); } });
  }
  r.dispose(); return worst;
}
test.each(DEFS.map((d, k) => [d.key, k] as const))('%s has no sudden jumps in its idle or running pose', (_, k) => {
  expect(worstJump(k, 0, 60)).toBeLessThan(.035); expect(worstJump(k, DEFS[k].speed, 60)).toBeLessThan(.06);
});

/** Plays a tutorial world through the real client with an uneven timer, and returns what was drawn each frame. */
function drawn(fps: number, sec: number, input: (t: number) => Partial<Input>, setup: (h: Host) => void = () => { }) {
  let now = 1000; vi.spyOn(performance, 'now').mockImplementation(() => now); const link: Link = { remote: false, send: b => h.input(0, b), close() { } };
  const h: Host = new Host({ seed: 5, mode: 'practice', seats: [{ name: 'A', uid: 'a', bot: 0, kind: K.traveler }] }, { snap: (_, b) => q.push(b), events() { }, meta() { } }), q: ArrayBuffer[] = [], c = new Client(link, 0, genMap(5, true), 5, 'practice');
  h.w.map.obs.length = c.map.obs.length = 0; for (const m of [h.w.map, c.map]) { m.hash.forEach(x => x.length = 0); m.h.fill(0); m.water.fill(0); m.block.fill(0); } setup(h);
  const out: { x: number; y: number; face: number }[] = [], others: number[] = []; let next = 1000, s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < sec * fps; i++) { const t = i / fps, real = 1000 + t * 1000; while (next <= real) { now = next + rnd() * 4; h.step(); for (const b of q.splice(0)) link.onSnap!(b); next += DT * 1000; } now = real + rnd() * 3; c.update(1 / fps, () => ({ ...idle(), x: 0, y: 0, ...input(t) }), false); const v = c.mine(); if (v) out.push({ x: v.x, y: v.y, face: v.face }); for (const o of c.views.values()) if (o.kind === K.dummy) others.push(o.x); }
  return { out, others };
}
const jolt = (a: number[]) => { let w = 0; for (let i = 2; i < a.length; i++) w = Math.max(w, Math.abs(a[i] - 2 * a[i - 1] + a[i - 2])); return w; };
test.each([60, 144])('your own creature glides at %i frames a second: running, stopping, and turning', fps => {
  const run = drawn(fps, 3, t => ({ mx: t > .5 && t < 2 ? 1 : 0, x: 80, y: 0 })).out.map(p => p.x); expect(run[run.length - 1] - run[0]).toBeGreaterThan(6); expect(jolt(run)).toBeLessThan(7.1 / fps * .6);
  const steady = run.slice(Math.round(fps), Math.round(fps * 1.9)); expect(jolt(steady)).toBeLessThan(.004);
  const turn = drawn(fps, 3, t => ({ x: Math.cos(t * 2) * 60, y: Math.sin(t * 2) * 60 })).out.slice(fps).map(p => p.face); expect(jolt(turn.map((v, i) => { while (i && v - turn[i - 1] < -3) v += Math.PI * 2; return turn[i] = v; }))).toBeLessThan(.02);
});
test('pushing against something solid does not shake', () => {
  const p = drawn(144, 3, () => ({ mx: 1, x: 80, y: 0 }), h => { const m = h.w.players[0].ent, d = h.w.spawnActor(K.ram, m.x + 4, m.y + .05); d.ai = { hx: d.x, hy: d.y }; }).out; expect(jolt(p.slice(144).map(q => q.x))).toBeLessThan(.03);
});
test('others are drawn at an even pace although snapshots arrive unevenly', () => {
  const r = drawn(144, 4, () => ({}), h => { const m = h.w.players[0].ent, d = h.w.spawnActor(K.dummy, m.x - 9, m.y + 4), o = h.step.bind(h); h.step = () => { d.x += 6 * DT; o(); }; }), xs = r.others.slice(200, 430); expect(xs.length).toBeGreaterThan(200); expect(jolt(xs)).toBeLessThan(.02);
});
