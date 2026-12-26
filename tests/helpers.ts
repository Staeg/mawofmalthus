import { World } from '../src/sim/world';
import { K } from '../src/sim/defs';
import { idle, Input } from '../src/sim/core';
/** An empty arena with chosen creatures standing at chosen spots. */
export function arena(...who: [string, number, number][]) {
  const w = new World(5, true, 'practice'); w.items.clear(); w.map.obs.length = 0; w.map.hash.forEach(h => h.length = 0); w.map.block.fill(0); w.map.water.fill(0);
  who.forEach(([k, x, y], i) => { const p = w.addPlayer(k, 'u' + i, 0, K[k]); p.ent.x = x; p.ent.y = y; p.ent.hx.fill(x); p.ent.hy.fill(y); p.ent.inv = 0; p.ent.nut = 100; });
  return w;
}
export function run(w: World, sec: number, inp: (pid: number, t: number) => Partial<Input>) {
  const ev = []; for (let i = 0, n = Math.round(sec * 30); i < n; i++) { for (const p of w.players) { const q = { ...idle(), x: p.ent.x + 5, y: p.ent.y, ...inp(p.pid, i / 30) }; q.seq = w.tick + 1; q.view = w.tick; p.q.push(q); } w.step(); ev.push(...w.events.splice(0)); } return ev;
}
