/**
 * 錄一局正式站的殺戮尖塔：大廳首頁 → 登入 → 從大廳卡片進遊戲 → 選角 → 打到通關或陣亡。
 * 用法：SPIRE_ACCOUNTS=<帳號檔> node scripts/video/record-run.mjs <輸出目錄>
 * 帳號檔格式 { "a": { "email", "password" } }，只在執行時讀，不寫進任何輸出。
 * 輸出：lobby.webm、spire.webm（Playwright 錄影，1280×900）與 events.json（字幕錨點，毫秒，相對各自影片開頭）。
 * 出牌與挑獎勵照 src/game/bots.js 的 strong 策略：讀遊戲頁收到的 API 回應決定，再在畫面上雙擊同一張牌。
 */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { cardsData } from '../../src/data/cards.js';
import { strong } from '../../src/game/bots.js';

const LOBBY = 'https://game.yanchen.app';
const ACTIONS = '/api/runs/current/actions';
const OUT = process.argv[2];
const ACCOUNTS = process.env.SPIRE_ACCOUNTS;
if (!OUT || !ACCOUNTS) throw new Error('用法：SPIRE_ACCOUNTS=<帳號檔> node scripts/video/record-run.mjs <輸出目錄>');
const { email, password } = JSON.parse(readFileSync(ACCOUNTS, 'utf8')).a;
mkdirSync(OUT, { recursive: true });

const VIEW = { width: 1280, height: 900 };
const events = { lobby: [], spire: [], result: {} };
const clocks = {};
const mark = (track, kind, text, extra = {}) => {
  const e = { t: Date.now() - clocks[track], kind, text, ...extra };
  events[track].push(e);
  console.log(`[${track} ${(e.t / 1000).toFixed(1)}s] ${kind} ${text}`);
};

// 假游標：跟著滑鼠走、按下時放大；錄影看得到點在哪。
const CURSOR = `(() => {
  const add = () => {
    if (document.getElementById('__vdd_cursor')) return;
    const c = document.createElement('div'); c.id = '__vdd_cursor';
    c.style.cssText = 'position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(255,214,64,.85);border:2px solid #222;box-shadow:0 0 0 3px rgba(255,255,255,.7);z-index:2147483647;pointer-events:none;transition:transform .12s;transform:translate(-100px,-100px)';
    document.documentElement.appendChild(c);
    let x = -100, y = -100, s = 1;
    const draw = () => { c.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')'; };
    addEventListener('mousemove', (e) => { x = e.clientX; y = e.clientY; draw(); }, true);
    addEventListener('mousedown', () => { s = 0.6; draw(); }, true);
    addEventListener('mouseup', () => { s = 1; draw(); }, true);
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', add); else add();
})();`;

// 帳號遮蓋：email／密碼輸入框、大廳右上角帳號鈕與選單、遊戲頁玩家名稱一律蓋成灰塊。
const MASK_SELECTORS = [
  'input[name=email]', 'input[type=email]', 'input[name=password]', 'input[type=password]',
  '[data-testid=lobby-player-name]', '#account-button *', '#account-email',
];
const MASK = `(() => {
  const css = ${JSON.stringify(MASK_SELECTORS)}.join(',') + '{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important;background:#5b5f66!important;caret-color:transparent!important}';
  const add = () => { const s = document.createElement('style'); s.textContent = css; document.documentElement.appendChild(s); };
  if (document.documentElement) add(); else addEventListener('DOMContentLoaded', add);
})();`;

// 找元素上一個沒被其他元素蓋住的點（手牌呈扇形重疊，中心點可能落在隔壁那張牌上）。
async function moveTo(page, locator) {
  await locator.waitFor();
  let p = null;
  for (let i = 0; i < 10 && !p; i += 1) {
    if (i) await page.waitForTimeout(300);
    p = await locator.evaluate((el) => {
      const r0 = el.getBoundingClientRect();
      if (r0.top < 0 || r0.bottom > innerHeight) el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = el.getBoundingClientRect();
      for (const fy of [0.5, 0.25, 0.75, 0.12]) {
        for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) {
          const x = r.left + r.width * fx; const y = r.top + r.height * fy;
          const hit = document.elementFromPoint(x, y);
          if (hit && (hit === el || el.contains(hit))) return { x, y };
        }
      }
      return null;
    });
  }
  if (!p) throw new Error('目標整個被蓋住或不在畫面上');
  if (p.x < 0 || p.y < 0 || p.x > VIEW.width || p.y > VIEW.height) throw new Error(`目標超出畫面 ${p.x},${p.y}`);
  await page.mouse.move(p.x, p.y, { steps: 12 });
  return p;
}
async function click(page, locator, { dbl = false } = {}) {
  const { x, y } = await moveTo(page, locator);
  await page.waitForTimeout(150);
  if (dbl) await page.mouse.dblclick(x, y); else await page.mouse.click(x, y);
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: VIEW, locale: 'zh-TW', recordVideo: { dir: OUT, size: VIEW } });
await ctx.addInitScript(CURSOR);
await ctx.addInitScript(MASK);

const lobby = await ctx.newPage();
clocks.lobby = Date.now();
const errors = [];
lobby.on('pageerror', (e) => errors.push(String(e)));
let spire;
try {
  await lobby.goto(LOBBY);
  await lobby.waitForLoadState('networkidle');
  mark('lobby', 'scene', '遊戲王大廳首頁');
  await lobby.waitForTimeout(2500);

  await lobby.goto(`${LOBBY}/login.html`);
  await lobby.waitForLoadState('networkidle');
  await click(lobby, lobby.locator('#tab-login'));
  mark('lobby', 'step', '登入大廳帳號');
  const form = lobby.locator('#form-login');
  await click(lobby, form.locator('input[name=email]'));
  await form.locator('input[name=email]').pressSequentially(email, { delay: 25 });
  await click(lobby, form.locator('input[name=password]'));
  await form.locator('input[name=password]').pressSequentially(password, { delay: 25 });
  await click(lobby, form.locator('button[type=submit]'));
  await lobby.waitForURL((u) => !/\/login/.test(u.pathname), { timeout: 20000 });
  await lobby.waitForLoadState('networkidle');
  mark('lobby', 'step', '登入完成，回到大廳');
  await lobby.waitForTimeout(1500);

  const card = lobby.locator('.card[data-id="spire"]');
  await moveTo(lobby, card);
  mark('lobby', 'step', '在大廳找到殺戮尖塔');
  await lobby.waitForTimeout(1500);
  const popup = ctx.waitForEvent('page');
  await click(lobby, card.locator('a.btn-play'));
  spire = await popup;
  clocks.spire = Date.now();
  spire.on('pageerror', (e) => errors.push(String(e)));
  mark('lobby', 'step', '點「開始遊戲」，開出遊戲分頁');

  // 遊戲頁每次呼叫 spire API 都回傳整局狀態（body.run），記下最新一份。
  let state = null;
  spire.on('response', async (r) => {
    if (!/\/api\/(me|runs)/.test(new URL(r.url()).pathname) || r.status() !== 200) return;
    const body = await r.json().catch(() => null);
    if (body && 'run' in body) state = body.run;
  });
  await spire.waitForLoadState('networkidle');
  await spire.getByTestId('lobby-account').waitFor();
  await spire.locator('[data-testid=lobby-account][data-status=signed-in]').waitFor({ timeout: 20000 });
  mark('spire', 'scene', '進入殺戮尖塔，已用大廳帳號登入');
  await spire.waitForTimeout(2000);

  const act = async (fn) => {
    const pending = spire.waitForResponse((r) => r.url().endsWith(ACTIONS) && r.request().method() === 'POST', { timeout: 20000 });
    pending.catch(() => {});
    await fn();
    const res = await pending;
    const body = await res.json();
    if (res.status() !== 200) throw new Error(`動作被拒 ${res.status()} ${JSON.stringify(body)}`);
    await spire.getByText('同步中…').waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
    return body.run;
  };

  if (await spire.locator('.restart-button').count()) {
    const label = (await spire.locator('.restart-button').innerText()).trim();
    mark('spire', 'step', `上一局已結束，按「${label}」`);
    await click(spire, spire.locator('.restart-button'));
    await spire.getByText('選擇你的角色').waitFor();
  }
  // 遊戲中途沒有放棄選項；帳號若留著進行中的一局，就從那一層接著打完。
  if (['combat', 'victory', 'rest'].includes(state?.gameState)) {
    mark('spire', 'step', `接續進行中的一局（第 ${state.floor} 層）`, { resumed: true });
  } else {
    mark('spire', 'step', '選擇角色：鐵甲戰士');
    await click(spire, spire.getByText('鐵甲戰士', { exact: true }).first());
    await spire.waitForTimeout(1200);
    await click(spire, spire.getByText('開始冒險'));
    await spire.getByText('當前回合:').waitFor({ timeout: 20000 });
    await spire.waitForLoadState('networkidle');
    if (state?.gameState !== 'combat') throw new Error(`開局後狀態不是戰鬥：${state?.gameState}`);
    mark('spire', 'floor', '第 1 層戰鬥開始', { floor: 1 });
  }

  let floorStart = Date.now();
  let playsThisTurn = 0;
  for (let guard = 0; guard < 2000; guard += 1) {
    if (state.gameState === 'combat') {
      const pick = playsThisTurn < 20 ? strong.chooseCard(state) : null;
      if (pick) {
        const idx = state.hand.findIndex((c) => c.instanceId === pick.instanceId);
        const el = spire.locator('.hand .card-container').nth(idx).locator('.card');
        const name = await el.locator('.card-name').innerText();
        if (name !== pick.name) throw new Error(`畫面第 ${idx} 張是 ${name}，預期 ${pick.name}`);
        mark('spire', 'play', pick.name, { floor: state.floor, turn: state.turn });
        playsThisTurn += 1;
        state = await act(() => click(spire, el, { dbl: true }));
      } else {
        mark('spire', 'endturn', '結束回合', { floor: state.floor, turn: state.turn });
        playsThisTurn = 0;
        state = await act(() => click(spire, spire.getByRole('button', { name: '結束回合' })));
      }
      await spire.waitForTimeout(250);
    } else if (state.gameState === 'victory') {
      await spire.getByText('勝利！').waitFor();
      mark('spire', 'victory', `第 ${state.floor} 層勝利`, { floor: state.floor, ms: Date.now() - floorStart, hp: state.player.currentHealth });
      await spire.waitForTimeout(1500);
      const id = strong.chooseReward(state.reward.cardChoices);
      const cardName = cardsData.find((c) => c.id === id).name;
      mark('spire', 'reward', `挑選獎勵卡：${cardName}`, { floor: state.floor });
      state = await act(() => click(spire, spire.locator('.reward-card', { hasText: cardName }).first()));
      await spire.waitForTimeout(900);
      state = await act(() => click(spire, spire.locator('.continue-button')));
      await spire.waitForTimeout(400);
      if (state.gameState === 'combat') mark('spire', 'floor', `第 ${state.floor} 層戰鬥開始`, { floor: state.floor });
      floorStart = Date.now();
    } else if (state.gameState === 'rest') {
      await spire.getByText('營火').first().waitFor();
      mark('spire', 'rest', `第 ${state.floor} 層營火`, { floor: state.floor, hp: state.player.currentHealth });
      await spire.waitForTimeout(1500);
      state = await act(() => click(spire, spire.locator('.continue-button')));
      await spire.waitForTimeout(400);
      if (state.gameState === 'combat') mark('spire', 'floor', `第 ${state.floor} 層戰鬥開始`, { floor: state.floor });
      floorStart = Date.now();
    } else {
      break;
    }
  }
  const end = state.gameState === 'cleared' ? '通關！' : '遊戲結束';
  await spire.getByText(end).first().waitFor({ timeout: 15000 });
  mark('spire', 'end', end, { floor: state.floor, hp: state.player.currentHealth });
  await spire.waitForTimeout(4000);
  events.result = { outcome: state.gameState, floor: state.floor, hp: state.player.currentHealth, maxHp: state.player.maxHealth, errors };
} catch (err) {
  events.result = { error: String(err), errors };
  console.error(err);
  await spire?.screenshot({ path: `${OUT}/error.png` }).catch(() => {});
  process.exitCode = 1;
} finally {
  const videos = { lobby: lobby.video(), spire: spire?.video() };
  await ctx.close();
  await browser.close();
  for (const [name, v] of Object.entries(videos)) if (v) renameSync(await v.path(), `${OUT}/${name}.webm`);
  writeFileSync(`${OUT}/events.json`, JSON.stringify(events, null, 2));
}
