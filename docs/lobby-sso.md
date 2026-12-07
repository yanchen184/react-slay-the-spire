# 殺戮尖塔接遊戲王大廳帳號

用遊戲王大廳帳號玩殺戮尖塔：對局與戰績由服務端決定並保存，名稱固定為大廳暱稱。原本不登入的本機模式保留（網址 `#local`）。

```
遊戲頁 ──(大廳 SDK)──> 大廳 /api/ticket?aud=spire ──> 5 分鐘 ES256 票證
遊戲頁 ──Bearer 票證──> spire Worker（/api/*） ──(JWKS 驗票)──> PlayerStore（每帳號一個 Durable Object）──> src/game/reducer.js
```

## 東西放哪

| 位置 | 內容 |
|---|---|
| `src/lobby/lobbyClient.js` | 載入大廳 SDK、取票、呼叫 spire API、錯誤訊息 |
| `src/lobby/GameShell.js` | 「本機遊玩／大廳帳號」切換（預設大廳帳號，網址 `#local` 為本機遊玩） |
| `src/contexts/LobbyGameProvider.js` | 大廳模式的狀態：登入、對局、戰績；遊戲動作改送服務端 |
| `src/lobby/LobbyAccountBar.js` | 帳號列：登入按鈕、唯讀名稱、戰績、錯誤與重試、登出 |
| `server/src/lobbyTicket.js` | 驗票：簽章、`aud`、`iss`、期限、帳號格式、`jti` 格式 |
| `server/src/run.js` | 用同一份 `src/game/reducer.js` 推進對局、只接受白名單動作、記戰績 |
| `server/src/api.js` | 路由、來源白名單、CORS、請求大小上限、已用過的票證編號 |
| `server/src/worker.js` | Cloudflare Worker 入口與 `PlayerStore` |
| `server/dev/localServer.mjs` | 本機跑同一份程式，資料放記憶體 |
| `server/test/` | 服務端單元測試（`npm run test:server`） |
| `tests/lobby/` | 大廳 worker、spire API、遊戲頁三台伺服器的 Playwright 設定與端對端實測 |

## API

全部要帶 `Authorization: Bearer <票證>`，每張票證只能用一次（依 `jti`，每個帳號各自記錄到票證期限後 30 秒），所以每個請求都要向大廳拿新票；回應都是 `{ player, stats, run }`。`run` 只給牌堆張數（`piles`），不給抽牌堆順序。

| 方法與路徑 | 內容 | 說明 |
|---|---|---|
| `GET /api/me` | — | 讀帳號、戰績、目前對局 |
| `POST /api/runs` | — | 開新局（回到選角） |
| `POST /api/runs/current/actions` | `{ runId, type, payload }` | 送一個動作 |

接受的 `type`：`SELECT_CHARACTER`（只在選角）、`START_GAME`、`PLAY_CARD`（`payload` 是手牌的 `instanceId`）、`END_TURN`（服務端接著跑敵人行動與下一回合）、`CHOOSE_REWARD_CARD`、`CONTINUE_ADVENTURE`。

| 狀態碼 | 何時 |
|---|---|
| 401 | 沒帶票、格式不符、簽章無效、找不到金鑰、過期、`aud` 不是 `spire`、`iss` 不符、缺 `jti`、票證已使用過 |
| 403 | 瀏覽器來源不在 `ALLOWED_ORIGINS` |
| 409 | `runId` 不是自己目前這局（「這局已不存在或已被取代」） |
| 400 | 不在白名單的動作（「不支援的動作」）、現在不能做的動作（「這個動作現在不能做」）、JSON 錯誤 |
| 413 | 請求內容超過 1024 bytes |

戰績：開始冒險時「冒險」加一，打贏一場「勝場」加一，陣亡時「陣亡」加一，「最高層」取最大樓層。

## 設定對照

| 名稱 | 位置 | 本機實測 | 正式 |
|---|---|---|---|
| `REACT_APP_LOBBY_ORIGIN` | 前端建置環境變數 | `http://localhost:8799` | `https://game.yanchen.app` |
| `REACT_APP_SPIRE_API` | 前端建置環境變數 | `http://localhost:8794` | `https://spire.yanchen.app`（`.env.production`） |
| `LOBBY_ORIGIN` | `server/wrangler.toml` `[vars]` | `http://localhost:8799` | `https://game.yanchen.app` |
| `ALLOWED_ORIGINS` | `server/wrangler.toml` `[vars]`，逗號分隔 | `http://localhost:3175` | `https://spire.yanchen.app` |

沒設 `REACT_APP_SPIRE_API` 時不顯示模式切換，畫面與原本相同；`REACT_APP_LOBBY_ORIGIN` 沒設時用 `https://game.yanchen.app`。

## 本機實測

1. `npm ci`
2. `npx playwright install chromium`
3. `npm run test:lobby`

會同時開三台：大廳 8799（game-lobby repo 的 worker，`wrangler dev --local`，repo 位置預設 `C:/Users/user/workspace/game-lobby`，用 `LOBBY_REPO` 改；資料放 `node_modules/.cache/lobby-ui/lobby-state`，每次執行前清空）、spire API 8794、遊戲頁 3175。大廳 repo 要先 `npm ci`。跑桌機（1280×900）與手機（390×844）兩個 project，截圖與 `roundtrip.json` 寫到 `docs/screenshots/lobby-sso/desktop/`、`docs/screenshots/lobby-sso/mobile/`。不連正式大廳。

大廳跑在 localhost 時把 `http://localhost:*` 都當成已登記的遊戲來源，登入後只導回大廳同源或已登記的 https 遊戲來源，所以實測登入後停在大廳首頁，再回到遊戲頁。

## 部署

| 項目 | 內容 |
|---|---|
| 網址 | https://spire.yanchen.app/（預設大廳帳號模式；本機遊玩 `#local`） |
| Worker | `spire`（`server/wrangler.toml`），自訂網域 spire.yanchen.app；`/api/*` 走驗票，其他路徑回 `build/` 靜態檔 |
| 前端變數 | `.env.production` 的 `REACT_APP_SPIRE_API=https://spire.yanchen.app` |
| 大廳登記 | game-lobby `src/games.json` 的 `spire`：`status` 為 `live`，`url` 為 `https://spire.yanchen.app/`，`origins` 為 `https://spire.yanchen.app` |
| 正式實測 | `node tests/lobby/prod-verify.mjs <截圖目錄> desktop [card]`（手機改 `mobile`）：大廳註冊 → 進遊戲 → 打完一局 → 登出；`card` 從大廳卡片點進；設 `SPIRE_PROD_EMAIL` 改登入既有帳號（大廳每個來源一小時最多註冊 10 次） |
| 部署指令 | `npm run deploy`（建置後在 `server/` 跑 `wrangler deploy`） |

遊戲頁放在 `*.yanchen.app`，是因為大廳 session cookie 是 `SameSite=Lax; Domain=.yanchen.app`，只有同站的請求帶得到。

- 登出後，未用過的票證在 5 分鐘期限內仍有效（無撤銷清單）。

## 未驗

- 正式環境只跑 happy path（`tests/lobby/prod-verify.mjs`）；錯票、防作弊、跨帳號只在本機端對端驗過。2026-12-07 正式實測桌機 1440、手機 390：大廳註冊、身分、打贏第 1 層、第 2 層陣亡、戰績重新整理後保留、登出後 session 為 null。2026-12-08 以既有帳號重跑卡片進入與直接開網址兩條路徑，桌機、手機共 4 趟皆通過，同帳號戰績每趟加 1。
- 正式實測每次都註冊新帳號，大廳沒有刪帳號的 API，帳號會留在正式大廳。
- 過期票證只有單元測試，端對端沒有等 5 分鐘。
- `npm run test:lobby` 需要本機的 game-lobby repo，沒有放進 PR 的 CI。
