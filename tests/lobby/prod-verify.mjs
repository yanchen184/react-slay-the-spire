/**
 * 正式環境實測：大廳註冊 → 進遊戲（直接開 https://spire.yanchen.app/，或 card 模式從大廳卡片點進）→ 打完一局 → 登出。
 * 用法：node tests/lobby/prod-verify.mjs <截圖目錄> desktop|mobile [card]
 * 預設註冊一個新的大廳帳號（email 寫在 result.json），大廳沒有刪帳號的 API，帳號會留著。
 * 設 SPIRE_PROD_EMAIL 時改登入這個既有帳號；密碼取 SPIRE_PROD_PASSWORD（未設則同下），暱稱取 SPIRE_PROD_NAME（未設則為「驗收桌機／驗收手機」）。
 * 帶 SPIRE_PROD_PASSWORD 時不截登入表單、result.json 不寫 email。大廳每個來源一小時最多註冊 10 次。
 * 一局結束後按「重新開始」回到選角，再按「← 回遊戲王大廳」確認回到大廳首頁。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';
const LOBBY = 'https://game.yanchen.app';
const GAME = 'https://spire.yanchen.app/';
const OUT = process.argv[2];
const PROFILE = process.argv[3]; // desktop | mobile
const FROM_CARD = process.argv[4] === 'card';
const VIEW = PROFILE === 'mobile'
  ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
  : { viewport: { width: 1440, height: 900 } };
const RUN = Date.now().toString(36);
const EXISTING = process.env.SPIRE_PROD_EMAIL;
const PRIVATE = Boolean(EXISTING && process.env.SPIRE_PROD_PASSWORD);
const user = {
  name: process.env.SPIRE_PROD_NAME || `驗收${PROFILE === 'mobile' ? '手機' : '桌機'}`,
  email: EXISTING || `spire-prod-${PROFILE}-${RUN}@example.test`,
  password: process.env.SPIRE_PROD_PASSWORD || 'spire-prod-2026',
};
const dir = `${OUT}/${PROFILE}`; mkdirSync(dir, { recursive: true });
const ev = { run: RUN, profile: PROFILE, email: PRIVATE ? '(env)' : user.email, mode: EXISTING ? 'login' : 'register', steps: {} };
let n = 0;
const shot = async (page, name) => { await page.waitForTimeout(500); n += 1; await page.screenshot({ path: `${dir}/${String(n).padStart(2, '0')}-${name}.png`, fullPage: true }); };
const account = (p) => p.getByTestId('lobby-account');
const ACTIONS = '/api/runs/current/actions';

async function fromUi(page, click) {
  const pending = page.waitForResponse((r) => r.url().endsWith(ACTIONS) && r.request().method() === 'POST');
  await click();
  const res = await pending; const body = await res.json();
  await expect(page.getByText('同步中…')).toHaveCount(0, { timeout: 15000 });
  return { status: res.status(), body };
}
async function fight(page, playCards, state) {
  const tally = { plays: 0, turns: 0, rejected: 0 }; let skip = false;
  for (let i = 0; i < 400 && state.gameState === 'combat'; i += 1) {
    const attack = page.locator('.hand .card.attack:not(.disabled)');
    const any = page.locator('.hand .card:not(.disabled)');
    if (playCards && !skip && (await any.count()) > 0) {
      const card = (await attack.count()) > 0 ? attack.first() : any.first();
      const r = await fromUi(page, () => card.dblclick());
      if (r.status === 200) { state = r.body.run; tally.plays += 1; } else { tally.rejected += 1; skip = true; }
      continue;
    }
    const r = await fromUi(page, () => page.getByRole('button', { name: '結束回合' }).click());
    if (r.status !== 200) throw new Error(`結束回合 ${r.status} ${JSON.stringify(r.body)}`);
    state = r.body.run; tally.turns += 1; skip = false;
  }
  return { state, tally };
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...VIEW, locale: 'zh-TW' });
let page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
try {
  // 1. 大廳首頁 → 註冊
  await page.goto(LOBBY);
  await page.waitForLoadState('networkidle');
  await shot(page, 'lobby-home');
  if (FROM_CARD) {
    // 先登入大廳，再從卡片進遊戲
    await page.goto(`${LOBBY}/login.html`);
  } else {
    await page.goto(GAME);
    await expect(account(page)).toHaveAttribute('data-status', 'signed-out', { timeout: 20000 });
    await shot(page, 'spire-signed-out');
    await page.getByTestId('lobby-login-button').click();
  }
  await expect(page).toHaveURL(/\/login(\.html)?/);
  const panel = EXISTING ? 'login' : 'register';
  await page.locator(`#tab-${panel}`).click();
  const form = page.locator(`#form-${panel}`);
  if (!EXISTING) await form.locator('input[name=name]').fill(user.name);
  await form.locator('input[name=email]').fill(user.email);
  await form.locator('input[name=password]').fill(user.password);
  if (!PRIVATE) await shot(page, `lobby-${panel}`);
  await form.locator('button[type=submit]').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
  ev.steps.afterRegisterUrl = page.url();
  if (FROM_CARD) {
    await page.waitForLoadState('networkidle');
    await shot(page, 'lobby-signed-in');
    const card = page.locator('.card[data-id="spire"]');
    await card.scrollIntoViewIfNeeded();
    ev.steps.cardText = (await card.innerText()).replace(/\s+/g, " ").trim();
    await shot(page, "lobby-spire-card");
    const [popup] = await Promise.all([ctx.waitForEvent("page"), card.locator("a.btn-play").click()]);
    page = popup; page.on("pageerror", (e) => errors.push(String(e)));
    await page.waitForURL(/spire.yanchen.app/, { timeout: 20000 });
    ev.steps.cardLandedUrl = page.url();
  }
  // 2. 身分
  await expect(page).toHaveURL(/spire\.yanchen\.app/);
  await expect(account(page)).toHaveAttribute('data-status', 'signed-in', { timeout: 20000 });
  ev.steps.playerName = await page.getByTestId('lobby-player-name').inputValue();
  if (ev.steps.playerName !== user.name) throw new Error(`玩家名 ${ev.steps.playerName} != ${user.name}`);
  ev.steps.statsBefore = await page.getByTestId('lobby-stats').innerText();
  ev.steps.session = await page.evaluate(async (u) => (await (await fetch(u, { credentials: 'include' })).json()), `${LOBBY}/api/session`);
  await shot(page, 'spire-signed-in');
  // 3. 一局（既有帳號可能停在上一局的結束畫面）
  if (await page.locator('.restart-button').isVisible()) {
    await page.locator('.restart-button').click();
    await expect(page.getByText('選擇你的角色')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText('同步中…')).toHaveCount(0, { timeout: 15000 });
    ev.steps.restartedPreviousRun = true;
  }
  let r = await fromUi(page, () => page.getByText('鐵甲戰士').click());
  if (r.status !== 200) throw new Error('選角失敗');
  r = await fromUi(page, () => page.getByText('開始冒險').click());
  await expect(page.getByText('當前回合:')).toBeVisible();
  await shot(page, 'combat-start');
  const won = await fight(page, true, r.body.run);
  ev.steps.floor1 = { gameState: won.state.gameState, ...won.tally };
  if (won.state.gameState !== 'victory') throw new Error(`第 1 層未勝：${won.state.gameState}`);
  await expect(page.getByText('勝利！')).toBeVisible();
  await shot(page, 'victory');
  const reward = page.locator('.reward-card').first();
  ev.steps.rewardCard = (await reward.locator('.reward-card-name').textContent()).trim();
  r = await fromUi(page, () => reward.click());
  await shot(page, 'reward-picked');
  r = await fromUi(page, () => page.locator('.continue-button').click());
  await expect(page.getByText('第 2 / 11 層', { exact: true })).toBeVisible();
  const lost = await fight(page, false, r.body.run);
  ev.steps.floor2 = { gameState: lost.state.gameState, ...lost.tally };
  if (lost.state.gameState !== 'game_over') throw new Error('第 2 層未結束');
  await expect(page.getByText('遊戲結束')).toBeVisible();
  ev.steps.statsAfter = await page.getByTestId('lobby-stats').innerText();
  await shot(page, 'game-over');
  // 4. 重新整理仍保留戰績
  await page.reload();
  await expect(account(page)).toHaveAttribute('data-status', 'signed-in', { timeout: 20000 });
  ev.steps.statsAfterReload = await page.getByTestId('lobby-stats').innerText();
  if (ev.steps.statsAfterReload !== ev.steps.statsAfter) throw new Error('重新整理後戰績不同');
  // 5. 再玩一局 → 回到選角；再回大廳
  await page.locator('.restart-button').click();
  await expect(page.getByText('選擇你的角色')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('同步中…')).toHaveCount(0, { timeout: 15000 });
  await shot(page, 'play-again');
  await page.getByTestId('back-to-lobby').click();
  await page.waitForURL((u) => u.origin === LOBBY, { timeout: 20000 });
  await page.waitForLoadState('networkidle');
  ev.steps.backToLobbyUrl = page.url();
  await shot(page, 'back-to-lobby');
  await page.goto(GAME);
  await expect(account(page)).toHaveAttribute('data-status', 'signed-in', { timeout: 20000 });
  // 6. 登出
  await page.getByTestId('lobby-logout-button').click();
  await page.waitForTimeout(1500);
  await page.goto(GAME);
  await expect(account(page)).toHaveAttribute('data-status', 'signed-out', { timeout: 20000 });
  ev.steps.sessionAfterLogout = await page.evaluate(async (u) => { const res = await fetch(u, { credentials: 'include' }); return { status: res.status, body: await res.json() }; }, `${LOBBY}/api/session`);
  await shot(page, 'logged-out');
  ev.ok = true;
} catch (e) {
  ev.ok = false; ev.error = String(e?.stack || e);
  await shot(page, 'FAILED').catch(() => {});
} finally {
  ev.pageErrors = errors;
  writeFileSync(`${dir}/result.json`, JSON.stringify(ev, null, 2));
  console.log(JSON.stringify(ev, null, 2));
  await browser.close();
}
if (!ev.ok) process.exitCode = 1;
