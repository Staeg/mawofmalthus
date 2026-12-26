import type { Act } from './actor';
import { T1 } from './creatures/tier1';
import { T2 } from './creatures/tier2';
import { T3 } from './creatures/tier3';
import { T4 } from './creatures/tier4';
import { NEUTRALS } from './neutrals';

export interface AiSpec { notice: number; style: 'flee' | 'graze' | 'pack' | 'seal' | 'wary' | 'lurk' | 'hunt' | 'enrage' | 'fixate' | 'reclaim' | 'ram' | 'still'; count: number; group?: number }
export interface Def {
  key: string; name: string; epithet: string; tier: number; ess: number;
  hp: number; speed: number; acc: number; stop?: number; turn: number; r: number; mass: number; sight: number;
  color: number; glow: number; nut: number; desc: string; passive?: string;
  acts: Act[]; neutral?: boolean; fly?: boolean; ai?: AiSpec; steal?: string; stealAct?: Act; still?: boolean;
}
export const DEFS: Def[] = [...T1, ...T2, ...T3, ...T4, ...NEUTRALS];
export const K: Record<string, number> = Object.fromEntries(DEFS.map((d, i) => [d.key, i]));
export const PLAYABLE = [...T1, ...T2, ...T3, ...T4].map((_, i) => i);
/** Playable kinds by tier. Within a tier, `ess` picks the creature. */
export const TIERS = [[], ...[1, 2, 3, 4].map(t => PLAYABLE.filter(i => DEFS[i].tier === t))];
