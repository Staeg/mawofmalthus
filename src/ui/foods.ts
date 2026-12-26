import { ESS_COLOR } from '../sim/core';
import { DEFS, K, TEMPERS } from '../sim/defs';
import { FOODS, bored, favours } from '../sim/food';
/** One picture per kind of food, in the shape it has on the island. Used everywhere the game names a food. */
const P = [
  '<circle cx="7.5" cy="15.5" r="4.6"/><circle cx="16.5" cy="15.5" r="4.6"/><circle cx="12" cy="7.5" r="4.6"/>',
  '<path d="M4 20C3 9 9 3.5 21 3c.5 12-5 18-14 17.2L12.5 11 6 18z"/>',
  '<path d="M6.3 22V11h1.4v11zM11.3 22V8h1.4v14zM16.3 22V12h1.4v10z"/><rect x="5" y="4" width="4" height="8" rx="2"/><rect x="10" y="1" width="4" height="8" rx="2"/><rect x="15" y="5" width="4" height="8" rx="2"/>',
  '<path d="M1.5 20a5 5 0 0 1 10 0zM12.5 20a5 5 0 0 1 10 0zM7 13.5a5 5 0 0 1 10 0z"/>',
  '<path d="M2.5 12.5a9.5 8.5 0 0 1 19 0zM9.5 14h5l1 7.5h-7z"/>',
  '<ellipse cx="12" cy="16" rx="5.2" ry="4.3"/><circle cx="4.8" cy="11" r="2.2"/><circle cx="9.3" cy="6.3" r="2.3"/><circle cx="14.7" cy="6.3" r="2.3"/><circle cx="19.2" cy="11" r="2.2"/>',
  '<path d="M1 3c.3 5.5 2.5 7.8 6 8l1.5 7L12 22l3.5-4 1.5-7c3.5-.2 5.7-2.5 6-8-2 3-4.5 4-7.5 4h-7C5.5 7 3 6 1 3z"/>',
  '<path d="M11 2h2v20h-2z"/><path d="M4 5q8 5 16 0M4 10.5q8 5 16 0M6 16q6 4 12 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
];
export const foodColor = (f: number) => ESS_COLOR[FOODS[f].ess];
export const foodIcon = (f: number) => `<svg class="fi" viewBox="0 0 24 24" role="img" aria-label="${FOODS[f].name}" style="color:${foodColor(f)}">${P[f]}</svg>`;
const pips = (m: number) => `<i class="pp" aria-label="times ${m}">${'<s></s>'.repeat(m)}</i>`;
const chip = (f: number, m: number) => `<span class="fd" title="${FOODS[f].name}: feeds you ${m} times as much">${foodIcon(f)}<b>${FOODS[f].name}</b>${pips(m)}</span>`;
/** The favourite foods of a creature, as pictures with the same pips that hang over the food itself. */
export function dietChips(e: { kind: number; ate?: number }) {
  if (e.kind !== K.envy) return favours(e).map(q => chip(q.f, q.m)).join('');
  const l = bored(e.ate ?? 0).filter(f => f >= 0); return chip(DEFS[e.kind].diet![0], 3) + `<span class="fd"><b>Anything new</b>${pips(2)}</span>` + (l.length ? `<span class="fd no" title="Tired of these">${l.map(foodIcon).join('')}</span>` : '');
}
/** Diet and temperament lines for a creature's description. */
export function habits(k: number) {
  const D = DEFS[k], t = D.temper && TEMPERS[D.temper]; if (!D.diet) return ''; const f = FOODS[D.diet[0]];
  return `<div class="act"><b>Likes</b><div><div class="diet">${dietChips({ kind: k })}</div><em>${f.name} ${D.diet[0] < 5 ? 'grows' : 'means'} ${f.where}.${k === K.envy ? ' It tires of the last two foods it filled up on.' : ''}</em></div></div>` + (t ? `<div class="act"><b>${t.icon}</b><div><i>${t.name}.</i> <em>${t.desc}</em></div></div>` : '');
}
