# 殺戮尖塔接遊戲王大廳帳號

用遊戲王大廳帳號玩殺戮尖塔：對局與戰績由服務端決定並保存，名稱固定為大廳暱稱。原本不登入的本機模式保留，仍是預設。

```
遊戲頁 ──(大廳 SDK)──> 大廳 /api/ticket?aud=spire ──> 5 分鐘 ES256 票證
遊戲頁 ──Bearer 票證──> spire-api Worker ──(JWKS 驗票)──> PlayerStore（每帳號一個 Durable Object）──> src/game/reducer.js
```

## 東西放哪

| 位置 | 內容 |
|---|---|
| `src/lobby/lobbyClient.js` | 載入大廳 SDK、取票、呼叫 spire API、錯誤訊息 |
| `src/lobby/GameShell.js` | 「本機遊玩／大廳帳號」切換（網址 `#lobby`） |
| `src/contexts/LobbyGameProvider.js` | 大廳模式的狀態：登入、對局、戰績；遊戲動作改送服務端 |
| `src/lobby/LobbyAccountBar.js` | 帳號列：登入按鈕、唯讀名稱、戰績、錯誤與重試、登出 |
| `server/src/lobbyTicket.js` | 驗票：簽章、`aud`、`iss`、期限、帳號格式 |
| `server/src/run.js` | 用同一份 `src/game/reducer.js` 推進對局、只接受白名單動作、記戰績 |
| `server/src/api.js` | 路由、來源白名單、CORS、請求大小上限 |
| `server/src/worker.js` | Cloudflare Worker 入口與 `PlayerStore` |
| `server/dev/localServer.mjs` | 本機跑同一份程式，資料放記憶體 |
| `server/test/` | 服務端單元測試（`npm run test:server`） |
| `tests/lobby/` | 測試用大廳、三台伺服器的 Playwright 設定、端對端實測 |

## API

全部要帶 `Authorization: Bearer <票證>`；回應都是 `{ player, stats, run }`。`run` 只給牌堆張數（`piles`），不給抽牌堆順序。

| 方法與路徑 | 內容 | 說明 |
|---|---|---|
| `GET /api/me` | — | 讀帳號、戰績、目前對局 |
| `POST /api/runs` | — | 開新局（回到選角） |
| `POST /api/runs/current/actions` | `{ runId, type, payload }` | 送一個動作 |

接受的 `type`：`SELECT_CHARACTER`（只在選角）、`START_GAME`、`PLAY_CARD`（`payload` 是手牌的 `instanceId`）、`END_TURN`（服務端接著跑敵人行動與下一回合）、`CHOOSE_REWARD_CARD`、`CONTINUE_ADVENTURE`。

| 狀態碼 | 何時 |
|---|---|
| 401 | 沒帶票、格式不符、簽章無效、找不到金鑰、過期、`aud` 不是 `spire`、`iss` 不符 |
| 403 | 瀏覽器來源不在 `ALLOWED_ORIGINS` |
| 409 | `runId` 不是自己目前這局（「這局已不存在或已被取代」） |
| 400 | 不在白名單的動作（「不支援的動作」）、現在不能做的動作（「這個動作現在不能做」）、JSON 錯誤 |
| 413 | 請求內容超過 1024 bytes |

戰績：開始冒險時「冒險」加一，打贏一場「勝場」加一，陣亡時「陣亡」加一，「最高層」取最大樓層。

## 設定對照

| 名稱 | 位置 | 本機實測 | 正式 |
|---|---|---|---|
| `REACT_APP_LOBBY_ORIGIN` | 前端建置環境變數 | `http://localhost:8799` | `https://game.yanchen.app` |
| `REACT_APP_SPIRE_API` | 前端建置環境變數 | `http://localhost:8794` | 尚未部署，見部署缺口 |
| `LOBBY_ORIGIN` | `server/wrangler.toml` `[vars]` | `http://localhost:8799` | `https://game.yanchen.app` |
| `ALLOWED_ORIGINS` | `server/wrangler.toml` `[vars]`，逗號分隔 | `http://localhost:3175` | `https://yanchen184.github.io` |

沒設 `REACT_APP_SPIRE_API` 時不顯示模式切換，畫面與原本相同；`REACT_APP_LOBBY_ORIGIN` 沒設時用 `https://game.yanchen.app`。

## 本機實測

1. `npm ci`
2. `npx playwright install chromium`
3. `npm run test:lobby`

會同時開三台：測試大廳 8799（`tests/lobby/fakeLobby.mjs`，讀 `C:/Users/user/workspace/game-lobby/public` 的登入頁與 SDK，可用 `LOBBY_PUBLIC` 改）、spire API 8794、遊戲頁 3175。截圖與 `roundtrip.json` 寫到 `docs/screenshots/lobby-sso/`。測試大廳只在本機，不連正式大廳。

## 部署缺口

- `spire-api` Worker 未部署，只跑過 `wrangler deploy --dry-run`。
- 正式建置要設 `REACT_APP_SPIRE_API`；GitHub Pages 部署流程目前沒有這個變數，所以上線後仍只有本機模式。
- 大廳的遊戲清單要加 `spire`，大廳才會簽 `aud=spire` 的票。
- 遊戲頁在 `yanchen184.github.io`；大廳 SDK 是否允許這個來源取票，未驗。若改放 `*.yanchen.app`，要同步改 `ALLOWED_ORIGINS`。
- 登出後，已發出的票證在 5 分鐘期限內仍有效（無撤銷清單）。

## 未驗

- 真的大廳（game.yanchen.app）與 Cloudflare 上的 Worker、Durable Object。
- 過期票證只有單元測試，端對端沒有等 5 分鐘。
- `npm run test:lobby` 需要本機的大廳登入頁與 SDK，沒有放進 PR 的 CI。
