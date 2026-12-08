/**
 * Cloudflare Worker 入口：/api/ 驗票後把請求交給該大廳帳號專屬的 Durable Object，其他路徑回前端靜態檔。
 * 轉給 Durable Object 的是新建的請求，只帶驗證過的帳號與票證編號，不帶用戶端的任何標頭。
 */
import { createApp, handleAccountRequest } from './api.js';
import { createLobbyVerifier } from './lobbyTicket.js';
import { withRange } from './range.js';

const ACCOUNT_HEADER = 'x-lobby-account';

let cached = null;

function appFor(env) {
  const key = `${env.LOBBY_ORIGIN}|${env.ALLOWED_ORIGINS}`;
  if (cached?.key === key) return cached.app;
  const verify = createLobbyVerifier({ origin: env.LOBBY_ORIGIN });
  const allowedOrigins = String(env.ALLOWED_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  const app = createApp({ verify, allowedOrigins, dispatch: (account, request) => forwardToPlayer(env, account, request) });
  cached = { key, app };
  return app;
}

export const encodeAccount = (account) =>
  encodeURIComponent(JSON.stringify({ id: account.id, name: account.name, ticket: account.ticket }));
export const decodeAccount = (value) => JSON.parse(decodeURIComponent(value));

export async function forwardToPlayer(env, account, request) {
  const stub = env.PLAYERS.get(env.PLAYERS.idFromName(account.id));
  // 標頭只能放 Latin-1，暱稱可能是中文，所以編碼後再放
  const headers = new Headers({ [ACCOUNT_HEADER]: encodeAccount(account) });
  const init = { method: request.method, headers };
  if (request.method !== 'GET' && request.method !== 'HEAD') init.body = await request.text();
  return stub.fetch(new Request(request.url, init));
}

/** 前端靜態檔與 API 同一個 Worker：只有 /api/ 走驗票，/media/ 的影片補上 Range 支援，其他交給靜態檔。 */
export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/media/')) return withRange(request, await env.ASSETS.fetch(request));
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    return appFor(env)(request);
  },
};

/** 每個大廳帳號一個實例；Durable Object 依序處理同一實例的請求，對局與戰績不會互相覆蓋。 */
export class PlayerStore {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    const account = decodeAccount(request.headers.get(ACCOUNT_HEADER));
    return handleAccountRequest(account, request, this.state.storage);
  }
}
