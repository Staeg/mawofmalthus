import { devices, expect, test } from '@playwright/test';
import { G, btn, inGame, watch } from './util';
test.use({ ...devices['Pixel 7 landscape'] });
test('phone: stick moves, buttons attack, both at once', async ({ page }) => {
  const e = watch(page); await page.goto('/?seed=5'); await btn(page, 'Practice arena'); await inGame(page); await page.waitForTimeout(400); const c = await page.context().newCDPSession(page), T = (type: string, pts: [number, number, number][]) => c.send('Input.dispatchTouchEvent', { type: type as any, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
  const a = await G(page, g => [g.client.me.x, g.client.me.y]); await T('touchStart', [[1, 150, 250]]); await T('touchMove', [[1, 205, 250]]); await page.waitForTimeout(600); const b = (await page.locator('.tb .a1').boundingBox())!; await page.evaluate(() => { const g = (window as any).game, o = g.sc.onEvent; (window as any).st = 0; g.sc.onEvent = (x: any) => { o(x); if (x.k === 'start' && x.s === g.client.me?.id) (window as any).st++; }; });
  await T('touchStart', [[1, 205, 250], [2, b.x + 40, b.y + 40]]); await page.waitForTimeout(500); expect(await page.evaluate(() => (window as any).st)).toBeGreaterThan(0); const m = await G(page, g => [g.client.me.x, g.client.me.y, g.client.me.vx]); expect(m[0] - a[0]).toBeGreaterThan(2); expect(m[2]).toBeGreaterThan(1); await T('touchEnd', []); await page.waitForTimeout(500); expect(Math.abs((await G(page, g => g.client.me.vx)) as number)).toBeLessThan(1); expect(e).toEqual([]);
});
test('phone: every button fits on screen, both ways up', async ({ page }) => {
  await page.goto('/?seed=5'); await btn(page, 'Play solo'); await btn(page, 'Start'); await inGame(page); for (const s of [{ width: 863, height: 360 }, { width: 390, height: 760 }]) { await page.setViewportSize(s); await page.waitForTimeout(300); for (const q of ['.a1', '.a2', '.a3', '.mbtn', '.map', '.bot']) { const b = (await page.locator(q).first().boundingBox())!; expect(b.x, q).toBeGreaterThanOrEqual(0); expect(b.y, q).toBeGreaterThanOrEqual(0); expect(b.x + b.width, q).toBeLessThanOrEqual(s.width + 1); expect(b.y + b.height, q).toBeLessThanOrEqual(s.height + 1); } }
});
