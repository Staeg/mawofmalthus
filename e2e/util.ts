import { Page, expect } from '@playwright/test';
export const btn = (p: Page, t: string) => p.getByRole('button', { name: t, exact: true }).click();
export const G = <T,>(p: Page, f: (g: any, a: any) => T, a?: any): Promise<T> => p.evaluate(([s, a]) => new Function('g', 'a', 'return (' + s + ')(g,a)')((window as any).game, a), [f.toString(), a] as const) as Promise<T>;
export function watch(p: Page) { const e: string[] = []; p.on('pageerror', x => e.push(String(x.stack))); p.on('console', m => { if (m.type() === 'error') e.push(m.text()); }); return e; }
export const inGame = (p: Page) => p.waitForFunction(() => !!(window as any).game?.client?.me);
export const cmd = (p: Page, c: string, n: number) => G(p, (g, a) => g.client.link.cmd(a[0], a[1]), [c, n]);
export async function room(pages: Page[], q = '') {
  await pages[0].goto('/?net=tab' + q); await btn(pages[0], 'Host for friends'); const code = (await pages[0].locator('.code').textContent())!.trim();
  for (const p of pages.slice(1)) { await p.goto('/?net=tab' + q + '#' + code); await expect(p.locator('.code')).toHaveText(code, { timeout: 15000 }); } // six pages drawing at once load slowly
  await expect(pages[0].locator('.seat:not(.npc)')).toHaveCount(pages.length); return code;
}
