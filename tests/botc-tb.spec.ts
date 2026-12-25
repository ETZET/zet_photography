import { test, expect, type Page } from '@playwright/test';

// 暗流涌动：说书人 + 8 名玩家打完一局。角色随机发，按房间状态找人。
const NAMES = ['小红', '小明', '小刚', '小美', '阿杰', '小雨', '阿文', '大伟'];
const PICK = ['washerwoman', 'fortuneteller', 'virgin', 'slayer', 'chef', 'drunk', 'spy', 'imp'];

/** Nothing sticks out sideways, and every visible button in the dock / bar is fully on screen. */
async function fits(p: Page, what: string) {
  const bad = await p.evaluate(() => {
    const app = document.querySelector('.bt') as HTMLElement;
    const a = app.getBoundingClientRect();
    const out: string[] = [];
    if (app.scrollWidth > app.clientWidth + 1) out.push('app scrolls sideways');
    app.querySelectorAll('.dock button, .bar button, .nav button, .bar h1, .dock .hrow > *').forEach(e => {
      const r = e.getBoundingClientRect();
      if (r.width && (r.left < a.left - 1 || r.right > a.right + 1 || r.bottom > a.bottom + 1 || r.top < a.top - 1)) out.push(`off screen: ${(e as HTMLElement).innerText.slice(0, 20)}`);
    });
    app.querySelectorAll('.btn').forEach(e => { if (e.scrollWidth > e.clientWidth + 1) out.push(`button text cut: ${(e as HTMLElement).innerText}`); });
    return out;
  });
  expect(bad, what).toEqual([]);
}

for (const size of [{ width: 390, height: 844 }, { width: 400, height: 620 }]) {
  test(`暗流涌动 full game at ${size.width}×${size.height}`, async ({ context: ctx }) => {
    test.setTimeout(480_000);
    const errors: string[] = [];
    ctx.setDefaultTimeout(15_000);
    const open = async () => { const p = await ctx.newPage(); await p.setViewportSize(size); p.on('pageerror', e => errors.push(e.message)); return p; };
    const shot = async (p: Page, n: string) => { await fits(p, n); if (process.env.BOTC_SHOTS) { await p.waitForTimeout(250); await p.screenshot({ path: `${process.env.BOTC_SHOTS}/tb-${size.height}-${n}.png` }); } };
    const dm = await open();
    await dm.goto('/game/botc?local=1');
    await dm.getByTestId('name-input').fill('说书人');
    await dm.getByRole('button', { name: '当说书人' }).click();
    const code = (await dm.getByTestId('room-code').textContent())!.trim();
    await dm.getByTestId('plan').click();
    await dm.getByTestId('script-tb').click();
    await shot(dm, '01-lobby');
    for (let i = 0; i < 3; i++) await dm.getByTestId('count-more').click();
    await expect(dm.getByTestId('count')).toHaveText('8');
    for (const x of PICK) await dm.getByTestId(`role-${x}`).click();
    const pl: Page[] = [];
    for (const n of NAMES) {
      const p = await open(); pl.push(p);
      await p.goto(`/game/botc/${code}?local=1`);
      await p.getByTestId('name-input').fill(n);
      await p.getByRole('button', { name: '加入房间' }).click();
      await expect(p.getByTestId('waiting')).toBeVisible();
    }
    await shot(dm, '02-picked');
    await dm.getByTestId('start').click();
    const game = () => dm.evaluate(() => (window as any).__room.game);
    const step = dm.getByTestId('step');
    await expect(step).toHaveAttribute('data-step', 'dusk');
    const at = async (role: string) => (await game()).seats.findIndex((s: any) => s.role === role);
    const phone = async (role: string) => pl[await at(role)];
    const seat = (p: Page, i: number) => p.getByTestId(`seat-${i + 1}`);
    await expect(step).toContainText('是酒鬼，以为自己是'); await shot(dm, '03-dusk');
    // --- the drunk never sees「酒鬼」
    const drunk = await phone('drunk');
    await drunk.getByTestId('hold').dispatchEvent('pointerdown');
    await expect(drunk.locator('.cover')).toContainText('镇民'); await expect(drunk.locator('.cover')).not.toContainText('酒鬼');
    await drunk.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup')));

    /** 走完一夜，picks：谁醒来选谁。 */
    const night = async (picks: Record<string, number[]>, shots: string) => {
      for (let guard = 0; guard < 25; guard++) {
        for (const p of pl) { const ok = p.getByTestId('info-pop').getByRole('button', { name: '知道了' }); while (await ok.isVisible()) { const t = await p.getByTestId('info-pop').textContent(); if (t!.includes('魔典')) await shot(p, `${shots}-spy`); await ok.click(); await p.waitForTimeout(120); } }
        if (await dm.getByTestId('dawn').isVisible()) return;
        const id = (await step.getAttribute('data-step').catch(() => null)) || 'demoninfo';
        const hint = await step.getByText('可以跳过').isVisible().catch(() => false);
        if (hint) { await dm.getByTestId('step-skip').click(); } else if (await dm.getByTestId('step-wake').isVisible()) {
          await dm.getByTestId('step-wake').click();
          const g = await game();
          let h = g.seats.findIndex((s: any) => s.role === id && !s.dead);
          if (h < 0) h = g.seats.findIndex((s: any) => s.shown === id);
          await expect(pl[h].getByTestId('wake-pop')).toBeVisible();
          const want = (picks[id] || [0, 1, 2]).filter(x => id === 'imp' || x !== h).slice(0, id === 'fortuneteller' ? 2 : 1);
          for (const x of want) await seat(pl[h], x).click();
          await pl[h].getByTestId('wake-ok').click();
          await expect(step).toHaveAttribute('data-state', 'answer');
          await shot(dm, `${shots}-${id}`);
          await (await dm.getByTestId('step-main').isVisible() ? dm.getByTestId('step-main') : step.locator('.acts button').nth(1)).click();
        } else {
          await shot(dm, `${shots}-${id}`);
          await (await dm.getByTestId('step-main').isVisible() ? dm.getByTestId('step-main') : step.locator('.acts button').nth(1)).click();
        }
        await dm.waitForTimeout(150);
      }
      throw new Error('night never ended');
    };
    const morning = async () => {
      await dm.getByTestId('dawn-say').click(); await dm.getByTestId('dawn-go').click();
      for (const p of pl) { await expect(p.getByTestId('news')).toBeVisible(); await p.getByTestId('news-ok').click(); }
    };
    await night({}, '1');
    await morning();

    // --- the virgin: a townsfolk nominates her and is executed on the spot
    const virgin = await at('virgin'), chef = await at('chef');
    await seat(pl[chef], virgin).click(); await shot(pl[chef], '20-select');
    await pl[chef].getByTestId('nominate').click();
    await expect(dm.getByTestId('virgin')).toBeVisible(); await shot(dm, '21-virgin');
    await dm.getByTestId('virgin').click();
    await expect(pl[chef].getByTestId('news')).toContainText('你死了'); await pl[chef].getByTestId('news-ok').click();
    await dm.getByTestId('dusk').click();

    // --- night 2: the imp gives the role away to the spy
    const imp = await at('imp'), spy = await at('spy');
    await night({ imp: [imp] }, '2');
    await expect(dm.getByTestId('dawn-check')).toBeVisible(); await shot(dm, '30-dawn');
    await morning();
    const g2 = await game();
    expect(g2.seats[imp].dead).toBe(true); expect(g2.seats[spy].role).toBe('imp');

    // --- someone bluffs a shot, then the slayer (if alive) shoots the imp
    const demon = spy, slayer = await at('slayer');
    const bluffer = virgin;
    await seat(pl[bluffer], demon).click(); await pl[bluffer].getByTestId('shoot').click(); await shot(pl[bluffer], '40-confirm');
    await pl[bluffer].getByRole('button', { name: '开枪', exact: true }).last().click();
    await expect(dm.getByTestId('shot')).toBeVisible(); await shot(dm, '41-bluff'); await shot(pl[slayer], '42-watch');
    await dm.getByTestId('shot-miss').click();
    await seat(pl[slayer], demon).click(); await pl[slayer].getByTestId('shoot').click();
    await pl[slayer].getByRole('button', { name: '开枪', exact: true }).last().click();
    await expect(dm.getByTestId('shot')).toContainText('他是恶魔'); await shot(dm, '43-hit');
    await dm.getByTestId('shot-hit').click();
    await expect(pl[demon].getByTestId('news')).toContainText('你死了');
    await dm.getByTestId('end-hint').click(); await dm.getByTestId('finish').click();
    await dm.getByRole('button', { name: '公布', exact: true }).click();
    for (const p of [dm, ...pl]) await expect(p.getByTestId('result')).toContainText('善良获胜');
    await shot(dm, '50-result');
    expect(errors).toEqual([]);
  });
}
