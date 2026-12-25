/**
 * 血染钟楼 end-to-end: a storyteller and seven players, each on their own phone.
 * Join → seats → deal → first night → dawn → nominate and vote from the phones →
 * execution → second night with a private death → result.
 *
 *   npx playwright test tests/botc.spec.ts
 */
import { test, expect, type Page } from '@playwright/test';

const NAMES = ['小红', '小明', '小刚', '小美', '阿杰', '小雨', '阿文'];
const PICK = ['grandmother', 'chambermaid', 'innkeeper', 'courtier', 'lunatic', 'godfather', 'po'];
test.use({ actionTimeout: 15_000 });
const SHOTS = process.env.BOTC_SHOTS;

const readRoom = (p: Page) => p.evaluate(() => (window as any).__room);
async function settle(pages: Page[]) {
  await expect.poll(async () => {
    const all = await Promise.all(pages.map(p => p.evaluate(() => {
      const w = window as any;
      return w.__roomPending ? `pending:${Math.random()}` : JSON.stringify(w.__room);
    })));
    return all.every(x => x === all[0]);
  }, { timeout: 20_000 }).toBe(true);
}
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

for (const vp of [{ width: 390, height: 844 }, { width: 375, height: 620 }]) {
  test(`血染钟楼 full game ${vp.width}x${vp.height}`, async ({ browser }) => {
    test.setTimeout(480_000);
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const pages: Page[] = [];
    const errors: string[] = [];
    for (let i = 0; i <= NAMES.length; i++) {
      const p = await ctx.newPage();
      p.on('pageerror', e => errors.push(e.message));
      pages.push(p);
    }
    const [dm, ...pl] = pages;
    const shot = async (p: Page, name: string) => { await p.locator('.bt').waitFor(); await fits(p, name); if (SHOTS) { await p.waitForTimeout(350); await p.screenshot({ path: `${SHOTS}/${vp.height}-${name}.png` }); } };

    await dm.goto('/game/botc?local=1');
    await shot(dm, '01-enter');
    await dm.getByTestId('name-input').fill('说书人');
    await dm.getByRole('button', { name: '当说书人' }).click();
    const code = (await dm.getByTestId('room-code').textContent())!.trim();
    await shot(dm, '02-empty');
    // the storyteller fixes the head count and the line-up before anyone is here
    await dm.getByTestId('plan').click();
    await expect(dm.getByTestId('count')).toHaveText('5');
    await dm.getByTestId('count-more').click(); await expect(dm.getByTestId('count')).toHaveText('6');
    await dm.getByTestId('count-more').click(); await expect(dm.getByTestId('count')).toHaveText('7');
    for (const x of PICK) await dm.getByTestId(`role-${x}`).click();
    await expect(dm.getByTestId('start')).toHaveText('阵容好了，等 7 人进来');
    await expect(dm.getByTestId('start')).toBeDisabled();
    await shot(dm, '02b-plan');
    for (let i = 0; i < pl.length; i++) {
      await pl[i].goto(`/game/botc/${code}?local=1`);
      if (!i) await shot(pl[0], '03-join');
      await pl[i].getByTestId('name-input').fill(NAMES[i]);
      await pl[i].getByRole('button', { name: '加入房间' }).click();
      await expect(pl[i].getByTestId('waiting')).toBeVisible();
    }
    await settle(pages);
    await shot(pl[0], '04-waiting');

    // seats: swap 1 and 2, then back
    await dm.getByTestId('lobby-seat-1').click(); await dm.getByTestId('lobby-seat-2').click();
    await expect(pl[0].getByText('2 号')).toBeVisible();
    await dm.getByTestId('lobby-seat-1').click(); await dm.getByTestId('lobby-seat-2').click();
    await settle(pages);

    // more people than planned: say so, and follow the room in one tap
    await dm.getByTestId('count-less').click();
    await expect(dm.getByTestId('start')).toBeDisabled(); await shot(dm, '04b-too-many');
    await dm.getByTestId('count-fit').click(); await expect(dm.getByTestId('count')).toHaveText('7');
    await expect(dm.getByTestId('start')).toHaveText('发身份，开局');
    await shot(dm, '05-lobby');
    await dm.getByTestId('start').click();
    await settle(pages);

    const seats = (await readRoom(dm)).game.seats as { id: string; role: string; shown?: string }[];
    const at = (role: string) => seats.findIndex(s => s.role === role);
    const phone = (role: string) => pl[at(role)];
    const seatBtn = (p: Page, role: string) => p.getByTestId(`seat-${at(role) + 1}`);
    const step = dm.getByTestId('step');
    const main = () => dm.getByTestId('step-main').click();

    // every phone is asleep and identical apart from what is held down
    for (const p of pl) await expect(p.getByTestId('asleep')).toBeVisible();
    const lun = phone('lunatic');
    const hold = lun.getByTestId('hold');
    await hold.dispatchEvent('pointerdown');
    await expect(lun.locator('.cover')).toContainText('珀'); // never sees 疯子
    await expect(lun.locator('.cover')).not.toContainText('疯子');
    await shot(lun, '06-role');
    await lun.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup')));
    await expect(lun.locator('.cover')).toHaveCount(0);

    // --- night 1
    await expect(step).toHaveAttribute('data-step', 'dusk'); await main();
    await expect(step).toHaveAttribute('data-step', 'minioninfo'); await shot(dm, '07-minion'); await main();
    await expect(phone('godfather').getByTestId('info-pop')).toBeVisible();
    await shot(phone('godfather'), '08-info');
    await phone('godfather').getByText('知道了').click();
    await expect(step).toHaveAttribute('data-step', 'lunatic'); await main();
    await expect(phone('lunatic').getByTestId('info-pop')).toContainText('你的爪牙');
    await phone('lunatic').getByText('知道了').click();
    await expect(dm.getByText('告诉 ')).toBeVisible();
    await shot(dm, '09-demoninfo'); await main();
    await expect(phone('po').getByTestId('info-pop')).toContainText('疯子是');
    await shot(phone('po'), '10-demon-phone');
    await phone('po').getByText('知道了').click();
    // courtier passes
    await expect(step).toHaveAttribute('data-step', 'courtier');
    await shot(dm, '11-wake');
    await dm.getByTestId('step-wake').click();
    await expect(step).toHaveAttribute('data-state', 'wait');
    await shot(phone('courtier'), '12-pick-role');
    await phone('courtier').getByTestId('wake-skip').click();
    await expect(step).toHaveAttribute('data-state', 'answer'); await main();
    await expect(step).toHaveAttribute('data-step', 'godfather'); await main();
    await phone('godfather').getByText('知道了').click();
    // grandmother is shown the chambermaid
    await expect(step).toHaveAttribute('data-step', 'grandmother'); await main();
    await dm.getByTestId(`show-seat-${at('chambermaid') + 1}`).click();
    await shot(dm, '13-show'); await dm.getByTestId('show-send').click();
    await expect(phone('grandmother').getByTestId('info-pop')).toContainText('侍女');
    await phone('grandmother').getByText('知道了').click();
    // chambermaid picks two
    await expect(step).toHaveAttribute('data-step', 'chambermaid');
    await dm.getByTestId('step-wake').click();
    const cm = phone('chambermaid');
    await expect(cm.getByTestId('wake-ok')).toBeDisabled();
    await seatBtn(cm, 'grandmother').click(); await seatBtn(cm, 'godfather').click();
    await shot(cm, '14-pick-seats');
    await cm.getByTestId('wake-ok').click();
    await expect(step).toHaveAttribute('data-state', 'answer');
    await shot(dm, '15-answer');
    await dm.getByRole('button', { name: '告诉她 2' }).click();
    await expect(cm.getByTestId('info-pop')).toContainText('2 人'); await cm.getByText('知道了').click();
    await expect(dm.getByTestId('dawn')).toContainText('没有人死');
    await dm.getByTestId('dawn-say').click();
    for (const p of pl) await expect(p.getByTestId('hush')).toContainText('天快亮了');
    await dm.getByTestId('dawn-go').click();
    await settle(pages);
    for (const p of pl) { await expect(p.getByTestId('news')).toContainText('没有人死'); await p.getByTestId('news-ok').click(); }

    // --- day 1: a player nominates, the vote starts on every phone at once
    await shot(phone('courtier'), '16-day');
    const nominator = phone('courtier');
    await seatBtn(nominator, 'innkeeper').click();
    await shot(nominator, '17-nominate');
    await nominator.getByTestId('nominate').click();
    for (const p of pl) await expect(p.getByTestId('hand')).toBeVisible();
    for (const r of ['courtier', 'grandmother', 'po']) await phone(r).getByTestId('hand').click();
    await settle(pages);
    await expect(dm.getByTestId('vote-count')).toHaveText('3');
    await phone('po').getByTestId('hand').click(); // hand down again
    await settle(pages);
    await expect(dm.getByTestId('vote-count')).toHaveText('2');
    await shot(dm, '18-vote'); await shot(phone('grandmother'), '19-vote-phone');
    await dm.getByTestId('vote-close').click();
    await expect(dm.getByTestId('vote-reopen')).toBeVisible(); await shot(dm, '19b-reopen');
    await dm.getByTestId('vote-reopen').click();
    await expect(dm.getByTestId('vote-count')).toHaveText('2');
    await dm.getByTestId('vote-close').click();
    await expect(dm.getByTestId('execute')).toHaveCount(0);
    // the same person cannot nominate twice
    await seatBtn(nominator, 'po').click();
    await expect(nominator.getByTestId('nominate')).toBeDisabled();
    await dm.getByTestId('dusk').click(); await shot(dm, '19c-dusk');
    await dm.getByRole('button', { name: '留在白天' }).click(); await expect(dm.getByTestId('day')).toBeVisible();
    await dm.getByTestId('dusk').click(); await dm.getByRole('button', { name: '入夜', exact: true }).click();
    await settle(pages);

    // --- night 2: everyone skips except the lunatic and the demon
    for (let guard = 0; guard < 20; guard++) {
      if (await dm.getByTestId('dawn').isVisible()) break;
      const id = await step.getAttribute('data-step');
      if (id === 'lunatic' || id === 'po') {
        await dm.getByTestId('step-wake').click();
        await seatBtn(phone(id), 'chambermaid').click();
        await phone(id).getByTestId('wake-ok').click();
        await expect(step).toHaveAttribute('data-state', 'answer');
        if (id === 'po') await shot(dm, '20-kill');
        await main();
        if (id === 'lunatic') { await expect(phone('po').getByTestId('info-pop')).toContainText('今晚选了'); await phone('po').getByText('知道了').click(); }
      } else await dm.getByTestId('step-skip').click();
      await expect(step.and(dm.locator(`[data-step="${id}"]`))).toHaveCount(0);
      await settle(pages);
    }
    // marked for the storyteller, but no phone knows yet
    let g = (await readRoom(dm)).game;
    expect(g.seats[at('chambermaid')].dead).toBe(false);
    await expect(dm.getByTestId('dawn')).toContainText('会死');
    const cn = at('chambermaid') + 1;
    await shot(dm, '21-dawn');
    // a draft survives a look at another tab, and no phone shows the result while the storyteller is still checking
    await dm.getByTestId(`dawn-no-${cn}`).click(); await settle(pages);
    await dm.getByTestId('tab-chat').click(); await dm.getByTestId('tab-grim').click();
    await expect(dm.getByTestId('dawn')).toContainText('没有人死');
    await dm.getByTestId(`dawn-yes-${cn}`).click();
    for (const p of pl) await expect(p.getByTestId('asleep')).toBeVisible();
    await dm.getByTestId('dawn-say').click();
    await expect(dm.getByTestId('dawn-words')).toContainText(`${cn} 号`);
    await shot(dm, '21b-say');
    for (const p of pl) { await expect(p.getByTestId('hush')).toBeVisible(); await expect(p.locator('.bt')).not.toContainText('死了'); }
    await shot(pl[0], '21c-hush');
    await dm.getByTestId('dawn-go').click();
    await settle(pages);
    await expect(phone('chambermaid').getByTestId('news')).toContainText('你死了');
    await shot(phone('chambermaid'), '21d-you-died'); await shot(phone('innkeeper'), '21e-news');
    // announced the wrong thing: take it back, correct it, announce again
    await dm.getByTestId('dawn-undo').click();
    for (const p of pl) await expect(p.getByTestId('hush')).toContainText('更正中');
    expect((await readRoom(dm)).game.seats[at('chambermaid')].dead).toBe(false);
    await dm.getByTestId(`dawn-other-${at('courtier') + 1}`).click();
    await expect(dm.getByTestId('dawn')).toContainText(`${at('courtier') + 1} 号`);
    await dm.getByTestId(`dawn-other-${at('courtier') + 1}`).click();
    await settle(pages);
    await dm.getByTestId('dawn-say').click(); await dm.getByTestId('dawn-go').click();
    await settle(pages);
    for (const p of pl) { await expect(p.getByTestId('news')).toBeVisible(); await p.getByTestId('news-ok').click(); }
    await expect(phone('innkeeper').getByText('昨晚死亡')).toBeVisible();
    // public log: death without a role, no night choices
    await phone('innkeeper').getByTestId('tab-log').click();
    const log = phone('innkeeper').getByTestId('log');
    await expect(log).toContainText('昨晚死亡');
    for (const w of ['侍女', '选了', '疯子', '珀']) await expect(log).not.toContainText(w);
    await shot(phone('innkeeper'), '22-log');
    await dm.getByTestId('tab-log').click(); await shot(dm, '23-dm-log'); await dm.getByTestId('tab-grim').click();

    // --- a player closes the page: the game goes on, and the same link brings them back
    const inn = phone('innkeeper');
    await inn.getByTestId('tab-seats').click(); await inn.getByTestId('more').click();
    await inn.getByRole('button', { name: '离开', exact: true }).click();
    await expect(inn.getByTestId('entry')).toBeVisible();
    expect((await readRoom(dm)).phase).toBe('game');
    await inn.goto(`/game/botc/${code}?local=1`);
    await expect(inn.getByTestId('player')).toBeVisible();
    // --- a player comes back on a new phone (a new identity) and gets the old seat, role and chats
    const ci = at('courtier'), old = pl[ci], fresh = await ctx.newPage();
    fresh.on('pageerror', e => errors.push(e.message));
    await fresh.goto(`/game/botc/${code}?local=1`);
    await fresh.getByTestId('name-input').fill('新手机');
    await fresh.getByRole('button', { name: '加入房间' }).click();
    await expect(fresh.getByTestId('late')).toBeVisible(); await shot(fresh, '22b-late');
    await dm.getByTestId('claim').click(); await shot(dm, '22c-claim');
    await dm.getByTestId(`claim-${ci + 1}`).click(); await dm.getByRole('button', { name: '是他，接回' }).click();
    await expect(fresh.getByTestId('news')).toBeVisible(); await fresh.getByTestId('news-ok').click();
    await expect(fresh.getByTestId('player')).toBeVisible();
    await fresh.getByTestId('hold').dispatchEvent('pointerdown');
    await expect(fresh.locator('.cover')).toContainText('侍臣');
    await fresh.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup')));
    await old.close(); pl[ci] = fresh; pages[ci + 1] = fresh;
    await expect(dm.getByTestId('claim')).toHaveCount(0);

    // --- chats
    await phone('grandmother').getByTestId('tab-chat').click();
    await phone('grandmother').getByTestId('chan-dm').click();
    await phone('grandmother').getByRole('button', { name: '想私聊' }).click();
    await expect(dm.getByTestId('tab-chat')).toContainText('1');
    await dm.getByTestId('tab-chat').click(); await shot(dm, '24-chats');
    await dm.getByTestId(`chan-${at('grandmother') + 1}`).click(); await shot(dm, '25-thread');
    await dm.getByRole('button', { name: '返回' }).click(); await dm.getByTestId('tab-grim').click();
    await expect(dm.getByTestId('tab-chat')).not.toContainText('1');
    await phone('po').getByTestId('tab-chat').click();
    await expect(phone('po').getByTestId('chan-evil')).toContainText('密聊');
    await expect(phone('po').getByText('恶魔阵营')).toHaveCount(0);
    await shot(phone('po'), '26-player-chats');
    await phone('lunatic').getByTestId('tab-chat').click();
    // the lunatic has a 密聊 too, indistinguishable from the demon's, but only the storyteller is in it
    await expect(phone('lunatic').getByTestId('chan-evil')).toContainText('密聊');
    await phone('lunatic').getByTestId('chan-evil').click(); await shot(phone('lunatic'), '26b-fake');
    await expect(phone('lunatic').getByTestId('player')).not.toContainText('疯子');
    await phone('lunatic').getByRole('button', { name: '今晚杀谁？' }).click();
    await expect(phone('po').getByTestId('chan-evil')).not.toContainText('今晚杀谁');
    await dm.getByTestId('tab-chat').click(); await dm.getByTestId('chan-fake').click();
    await dm.locator('.mark').nth(1).click(); await dm.getByRole('button', { name: '好', exact: true }).click();
    await shot(dm, '26c-fake-dm');
    await expect(phone('lunatic').locator('.msgs')).toContainText('好');
    await dm.getByRole('button', { name: '返回' }).click(); await dm.getByTestId('tab-grim').click();
    await phone('lunatic').getByRole('button', { name: '返回' }).click();
    await phone('innkeeper').getByTestId('tab-roles').click(); await shot(phone('innkeeper'), '27-roles');
    await phone('innkeeper').getByRole('button', { name: '行动顺序' }).click(); await shot(phone('innkeeper'), '28-order');

    // --- storyteller pages
    await seatBtn(dm, 'lunatic').click(); await shot(dm, '29-seat');
    await dm.getByRole('button', { name: '全部…' }).click(); await shot(dm, '30-marks');
    await dm.getByRole('button', { name: '返回' }).click();
    await dm.getByRole('button', { name: '换手机上显示' }).click(); await shot(dm, '31-change-role');
    await dm.getByRole('button', { name: '返回' }).click(); await dm.getByRole('button', { name: '关闭' }).click();

    // --- day 2: the dead player spends the last vote, the demon is executed
    await phone('grandmother').getByRole('button', { name: '返回' }).click();
    for (const p of pl) await p.getByTestId('tab-seats').click();
    await seatBtn(phone('grandmother'), 'po').click();
    await phone('grandmother').getByTestId('nominate').click();
    for (const r of ['grandmother', 'innkeeper', 'chambermaid']) await phone(r).getByTestId('hand').click();
    await settle(pages);
    await dm.getByTestId('vote-close').click();
    await settle(pages);
    g = (await readRoom(dm)).game;
    expect(g.seats[at('chambermaid')].ghost).toBe(false);
    await shot(dm, '32-block');
    await dm.getByTestId('execute').click(); await shot(dm, '33-exec');
    await dm.getByTestId('exec-die').click();
    await dm.getByTestId('end-hint').click(); await shot(dm, '34-end');
    await dm.getByTestId('finish').click(); await shot(dm, '34b-finish');
    await dm.getByRole('button', { name: '公布', exact: true }).click();
    for (const p of pages) await expect(p.getByTestId('result')).toContainText('善良获胜');
    await shot(pl[0], '35-result');
    await dm.getByTestId('again').click();
    for (const p of pl) await expect(p.getByTestId('waiting')).toBeVisible();
    expect(errors).toEqual([]);
    await ctx.close();
  });
}
