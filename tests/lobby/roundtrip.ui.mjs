/**
 * 大廳帳號端對端實測：大廳 worker（LOBBY_REPO，wrangler dev 本機模式）＋本機服務端（localServer.mjs）＋實際遊戲頁。
 * 每次呼叫服務端都向大廳拿新票證（票證只能用一次）。截圖與 roundtrip.json 依 project 寫到 SCREENSHOT_DIR/<project>。
 */
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { API_ORIGIN, GAME_BASE, GAME_ORIGIN, LOBBY_ORIGIN, LOBBY_REPO, SCREENSHOT_DIR } from './lobbyTarget.mjs';

const RUN = Date.now().toString(36);
const PASSWORD = process.env.LOBBY_TEST_PASSWORD ?? `Test-${randomUUID()}`;
const AUD = 'spire';
const ACTIONS_PATH = '/api/runs/current/actions';
const MAX_STEPS = 400;
let shotDir = SCREENSHOT_DIR;

async function shot(page, name) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shotDir}/${name}.png`, fullPage: true });
}

const account = (page) => page.getByTestId('lobby-account');

/** 在大廳登入頁註冊；大廳只導回大廳同源或已登記的 https 遊戲來源，http://localhost 的遊戲頁會停在大廳首頁，之後自行回到遊戲。 */
async function registerOnLobby(page, user, shotName) {
  await expect(page).toHaveURL(/\/login(\.html)?\?/);
  await page.locator('#tab-register').click();
  const form = page.locator('#form-register');
  await form.locator('input[name=name]').fill(user.name);
  await form.locator('input[name=email]').fill(user.email);
  await form.locator('input[name=password]').fill(PASSWORD);
  if (shotName) await shot(page, shotName);
  await form.locator('button[type=submit]').click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

async function openLobbyMode(page) {
  await page.goto(`${GAME_BASE}#lobby`);
  await expect(account(page)).not.toHaveAttribute('data-status', 'loading');
}

/** 用遊戲頁瀏覽器的大廳 cookie 讀大廳 API（與 SDK 一樣走 CORS + credentials）。 */
const lobbyGet = (page, path) =>
  page.evaluate(async (url) => {
    const response = await fetch(url, { credentials: 'include' });
    return { status: response.status, body: await response.json() };
  }, `${LOBBY_ORIGIN}${path}`);

async function ticketOf(page, aud = AUD) {
  const { status, body } = await lobbyGet(page, `/api/ticket?aud=${aud}`);
  expect(status).toBe(200);
  return body.ticket;
}

/** 從遊戲頁直接打服務端，Authorization 由測試指定。 */
const apiCall = (page, path, { authorization, method = 'GET', body } = {}) =>
  page.evaluate(
    async ({ url, authorization, method, body }) => {
      const headers = {};
      if (authorization) headers.authorization = authorization;
      if (body !== undefined) headers['content-type'] = 'application/json';
      const response = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
      return { status: response.status, body: await response.json() };
    },
    { url: `${API_ORIGIN}${path}`, authorization, method, body },
  );

const bearer = async (page) => `Bearer ${await ticketOf(page)}`;
const me = async (page) => (await apiCall(page, '/api/me', { authorization: await bearer(page) })).body;

const b64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const decodePart = (part) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

function tamperSignature(ticket) {
  const [header, payload, signature] = ticket.split('.');
  const flipped = signature[5] === 'A' ? 'B' : 'A';
  return `${header}.${payload}.${signature.slice(0, 5)}${flipped}${signature.slice(6)}`;
}

function tamperPayload(ticket, changes) {
  const [header, payload, signature] = ticket.split('.');
  return `${header}.${b64url({ ...decodePart(payload), ...changes })}.${signature}`;
}

function unknownKid(ticket) {
  const [header, payload, signature] = ticket.split('.');
  return `${b64url({ ...decodePart(header), kid: 'not-a-lobby-key' })}.${payload}.${signature}`;
}

/** 從畫面做一個動作，等服務端回應並等畫面同步完。 */
async function fromUi(page, click) {
  const pending = page.waitForResponse((res) => res.url().endsWith(ACTIONS_PATH) && res.request().method() === 'POST');
  await click();
  const res = await pending;
  const body = await res.json();
  await expect(page.getByText('同步中…')).toHaveCount(0);
  return { status: res.status(), body, request: res.request().postDataJSON() };
}

/**
 * 從畫面打一場戰鬥直到離開戰鬥。playCards 為 true 時每回合先出能出的牌（攻擊優先）再結束回合；
 * false 時只按結束回合，讓敵人把角色打倒。
 */
async function fight(page, { playCards }) {
  let state = (await me(page)).run;
  const tally = { plays: 0, turns: 0, rejected: 0 };
  let skipCardsThisTurn = false;
  for (let step = 0; step < MAX_STEPS && state.gameState === 'combat'; step += 1) {
    const attack = page.locator('.hand .card.attack:not(.disabled)');
    const any = page.locator('.hand .card:not(.disabled)');
    const card = (await attack.count()) > 0 ? attack.first() : any.first();
    if (playCards && !skipCardsThisTurn && (await any.count()) > 0) {
      const result = await fromUi(page, () => card.dblclick());
      if (result.status === 200) {
        expect(Object.keys(result.request).sort()).toEqual(['payload', 'runId', 'type']);
        expect(typeof result.request.payload).toBe('string');
        state = result.body.run;
        tally.plays += 1;
      } else {
        tally.rejected += 1;
        skipCardsThisTurn = true;
      }
      continue;
    }
    const result = await fromUi(page, () => page.getByRole('button', { name: '結束回合' }).click());
    expect(result.status).toBe(200);
    state = result.body.run;
    tally.turns += 1;
    skipCardsThisTurn = false;
  }
  return { state, tally };
}

test('LOBBY-UI 殺戮尖塔大廳帳號：登入、身分、完整一局、錯票、登出', async ({ browser }, testInfo) => {
  const project = testInfo.project.name;
  const { viewport, isMobile, hasTouch, deviceScaleFactor } = testInfo.project.use;
  shotDir = `${SCREENSHOT_DIR}/${project}`;
  mkdirSync(shotDir, { recursive: true });
  const evidence = { run: RUN, project, viewport, lobby: LOBBY_ORIGIN, lobbyRepo: LOBBY_REPO, api: API_ORIGIN, checks: {} };
  const { checks } = evidence;
  const ming = { name: '阿明', email: `ming-${project}-${RUN}@example.test` };
  const mei = { name: '小美', email: `mei-${project}-${RUN}@example.test` };
  const contextOptions = { viewport, isMobile, hasTouch, deviceScaleFactor, locale: 'zh-TW' };

  const contextA = await browser.newContext(contextOptions);
  const page = await contextA.newPage();

  // 1. 網站根目錄預設大廳帳號（未登入）→ 本機模式（原玩法）→ 切回大廳帳號 → 大廳註冊 → 回到大廳帳號模式
  await page.goto('');
  await expect(page.getByTestId('mode-lobby')).toHaveAttribute('aria-current', 'page');
  await expect(account(page)).toHaveAttribute('data-status', 'signed-out');
  await page.getByTestId('mode-local').click();
  await expect(page).toHaveURL(/#local$/);
  await expect(page.getByTestId('mode-local')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('選擇你的角色')).toBeVisible();
  await shot(page, '01-local-mode');
  await page.getByTestId('mode-lobby').click();
  await expect(account(page)).toHaveAttribute('data-status', 'signed-out');
  await expect(page.getByText('選擇你的角色')).toHaveCount(0);
  await expect(page).toHaveURL(/#lobby$/);
  await shot(page, '02-lobby-signed-out');
  await page.getByTestId('lobby-login-button').click();
  await registerOnLobby(page, ming, '03-lobby-register');
  await openLobbyMode(page);
  await expect(account(page)).toHaveAttribute('data-status', 'signed-in');
  await expect(page.getByTestId('lobby-player-name')).toHaveValue(ming.name);
  await expect(page.getByTestId('lobby-player-name')).toHaveAttribute('readonly', '');
  await expect(page.getByTestId('lobby-stats')).toHaveText('冒險0勝場0陣亡0最高層0');
  await shot(page, '04-signed-in');
  const session = await lobbyGet(page, '/api/session');
  checks.login = { lobbySession: session.body.user?.name, playerName: await page.getByTestId('lobby-player-name').inputValue() };

  // 2. 選角、開始冒險、出一張牌 → 重新整理後局面一樣（存在服務端）
  const selected = await fromUi(page, () => page.getByText('鐵甲戰士').click());
  expect(selected.status).toBe(200);
  expect(selected.request).toMatchObject({ type: 'SELECT_CHARACTER', payload: 'ironclad' });
  const started = await fromUi(page, () => page.getByText('開始冒險').click());
  expect(started.status).toBe(200);
  await expect(page.getByText('當前回合:')).toBeVisible();
  await expect(page.getByTestId('lobby-stats')).toHaveText('冒險1勝場0陣亡0最高層1');
  await shot(page, '05-combat-started');
  const firstPlay = await fromUi(page, () => page.locator('.hand .card:not(.disabled)').first().dblclick());
  expect(firstPlay.status).toBe(200);
  const before = await me(page);
  await page.reload();
  await expect(account(page)).toHaveAttribute('data-status', 'signed-in');
  await expect(page.getByText('當前回合:')).toBeVisible();
  const afterReload = await me(page);
  expect(afterReload.run).toEqual(before.run);
  checks.reloadKeepsRun = {
    runId: before.run.id,
    hand: before.run.hand.length,
    energy: afterReload.run.energy,
    enemyHealth: afterReload.run.currentEnemy.currentHealth,
    same: true,
  };

  // 3. 防作弊：只接受白名單動作，卡片內容以服務端手牌為準
  const runId = before.run.id;
  const cheats = {
    enemyAction: await apiCall(page, ACTIONS_PATH, { authorization: await bearer(page), method: 'POST', body: { runId, type: 'ENEMY_ACTION' } }),
    forgedCard: await apiCall(page, ACTIONS_PATH, {
      authorization: await bearer(page),
      method: 'POST',
      body: { runId, type: 'PLAY_CARD', payload: { ...before.run.hand[0], damage: 999, energy: 0 } },
    }),
    unknownInstance: await apiCall(page, ACTIONS_PATH, { authorization: await bearer(page), method: 'POST', body: { runId, type: 'PLAY_CARD', payload: 'not-in-hand' } }),
  };
  expect(cheats.enemyAction).toMatchObject({ status: 400, body: { error: '不支援的動作' } });
  expect(cheats.forgedCard).toMatchObject({ status: 400, body: { error: '這個動作現在不能做' } });
  expect(cheats.unknownInstance).toMatchObject({ status: 400, body: { error: '這個動作現在不能做' } });
  expect((await me(page)).run).toEqual(before.run);
  checks.cheats = cheats;

  // 3b. 票證只能用一次：同一張票第二次送來回 401；大廳不發 spire 票給未登記的來源
  const once = await bearer(page);
  const firstUse = await apiCall(page, '/api/me', { authorization: once });
  const replay = await apiCall(page, '/api/me', { authorization: once });
  const replayAction = await apiCall(page, ACTIONS_PATH, { authorization: once, method: 'POST', body: { runId, type: 'END_TURN' } });
  expect(firstUse.status).toBe(200);
  expect(replay).toMatchObject({ status: 401, body: { error: '票證已使用過' } });
  expect(replayAction).toMatchObject({ status: 401, body: { error: '票證已使用過' } });
  expect((await me(page)).run).toEqual(before.run);
  const foreign = await fetch(`${LOBBY_ORIGIN}/api/ticket?aud=${AUD}`, { headers: { origin: 'https://evil.example' } });
  const registered = await fetch(`${LOBBY_ORIGIN}/api/ticket?aud=${AUD}`, { headers: { origin: GAME_ORIGIN } });
  expect(foreign.status).toBe(403);
  expect(registered.status).toBe(401);
  checks.oneTimeTicket = {
    firstUse: firstUse.status,
    replay,
    replayAction,
    runUnchanged: true,
    lobbyTicketForeignOrigin: { status: foreign.status, body: await foreign.json() },
    lobbyTicketGameOriginWithoutSession: { status: registered.status, body: await registered.json() },
  };

  // 4. 身分權限：另一個大廳帳號拿阿明的對局 id 送動作被拒；送來的名字不採用；阿明的對局不變
  const contextB = await browser.newContext(contextOptions);
  const pageB = await contextB.newPage();
  await pageB.goto(`${GAME_BASE}#lobby`);
  await expect(account(pageB)).toHaveAttribute('data-status', 'signed-out');
  await pageB.getByTestId('lobby-login-button').click();
  await registerOnLobby(pageB, mei);
  await openLobbyMode(pageB);
  await expect(pageB.getByTestId('lobby-player-name')).toHaveValue(mei.name);
  await expect(pageB.getByText('選擇你的角色')).toBeVisible();
  const meiAct = await apiCall(pageB, ACTIONS_PATH, { authorization: await bearer(pageB), method: 'POST', body: { runId, type: 'END_TURN' } });
  const spoofName = await apiCall(pageB, '/api/runs', { authorization: await bearer(pageB), method: 'POST', body: { name: '阿明', id: runId } });
  expect(meiAct).toMatchObject({ status: 409, body: { error: '這局已不存在或已被取代' } });
  expect(spoofName.status).toBe(200);
  expect(spoofName.body.player.name).toBe(mei.name);
  expect(spoofName.body.run.id).not.toBe(runId);
  expect((await me(page)).run).toEqual(before.run);
  await shot(pageB, '06-other-account');
  checks.identity = {
    otherAccountAction: meiAct,
    nameFromRequestIgnored: spoofName.body.player,
    otherAccountRunId: spoofName.body.run.id,
    ownerRunUnchanged: true,
  };

  // 5. 完整一局：從畫面打贏第 1 層 → 選獎勵卡 → 前往第 2 層 → 只結束回合直到陣亡 → 重新開始
  const won = await fight(page, { playCards: true });
  expect(won.state.gameState).toBe('victory');
  await expect(page.getByText('勝利！')).toBeVisible();
  await shot(page, '07-victory');
  const rewardCards = page.locator('.reward-card');
  const pickedName = (await rewardCards.first().locator('.reward-card-name').textContent()).trim();
  const picked = await fromUi(page, () => rewardCards.first().click());
  expect(picked.status).toBe(200);
  await expect(rewardCards.first()).toHaveClass(/picked/);
  expect(picked.body.run.piles.deck).toBe(won.state.piles.deck + 1);
  await shot(page, '08-reward-picked');
  const next = await fromUi(page, () => page.locator('.continue-button').click());
  expect(next.status).toBe(200);
  expect(next.body.run).toMatchObject({ gameState: 'combat', floor: 2 });
  await expect(page.getByText('第 2 / 11 層', { exact: true })).toBeVisible();
  await shot(page, '09-floor-2');
  const lost = await fight(page, { playCards: false });
  expect(lost.state.gameState).toBe('game_over');
  await expect(page.getByText('遊戲結束')).toBeVisible();
  await expect(page.getByTestId('lobby-stats')).toHaveText('冒險1勝場1陣亡1最高層2');
  await shot(page, '10-game-over');
  const finished = await me(page);
  const afterOver = await apiCall(page, ACTIONS_PATH, { authorization: await bearer(page), method: 'POST', body: { runId, type: 'END_TURN' } });
  expect(afterOver).toMatchObject({ status: 400, body: { error: '這個動作現在不能做' } });
  const restarted = page.waitForResponse((res) => res.url().endsWith('/api/runs') && res.request().method() === 'POST');
  await page.locator('.restart-button').click();
  expect((await restarted).status()).toBe(200);
  await expect(page.getByText('選擇你的角色')).toBeVisible();
  await shot(page, '10b-play-again');
  await page.getByTestId('back-to-lobby').click();
  await page.waitForURL((url) => url.origin === LOBBY_ORIGIN);
  await shot(page, '10c-back-to-lobby');
  await openLobbyMode(page);
  await expect(account(page)).toHaveAttribute('data-status', 'signed-in');
  const fresh = await me(page);
  expect(fresh.run.id).not.toBe(runId);
  checks.fullGame = {
    floor1: won.tally,
    rewardCard: pickedName,
    deckAfterReward: picked.body.run.piles.deck,
    floor2: lost.tally,
    stats: finished.stats,
    actionAfterGameOver: afterOver,
    restartedRunId: fresh.run.id,
    backToLobby: LOBBY_ORIGIN,
  };

  // 6. 錯票：缺票、亂碼、改簽章、改帳號、別款遊戲的票、未知金鑰都回 401
  const good = await ticketOf(page);
  const otherGame = await ticketOf(page, 'reversi');
  const badTickets = {
    missing: await apiCall(page, '/api/me'),
    garbage: await apiCall(page, '/api/me', { authorization: 'Bearer not.a.ticket' }),
    tamperedSignature: await apiCall(page, '/api/me', { authorization: `Bearer ${tamperSignature(good)}` }),
    swappedAccount: await apiCall(page, '/api/me', { authorization: `Bearer ${tamperPayload(good, { sub: 'someone-else', name: '冒名' })}` }),
    otherGame: await apiCall(page, '/api/me', { authorization: `Bearer ${otherGame}` }),
    unknownKey: await apiCall(page, '/api/me', { authorization: `Bearer ${unknownKid(good)}` }),
  };
  expect(badTickets.missing).toMatchObject({ status: 401, body: { error: '缺少大廳票證' } });
  expect(badTickets.garbage).toMatchObject({ status: 401, body: { error: '票證格式錯誤' } });
  expect(badTickets.tamperedSignature).toMatchObject({ status: 401, body: { error: '票證簽章無效' } });
  expect(badTickets.swappedAccount).toMatchObject({ status: 401, body: { error: '票證簽章無效' } });
  expect(badTickets.otherGame).toMatchObject({ status: 401, body: { error: '票證不是給這款遊戲的' } });
  expect(badTickets.unknownKey).toMatchObject({ status: 401, body: { error: '找不到對應的大廳公鑰' } });
  checks.badTickets = badTickets;

  // 畫面上的錯票：攔下對服務端的請求，換成改過簽章的票證
  await page.route(`${API_ORIGIN}/api/**`, (route) => {
    const headers = { ...route.request().headers() };
    if (headers.authorization) headers.authorization = `Bearer ${tamperSignature(headers.authorization.slice(7))}`;
    return route.continue({ headers });
  });
  await page.reload();
  await expect(account(page)).toHaveAttribute('data-status', 'unavailable');
  await expect(page.getByTestId('lobby-error')).toHaveText('票證簽章無效');
  await expect(page.getByText('選擇你的角色')).toHaveCount(0);
  await shot(page, '11-ui-tampered-ticket');
  await page.unroute(`${API_ORIGIN}/api/**`);
  await page.getByTestId('lobby-retry').click();
  await expect(account(page)).toHaveAttribute('data-status', 'signed-in');
  await expect(page.getByTestId('lobby-stats')).toHaveText('冒險1勝場1陣亡1最高層2');
  checks.uiBadTicket = { shown: '票證簽章無效', retrySignedIn: true };

  // 7. 登出：大廳 session 清除，重新整理仍是未登入，也拿不到票證
  await page.getByTestId('lobby-logout-button').click();
  await expect(account(page)).toHaveAttribute('data-status', 'signed-out');
  await page.reload();
  await expect(account(page)).toHaveAttribute('data-status', 'signed-out');
  const afterLogout = await lobbyGet(page, '/api/session');
  const ticketAfterLogout = await lobbyGet(page, `/api/ticket?aud=${AUD}`);
  expect(afterLogout.body.user ?? null).toBeNull();
  expect(ticketAfterLogout.status).toBe(401);
  await shot(page, '12-logged-out');
  checks.logout = { session: afterLogout.body, ticketStatus: ticketAfterLogout.status };

  // 8. 再登入：戰績與重新開始的那局仍在（存在服務端，跟著大廳帳號走）
  await page.getByTestId('lobby-login-button').click();
  await expect(page).toHaveURL(/\/login(\.html)?\?/);
  await page.locator('#form-login input[name=email]').fill(ming.email);
  await page.locator('#form-login input[name=password]').fill(PASSWORD);
  await page.locator('#form-login button[type=submit]').click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
  await openLobbyMode(page);
  await expect(account(page)).toHaveAttribute('data-status', 'signed-in');
  await expect(page.getByTestId('lobby-stats')).toHaveText('冒險1勝場1陣亡1最高層2');
  const relogin = await me(page);
  expect(relogin.run.id).toBe(fresh.run.id);
  await shot(page, '13-relogin-stats-kept');
  checks.relogin = { stats: relogin.stats, runId: relogin.run.id };

  // 9. 本機模式仍是原玩法，不連服務端
  await page.getByTestId('mode-local').click();
  await expect(page.getByTestId('mode-local')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('選擇你的角色')).toBeVisible();
  await expect(account(page)).toHaveCount(0);
  checks.localModeAfter = true;

  writeFileSync(`${shotDir}/roundtrip.json`, `${JSON.stringify(evidence, null, 2)}\n`);
  await contextA.close();
  await contextB.close();
});
