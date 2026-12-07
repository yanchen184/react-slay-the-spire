import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';
import { createApp, handleAccountRequest } from '../src/api.js';
import { createLobbyVerifier } from '../src/lobbyTicket.js';
import worker, { PlayerStore, decodeAccount, encodeAccount, forwardToPlayer } from '../src/worker.js';
import { nextCombatAction, seedRandom } from './autoplay.js';
import { ISSUER, claims, createSigner } from './tickets.js';

const GAME_ORIGIN = 'http://localhost:3175';
const signer = await createSigner();
const EMPTY = { runs: 0, deaths: 0, combatsWon: 0, bestFloor: 0 };

let random;
afterEach(() => random?.mock.restore());

function memoryStorage() {
  const data = new Map();
  return { data, get: async (key) => structuredClone(data.get(key)), put: async (key, value) => void data.set(key, structuredClone(value)) };
}

/** 與 dev/localServer.mjs 相同的組裝：每個帳號一份儲存。 */
function setup() {
  const stores = new Map();
  let ids = 0;
  const storeFor = (id) => stores.get(id) ?? stores.set(id, memoryStorage()).get(id);
  const app = createApp({
    verify: createLobbyVerifier({ origin: ISSUER, fetcher: async () => ({ ok: true, json: async () => ({ keys: [signer.jwk] }) }) }),
    allowedOrigins: [GAME_ORIGIN],
    dispatch: (account, request) => handleAccountRequest(account, request, storeFor(account.id), { now: () => 1_000, newId: () => `run-${++ids}` }),
  });
  return { app, stores };
}

/** ticket 可以是票證字串，或每次呼叫都簽一張新票證的函式（票證只能用一次）。 */
async function call(app, path, { ticket, method = 'GET', body, origin = GAME_ORIGIN } = {}) {
  const init = { method, headers: {} };
  const value = typeof ticket === 'function' ? await ticket() : ticket;
  if (origin) init.headers.origin = origin;
  if (value) init.headers.authorization = `Bearer ${value}`;
  if (body !== undefined) init.body = typeof body === 'string' ? body : JSON.stringify(body);
  const response = await app(new Request(`http://api.test${path}`, init));
  return { status: response.status, headers: response.headers, body: response.status === 204 ? null : await response.json() };
}

const post = (app, path, ticket, body) => call(app, path, { ticket, method: 'POST', body });
const act = (app, ticket, runId, type, payload) => post(app, '/api/runs/current/actions', ticket, { runId, type, payload });
/** 代表一位大廳玩家：每次呼叫都向測試大廳取一張新票證。 */
const ticketFor = (sub, name, extra = {}) => () => signer.sign(claims({ sub, name, ...extra }));

async function startRun(app, ticket, characterId = 'ironclad') {
  const { body } = await post(app, '/api/runs', ticket, {});
  const runId = body.run.id;
  await act(app, ticket, runId, 'SELECT_CHARACTER', characterId);
  return (await act(app, ticket, runId, 'START_GAME')).body;
}

describe('API 身分', () => {
  it('缺票、錯票、給別款遊戲的票都回 401 與原因', async () => {
    const { app } = setup();
    const missing = await call(app, '/api/me');
    assert.deepEqual([missing.status, missing.body.error], [401, '缺少大廳票證']);
    const garbage = await call(app, '/api/me', { ticket: 'garbage' });
    assert.deepEqual([garbage.status, garbage.body.error], [401, '票證格式錯誤']);
    const otherGame = await call(app, '/api/me', { ticket: ticketFor('user-a', '阿明', { aud: 'reversi' }) });
    assert.deepEqual([otherGame.status, otherGame.body.error], [401, '票證不是給這款遊戲的']);
  });

  it('名稱只取票證，請求帶的名稱與帳號不採用', async () => {
    const { app, stores } = setup();
    const ticket = ticketFor('user-a', '阿明');
    const me = await call(app, '/api/me', { ticket });
    assert.equal(me.status, 200);
    assert.deepEqual(me.body, { player: { id: 'user-a', name: '阿明' }, stats: EMPTY, run: null });

    const created = await post(app, '/api/runs', ticket, { name: '冒名', id: 'user-b', account: { id: 'user-b' } });
    assert.deepEqual(created.body.player, { id: 'user-a', name: '阿明' });
    assert.equal(created.body.run.gameState, 'start');
    assert.deepEqual([...stores.keys()], ['user-a']);
  });

  it('B 拿 A 的對局 id 出牌或結束回合都被拒，A 的對局不變', async () => {
    random = seedRandom(9);
    const { app } = setup();
    const a = ticketFor('user-a', '阿明');
    const b = ticketFor('user-b', '小美');
    const aRun = await startRun(app, a);

    const playAsB = await act(app, b, aRun.run.id, 'PLAY_CARD', aRun.run.hand[0].instanceId);
    assert.deepEqual([playAsB.status, playAsB.body.error], [409, '這局已不存在或已被取代']);
    assert.equal((await act(app, b, aRun.run.id, 'END_TURN')).status, 409);

    const after = await call(app, '/api/me', { ticket: a });
    assert.deepEqual(after.body.run, aRun.run);
    assert.deepEqual((await call(app, '/api/me', { ticket: b })).body.stats, EMPTY);
  });
});

describe('API 一次性票證', () => {
  it('同一張票證第二次使用回 401，對局不變', async () => {
    random = seedRandom(3);
    const { app } = setup();
    const ming = ticketFor('user-a', '阿明');
    const started = await startRun(app, ming);
    const once = await ming();
    const first = await act(app, once, started.run.id, 'END_TURN');
    assert.equal(first.status, 200);
    const replay = await act(app, once, started.run.id, 'END_TURN');
    assert.deepEqual([replay.status, replay.body.error], [401, '票證已使用過']);
    const replayRead = await call(app, '/api/me', { ticket: once });
    assert.deepEqual([replayRead.status, replayRead.body.error], [401, '票證已使用過']);
    assert.deepEqual((await call(app, '/api/me', { ticket: ming })).body.run, first.body.run);
  });

  it('被拒的動作也會用掉票證', async () => {
    const { app } = setup();
    const once = await ticketFor('user-a', '阿明')();
    assert.equal((await post(app, '/api/runs/current/actions', once, { type: 'END_TURN' })).status, 409);
    assert.equal((await call(app, '/api/me', { ticket: once })).status, 401);
  });

  it('用過的票證編號只留到過期，過期的會被清掉', async () => {
    const storage = memoryStorage();
    const account = (id, expiresAt) => ({ id: 'user-a', name: '阿明', ticket: { id, expiresAt } });
    const me = () => new Request('http://api.test/api/me');
    await handleAccountRequest(account('old', 100), me(), storage, { now: () => 100_000 });
    await handleAccountRequest(account('new', 1_000), me(), storage, { now: () => 120_000 });
    assert.deepEqual(storage.data.get('usedTickets'), { old: 100, new: 1_000 });
    await handleAccountRequest(account('newest', 2_000), me(), storage, { now: () => 900_000 });
    assert.deepEqual(storage.data.get('usedTickets'), { new: 1_000, newest: 2_000 });
  });

  it('另一位玩家的票證編號不影響自己', async () => {
    const { app } = setup();
    const jti = 'same-jti';
    assert.equal((await call(app, '/api/me', { ticket: ticketFor('user-a', '阿明', { jti }) })).status, 200);
    assert.equal((await call(app, '/api/me', { ticket: ticketFor('user-b', '小美', { jti }) })).status, 200);
  });
});

describe('API 對局', () => {
  it('選角、出牌打到勝利、選獎勵、進第 2 層，戰績一路更新', async () => {
    random = seedRandom(42);
    const { app } = setup();
    const ticket = ticketFor('user-a', '阿明');
    let body = await startRun(app, ticket);
    assert.equal(body.run.gameState, 'combat');
    assert.equal(body.run.drawPile, undefined);
    assert.equal(body.run.piles.deck, 10);

    for (let i = 0; i < 300; i += 1) {
      const action = nextCombatAction(body.run);
      if (!action) break;
      const response = await act(app, ticket, body.run.id, action.type, action.payload);
      assert.equal(response.status, 200);
      body = response.body;
    }
    assert.equal(body.run.gameState, 'victory');
    assert.deepEqual(body.stats, { runs: 1, deaths: 0, combatsWon: 1, bestFloor: 1 });

    const picked = await act(app, ticket, body.run.id, 'CHOOSE_REWARD_CARD', body.run.reward.cardChoices[0]);
    assert.equal(picked.body.run.piles.deck, 11);
    const next = await act(app, ticket, body.run.id, 'CONTINUE_ADVENTURE');
    assert.equal(next.body.run.floor, 2);
    assert.equal(next.body.stats.bestFloor, 2);
  });

  it('不能做的動作回 400，對局不變；前端不能自己觸發敵人行動', async () => {
    random = seedRandom(4);
    const { app } = setup();
    const ticket = ticketFor('user-a', '阿明');
    const started = await startRun(app, ticket);
    const bad = await act(app, ticket, started.run.id, 'PLAY_CARD', 'forged-card');
    assert.deepEqual([bad.status, bad.body.error], [400, '這個動作現在不能做']);
    const enemy = await act(app, ticket, started.run.id, 'ENEMY_ACTION');
    assert.deepEqual([enemy.status, enemy.body.error], [400, '不支援的動作']);
    assert.deepEqual((await call(app, '/api/me', { ticket })).body.run, started.run);
  });

  it('開新局後舊對局 id 失效，戰績保留', async () => {
    const { app } = setup();
    const ticket = ticketFor('user-a', '阿明');
    const first = await startRun(app, ticket);
    const second = await post(app, '/api/runs', ticket, {});
    assert.equal(second.body.run.gameState, 'start');
    assert.equal(second.body.stats.runs, 1);
    const stale = await act(app, ticket, first.run.id, 'END_TURN');
    assert.equal(stale.status, 409);
  });

  it('錯誤輸入：JSON、過大內容、未知路徑、缺 runId', async () => {
    const { app } = setup();
    const ticket = ticketFor('user-a', '阿明');
    const broken = await post(app, '/api/runs', ticket, '{bad');
    assert.deepEqual([broken.status, broken.body.error], [400, '請求內容不是有效的 JSON']);
    assert.equal((await post(app, '/api/runs', ticket, { pad: 'x'.repeat(2000) })).status, 413);
    assert.equal((await call(app, '/api/nope', { ticket })).status, 404);
    assert.equal((await post(app, '/api/runs/current/actions', ticket, { type: 'END_TURN' })).status, 409);
  });
});

describe('CORS', () => {
  it('允許的來源有 CORS 標頭；預檢回 204', async () => {
    const { app } = setup();
    const preflight = await call(app, '/api/me', { method: 'OPTIONS' });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), GAME_ORIGIN);
    assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/);
    const denied = await call(app, '/api/me', {});
    assert.equal(denied.headers.get('access-control-allow-origin'), GAME_ORIGIN);
  });

  it('不在白名單的來源回 403', async () => {
    const { app } = setup();
    const response = await call(app, '/api/me', { ticket: ticketFor('user-a', '阿明'), origin: 'https://evil.test' });
    assert.deepEqual([response.status, response.body.error], [403, '來源網站不在允許清單']);
    assert.equal(response.headers.get('access-control-allow-origin'), null);
  });
});

describe('Worker 轉送', () => {
  it('非 /api/ 路徑回前端靜態檔，不驗票', async () => {
    const assets = mock.fn(async () => new Response('<html></html>'));
    const env = { ASSETS: { fetch: assets }, PLAYERS: { idFromName: () => { throw new Error('不該碰到 Durable Object'); } } };
    const response = await worker.fetch(new Request('https://spire.yanchen.app/index.html'), env);
    assert.equal(response.status, 200);
    assert.equal(assets.mock.calls.length, 1);
  });

  it('/api/ 路徑走驗票，不回靜態檔', async () => {
    const assets = mock.fn(async () => new Response('<html></html>'));
    const env = { ASSETS: { fetch: assets }, LOBBY_ORIGIN: 'https://game.yanchen.app', ALLOWED_ORIGINS: 'https://spire.yanchen.app' };
    const response = await worker.fetch(new Request('https://spire.yanchen.app/api/me'), env);
    assert.equal(response.status, 401);
    assert.equal(assets.mock.calls.length, 0);
  });

  it('只轉送驗證過的帳號，用戶端自帶的帳號標頭不會傳到 Durable Object', async () => {
    const fetch = mock.fn(async () => new Response('{}'));
    const idFromName = mock.fn((name) => `id:${name}`);
    const env = { PLAYERS: { idFromName, get: () => ({ fetch }) } };
    const request = new Request('http://api.test/api/runs', {
      method: 'POST',
      headers: { 'x-lobby-account': encodeAccount({ id: 'user-b', name: '冒名' }), authorization: 'Bearer secret', cookie: 'a=b' },
      body: JSON.stringify({}),
    });
    const verified = { id: 'user-a', name: '阿明', ticket: { id: 'jti-1', expiresAt: 2_000_000_000 } };
    await forwardToPlayer(env, verified, request);

    assert.equal(idFromName.mock.calls[0].arguments[0], 'user-a');
    const forwarded = fetch.mock.calls[0].arguments[0];
    assert.deepEqual(decodeAccount(forwarded.headers.get('x-lobby-account')), verified);
    assert.equal(forwarded.headers.get('authorization'), null);
    assert.equal(forwarded.headers.get('cookie'), null);
  });

  it('Durable Object 以轉送的帳號（含中文暱稱）存取自己的資料', async () => {
    const storage = memoryStorage();
    const store = new PlayerStore({ storage });
    const forwarded = (jti) => new Request('http://api.test/api/me', {
      headers: { 'x-lobby-account': encodeAccount({ id: 'user-a', name: '阿明', ticket: { id: jti, expiresAt: 2_000_000_000 } }) },
    });
    const body = await (await store.fetch(forwarded('jti-1'))).json();
    assert.deepEqual(body.player, { id: 'user-a', name: '阿明' });
    assert.deepEqual(body.stats, EMPTY);
    assert.deepEqual(storage.data.get('record').account, { id: 'user-a', name: '阿明' });
    assert.equal((await store.fetch(forwarded('jti-1'))).status, 401);
  });
});
