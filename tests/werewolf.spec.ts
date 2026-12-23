/**
 * 双身份狼人 end-to-end + screenshot tour, on phone-sized screens.
 *
 * Six players play a full game through the UI (create/join → arrange cards →
 * nights with guard / wolves / seer / witch → dawn → vote → … → end).
 * Screenshots of every key screen land in test-results/werewolf/.
 *
 *   npx playwright test tests/werewolf.spec.ts                # offline (local transport)
 *   WW_REMOTE=1 npx playwright test tests/werewolf.spec.ts    # real AppSync backend
 */
import { test, expect, type Page } from '@playwright/test';
import * as fs from 'fs';

const OUT = 'test-results/werewolf';
const NAMES = ['村长', '阿花', '铁柱', '小美', '老王', '二狗'];
const REMOTE = !!process.env.WW_REMOTE;
const Q = REMOTE ? '' : '&local=1';

type G = {
  step: string; seats: string[]; night: number; day: number;
  hands: Record<string, { cards: string[]; locked: boolean }>; dead: Record<string, number>;
  acts: { guard: string | null; wolves: Record<string, string>; seer: string | null; kill: string | null };
  potions: { save: boolean; poison: boolean }; guardLast: string | null; votes: Record<string, string | null>;
  rules: Record<string, string>; muted?: string[];
  hunter: { id: string } | null; winner: string | null; seerLog: { from: string; night: number }[];
};

let shot = 0;
const taken = new Set<string>();
async function snap(page: Page, label: string, once = true) {
  if (once && taken.has(label)) return;
  taken.add(label);
  shot += 1;
  await page.waitForTimeout(700); // let stepped animations finish
  await page.screenshot({ path: `${OUT}/${String(shot).padStart(2, '0')}-${label}.png`, fullPage: true });
}
const readGame = (page: Page): Promise<G> => page.evaluate(() => (window as any).__room.game);
const myId = (page: Page) => page.evaluate(() => (sessionStorage.getItem('avalon:pid') || localStorage.getItem('avalon:pid'))!);

async function settle(pages: Page[]) {
  await expect.poll(async () => {
    const all = await Promise.all(pages.map(p => p.evaluate(() => {
      const w = window as any;
      return w.__roomPending ? `pending:${Math.random()}` : JSON.stringify(w.__room?.game);
    })));
    return all.every(x => x === all[0]);
  }, { timeout: 20_000 }).toBe(true);
}

/** Right after a night resolves, capture the host's dawn announcement. */
async function snapDawn(host: Page) {
  const dawn = host.getByTestId('dawn-reveal');
  if (await dawn.waitFor({ timeout: 2500 }).then(() => true, () => false)) {
    await host.getByTestId('close-vote').click({ timeout: 300 }).catch(() => {});
    await snap(host, 'dawn');
  }
}

async function dismiss(page: Page) {
  for (const id of ['close-sheriff', 'close-dawn', 'close-badge', 'close-shot', 'close-vote', 'close-seer']) {
    const b = page.getByTestId(id);
    if (await b.isVisible().catch(() => false)) await b.click({ timeout: 3000 }).catch(() => {});
  }
}


/** 选板子 / 自定义 / one house rule, through the lobby pages. */
const boards = (p: Page) => p.getByTestId('open-boards').click();
const setRule = async (p: Page, key: string, val: string) => {
  await p.getByTestId(`rule-row-${key}`).click();
  await p.getByTestId(`rule-${key}-${val}`).click();
  await expect(p.getByTestId(`rule-${key}-${val}`)).toHaveAttribute('aria-checked', 'true');
  await p.getByTestId('rule-done').click();
};

const active = (g: G, id: string) => (g.dead[id] < 2 ? g.hands[id].cards[g.dead[id]] : null);
const alive = (g: G) => g.seats.filter(id => g.dead[id] < 2);
const wolfCamp = (g: G, id: string) => g.hands[id].cards.includes('wolf');
const nightWolf = (g: G, id: string) => (g.rules.wake === 'all'
  ? g.dead[id] < 2 && g.hands[id].cards.slice(g.dead[id]).includes('wolf') : active(g, id) === 'wolf');
const voters = (g: G) => alive(g).filter(id => !(g.rules.mute === 'yes' && (g.muted || []).includes(id)));
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

test.use({ actionTimeout: 15_000 });
test('双身份狼人 full game on phones', async ({ browser }) => {
  test.setTimeout(420_000);
  fs.mkdirSync(OUT, { recursive: true });
  fs.readdirSync(OUT).forEach(f => fs.unlinkSync(`${OUT}/${f}`));

  // Local transport shares localStorage, so all phones live in one context;
  // remote mode gives each phone its own context (= its own device).
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const shared = REMOTE ? null : await browser.newContext(phone);
  const pages: Page[] = [];
  for (let i = 0; i < NAMES.length; i++) pages.push(await (shared || await browser.newContext(phone)).newPage());
  const host = pages[0];
  await host.addInitScript(() => { (window as any).__wwTimeScale = 0.03; });

  await host.goto(`/game/werewolf${REMOTE ? '' : '?local=1'}`);
  await expect(host.getByText('双身份狼人').first()).toBeVisible();
  await snap(host, 'entry');
  await host.getByTestId('name-input').fill(NAMES[0]);
  await host.getByRole('button', { name: '创建房间' }).click();
  const code = (await host.getByTestId('room-code').textContent())!.trim();
  expect(new URL(host.url()).pathname).toBe(`/game/werewolf/${code}`);

  for (let i = 1; i < pages.length; i++) {
    await pages[i].goto(`/?game=werewolf&room=${code}${Q}`);
    await pages[i].getByTestId('name-input').fill(NAMES[i]);
    await pages[i].getByRole('button', { name: '加入房间' }).click();
    await expect(pages[i].getByTestId('room-code')).toHaveText(code);
    // old ?game=&room= links are rewritten to the path form
    expect(new URL(pages[i].url()).pathname).toBe(`/game/werewolf/${code}`);
  }
  await settle(pages);
  await expect(host.getByTestId('deck')).toContainText('狼人×2');
  await snap(host, 'lobby');
  // common setups list, each with its simulated balance
  await boards(host);
  await expect(host.getByTestId('preset-standard')).toHaveAttribute('aria-pressed', 'true');
  await snap(host, 'lobby-presets');
  await host.getByTestId('preset-jgl').click();
  await settle(pages);
  await expect(pages[2].getByTestId('board-name')).toHaveText('金刚狼局');
  await host.getByTestId('use-board').click();
  await host.getByTestId('toggle-rules').click();
  await expect(host.getByTestId('rule-card')).toBeVisible();
  await snap(host, 'lobby-rules');
  await host.getByTestId('close-rules').click();

  // DIY: an absurd deck triggers the balance warning
  await boards(host);
  await host.getByTestId('toggle-diy').click();
  for (let i = 0; i < 2; i++) await host.getByTestId('wolf-plus').click();
  await settle(pages);
  await expect(host.getByTestId('balance-warning').first()).toBeVisible();
  await snap(host, 'lobby-diy-warning');
  await host.getByTestId('close-diy').click();
  await expect(host.getByTestId('preset-custom')).toBeVisible();
  await host.getByTestId('toggle-diy').click();
  await host.getByTestId('reset-rules').click();
  await settle(pages);
  await expect(host.getByTestId('wolf-count')).toHaveText('2');
  // DIY house rules on top of the tuned deck; every phone must see them
  for (const [k, v] of [['wake', 'all'], ['reveal', 'show'], ['mute', 'yes'], ['selfSave', 'first'], ['win', 'baby'], ['peace', 'three']]) await setRule(host, k, v);
  await host.getByTestId('use-diy').click();
  await settle(pages);
  await pages[3].getByTestId('toggle-rules').click();
  await expect(pages[3].getByTestId('rule-card')).toContainText('晚上都睁眼');
  await expect(pages[3].getByTestId('rule-card')).toContainText('金宝宝');
  await pages[3].getByTestId('close-rules').click();
  await host.getByTestId('start-game').click();
  if (await host.getByTestId('confirm').isVisible().catch(() => false)) await host.getByTestId('confirm-ok').click();
  await settle(pages);

  const ids = await Promise.all(pages.map(myId));
  const pageOf = (id: string) => pages[ids.indexOf(id)];
  const nameOf = (id: string) => NAMES[ids.indexOf(id)];
  const tap = (p: Page, id: string) => p.getByTestId(`seat-${nameOf(id)}`).click();

  // ---- arrange: wolves put the wolf card on top, others as dealt
  let g = await readGame(host);
  const wolfPlayer = g.seats.find(id => wolfCamp(g, id))!;
  const goodPlayer = g.seats.find(id => !wolfCamp(g, id))!;
  await snap(pageOf(wolfPlayer), 'arrange-wolf');
  await snap(pageOf(goodPlayer), 'arrange-good');
  // 金宝宝 (two villager cards) see each other from the start
  const baby = g.seats.find(id => g.hands[id].cards.every(c => c === 'villager'));
  expect(baby).toBeTruthy();
  await expect(pageOf(baby!).getByTestId('baby-mates')).toBeVisible();
  await pageOf(baby!).getByTestId('baby-mates').scrollIntoViewIfNeeded();
  await snap(pageOf(baby!), 'arrange-baby');
  for (const id of g.seats) {
    const p = pageOf(id);
    const [top, bottom] = g.hands[id].cards;
    // wolves lead with the wolf card; good players lead with their skill card
    const flip = (bottom === 'wolf' && top !== 'wolf') || (!wolfCamp(g, id) && top === 'villager' && bottom !== 'villager');
    if (flip) { await p.getByTestId('swap').click(); await settle(pages); }
    await p.getByTestId('lock').click();
  }
  await settle(pages);

  for (let guard = 0; guard < 80; guard++) {
    g = await readGame(host);
    if (g.step === 'end') break;
    if (g.step !== 'day' && g.step !== 'confirm') await Promise.all(pages.map(dismiss));

    if (g.step === 'night') {
      const sleeper = alive(g).find(id => !nightWolf(g, id) && !['guard', 'seer'].includes(active(g, id)!));
      if (sleeper) await snap(pageOf(sleeper), 'night-sleeping');
      const guardId = alive(g).find(id => active(g, id) === 'guard' && !g.acts.guard);
      if (guardId) {
        const p = pageOf(guardId);
        await tap(p, pick(alive(g).filter(x => x !== g.guardLast)));
        await snap(p, 'night-guard');
        await p.getByTestId('guard-act').click();
      }
      const seerId = alive(g).find(id => active(g, id) === 'seer' && !g.acts.seer);
      if (seerId) {
        const p = pageOf(seerId);
        await tap(p, pick(alive(g).filter(x => x !== seerId)));
        await snap(p, 'night-seer');
        await p.getByTestId('seer-act').click();
        await expect(p.getByTestId('seer-reveal')).toBeVisible();
        await snap(p, 'night-seer-result');
        await p.getByTestId('close-seer').click();
      }
      const wolves = alive(g).filter(id => nightWolf(g, id) && !(id in g.acts.wolves));
      const prey = pick(alive(g).filter(id => !wolfCamp(g, id)));
      for (const [i, w] of wolves.entries()) {
        const p = pageOf(w);
        await tap(p, prey);
        if (i === 0) await snap(p, 'night-wolf');
        await p.getByTestId('wolf-kill').click();
      }
      if (!(await readGame(host).then(x => x.step === 'night' || x.step === 'witch'))) await snapDawn(host);
      await settle(pages);
      continue;
    }

    if (g.step === 'witch' && (g.acts as any).witchDone) { await host.waitForTimeout(300); continue; } // dawn is clock-driven
    if (g.step === 'witch') {
      const w = alive(g).find(id => active(g, id) === 'witch')!;
      const p = pageOf(w);
      await snap(p, 'night-witch');
      if (g.potions.save && g.acts.kill && g.acts.kill !== w && g.night === 1) await p.getByTestId('witch-save').click();
      else if (g.potions.poison && g.night === 2) {
        await p.getByTestId('witch-poison').click();
        await tap(p, pick(alive(g).filter(id => wolfCamp(g, id))));
        await snap(p, 'night-witch-poison');
        await p.getByTestId('witch-poison-go').click();
      } else await p.getByTestId('witch-skip').click();
      await settle(pages);
      continue;
    }

    if (g.step === 'confirm') {
      await snapDawn(host);
      const c = (g as any).confirm as { ids: string[]; acked: Record<string, string | null>; hunter: string | null };
      for (const id of c.ids.filter(x => !(x in c.acked))) {
        const p = pageOf(id);
        await dismiss(p);
        // the first page is the same for everyone and names no card
        await expect(p.getByTestId('loss-cover')).toBeVisible();
        await snap(p, 'lost-life-covered');
        await p.getByTestId('see-loss').click();
        if (c.hunter === id) {
          await tap(p, pick(alive(g).filter(x => x !== id)));
          await snap(p, 'hunter');
          await p.getByTestId('hunter-shoot').click();
          await p.getByTestId('confirm-ok').click();
        } else {
          await snap(p, 'lost-life');
          await p.getByTestId('ack-loss').click();
        }
        await settle(pages);
      }
      continue;
    }

    if (g.step === 'dusk') {
      await Promise.all(pages.map(dismiss));
      await snap(host, 'dusk');
      await host.getByTestId('nightfall').click();
      await settle(pages);
      continue;
    }

    if (g.step === 'day') {
      const viewer = host;
      for (const p of pages) if (p !== viewer) for (const id of ['close-vote', 'close-seer']) await p.getByTestId(id).click({ timeout: 500 }).catch(() => {});
      await viewer.getByTestId('close-vote').click({ timeout: 500 }).catch(() => {});
      const dawn = viewer.getByTestId('dawn-reveal');
      if (await dawn.isVisible().catch(() => false)) {
        await viewer.waitForTimeout(900);
        await snap(viewer, `dawn-${g.night}`);
      }
      await Promise.all(pages.map(dismiss));
      // first speaker passes the turn once, then the host opens the vote
      const spk = (g as any).speak?.order[(g as any).speak.at];
      if (spk && g.dead[spk] < 2) { await pageOf(spk).getByTestId('speak-done').click(); await settle(pages); }
      await snap(host, 'day');
      await host.getByTestId('start-vote').click();
      await settle(pages);
      continue;
    }

    if (g.step === 'vote') {
      // the village gangs up on someone in the wolf camp so the game moves along
      const pk: string[] = (g as any).pk || [];
      const cands = pk.length ? pk : alive(g);
      const suspect = pick(cands.filter(id => wolfCamp(g, id))) || pick(cands);
      await dismiss(host);
      await host.getByTestId('open-rules').click();
      await expect(host.getByTestId('house-rules')).toBeVisible();
      await host.getByTestId('close-rules').click();
      for (const [i, v] of voters(g).filter(v => !pk.includes(v)).entries()) {
        const p = pageOf(v);
        await dismiss(p);
        const t = v === suspect ? pick(cands.filter(x => x !== v)) : suspect;
        await tap(p, t);
        if (i === 2) await snap(p, 'vote');
        await p.getByTestId('vote-go').click();
        await settle(pages);
      }
      await expect(host.getByTestId('vote-reveal')).toBeVisible();
      await host.waitForTimeout(2600);
      await snap(host, 'vote-reveal');
      continue;
    }
  }

  g = await readGame(host);
  expect(g.step).toBe('end');
  await Promise.all(pages.map(dismiss));
  await host.waitForTimeout(800);
  await snap(host, 'end');
  // every phone must agree on the result and show the full reveal
  for (const p of pages) await expect(p.getByTestId('reveal-all')).toBeVisible();
});
