/**
 * 大廳帳號實測的位置：大廳 worker（game-lobby repo，wrangler dev 本機模式）、本機服務端（server/dev/localServer.mjs）、遊戲頁。
 * 大廳跑在 localhost 時，localhost 的任何埠都視為已登記的遊戲來源；cookie 不帶 Domain，遊戲頁與大廳都在 localhost 才帶得到。
 * 大廳 repo 位置用 LOBBY_REPO 覆寫，大廳埠用 LOBBY_PORT 覆寫。
 */
export const LOBBY_PORT = Number(process.env.LOBBY_PORT) || 8799;
export const LOBBY_ORIGIN = `http://localhost:${LOBBY_PORT}`;
export const LOBBY_REPO = process.env.LOBBY_REPO || 'C:/Users/user/workspace/game-lobby';
export const LOBBY_STATE = 'node_modules/.cache/lobby-ui/lobby-state';
export const API_PORT = 8794;
export const API_ORIGIN = `http://localhost:${API_PORT}`;
export const GAME_PORT = 3175;
export const GAME_ORIGIN = `http://localhost:${GAME_PORT}`;
export const GAME_BASE = `${GAME_ORIGIN}/react-slay-the-spire/`;
export const SCREENSHOT_DIR = 'docs/screenshots/lobby-sso';
