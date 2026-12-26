import { Page, expect, test } from '@playwright/test';
import { G, btn, inGame, room, watch } from './util';
const open = async (ctx: any, n: number) => { const o: Page[] = []; for (let i = 0; i < n; i++) o.push(await ctx.newPage()); return o; };
test('three players with delay and loss share one match', async ({ context }) => {
  const P = await open(context, 3), e = P.map(watch); await room(P, '&lag=120&loss=0.05'); await btn(P[0], 'Start match'); await Promise.all(P.map(inGame));
  await P[1].keyboard.down('KeyW'); await P[1].waitForTimeout(900); await P[1].keyboard.up('KeyW'); await P[1].waitForTimeout(700); const names = await Promise.all(P.map(p => G(p, g => g.client.meta.pl.map((x: any) => x.n).join()))); expect(new Set(names).size).toBe(1); const pid = await Promise.all(P.map(p => G(p, g => g.client.pid))); expect(pid).toEqual([0, 1, 2]); expect(await G(P[1], g => g.client.corrections)).toBeLessThan(4);
  const off = await G(P[1], g => Math.hypot(g.client.ex, g.client.ey)); expect(off).toBeLessThan(.3); expect(e.flat()).toEqual([]);
});
test('six players', async ({ context }) => { test.setTimeout(70000); const P = await open(context, 6), e = P.map(watch); await room(P); await expect(P[0].locator('.seat')).toHaveCount(6); await btn(P[0], 'Start match'); await Promise.all(P.map(inGame)); await P[5].waitForTimeout(1500); for (const p of P) expect(await G(p, g => g.client.stale)).toBe(false); expect(e.flat()).toEqual([]); });
test('reloading puts you back in your own body', async ({ context }) => {
  const P = await open(context, 2); const code = await room(P); await btn(P[0], 'Start match'); await Promise.all(P.map(inGame)); await P[1].waitForTimeout(400); const n = await G(P[1], g => g.client.meta.pl[1].n); await P[1].reload(); await inGame(P[1]); expect(await G(P[1], g => g.client.pid)).toBe(1); await expect.poll(() => G(P[1], g => g.client.meta?.pl[1].n ?? '')).toBe(n); void code;
  const late = (await open(context, 1))[0]; await late.goto('/?net=tab#' + code); await expect(late.getByText('already started')).toBeVisible();
});
test('guests are told when the host leaves', async ({ context }) => { const P = await open(context, 2); await room(P); await btn(P[0], 'Start match'); await Promise.all(P.map(inGame)); await P[0].keyboard.press('Escape'); await btn(P[0], 'Leave'); await expect(P[1].getByText('The host closed the room.')).toBeVisible(); await btn(P[1], 'Back to menu'); await expect(P[1].locator('h1')).toBeVisible(); });
