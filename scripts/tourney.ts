// Bot-only matches without graphics. Usage: node tourney.mjs <firstSeed> <count> [bots] [level]
import { World } from '../src/sim/world';
import { DEFS } from '../src/sim/defs';
import { neutralThink } from '../src/ai/neutral';
import { botThink } from '../src/ai/bot';
const [s0, n, bots, lvl] = [2, 3, 4, 5].map(i => Number(process.argv[i] ?? 0));
for (let s = s0; s < s0 + n; s++) {
  const w = new World(s, true); w.think = neutralThink; w.thinkBot = botThink; const N = bots || 6;
  for (let i = 0; i < N; i++) w.addPlayer('b' + i, 'b' + i, lvl || 2);
  const at: number[][] = [[], [], [], [], []], t0 = performance.now(); let nan = 0, fin = 0, pvp = 0; const by: Record<string, number> = {};
  while (!w.over && w.time < 1500) {
    w.step(); for (const e of w.events) { if (e.k === 'evolve') at[DEFS[e.n!].tier].push(w.time / 60); if (e.k === 'finale' && !fin) fin = w.time; if (e.k === 'kill') { if (e.t! >= 0) pvp++; by[e.d!] = (by[e.d!] ?? 0) + 1; } }
    w.events.length = 0; for (const e of w.ents.values()) if (!(e.x < 999 && e.hp < 1e5)) nan++;
  }
  const avg = (a: number[]) => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : '-';
  console.log(JSON.stringify({ s, min: +(w.time / 60).toFixed(1), fin: +(fin / 60).toFixed(1), t2: avg(at[2]), t3: avg(at[3]), t4: avg(at[4]), n4: at[4].length, win: w.winner >= 0 ? DEFS[w.players[w.winner].ent.kind].key : 'none', kinds: w.players.map(p => p.hist.slice(1).map(k => DEFS[k].key).join('>')), deaths: w.players.reduce((a, p) => a + p.deaths, 0), pvp, by, nan, ms: Math.round(performance.now() - t0) }));
}
