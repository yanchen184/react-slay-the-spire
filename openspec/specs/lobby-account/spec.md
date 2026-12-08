# lobby-account Specification

## Purpose

用遊戲王大廳帳號玩殺戮尖塔：對局與戰績由 `spire` Worker 的服務端決定並保存，名稱固定為大廳暱稱。本機模式不受影響。設定與部署缺口見 `docs/lobby-sso.md`。

## Requirements

### Requirement: 只在設定服務端時出現
前端 SHALL 只在建置時設定 `REACT_APP_SPIRE_API` 時顯示「本機遊玩／大廳帳號」切換，有設定時預設為大廳帳號，網址 `#local` 為本機遊玩。

#### Scenario: 未設定服務端
- **WHEN** 建置時沒有 `REACT_APP_SPIRE_API`
- **THEN** 只有本機遊玩，沒有模式切換

#### Scenario: 預設大廳帳號、`#local` 為本機模式（LOBBY-1）
- **WHEN** 有設定服務端，開啟網站根目錄（大廳卡片的網址）
- **THEN** 進入大廳帳號模式；網址為 `#local` 時顯示原本的選角畫面，不連大廳

### Requirement: 登入與名稱
大廳帳號模式 SHALL 透過大廳 SDK 取得登入狀態；未登入時只顯示登入按鈕並導向大廳登入。登入後玩家名稱 SHALL 唯讀且來自大廳。

#### Scenario: 未登入（LOBBY-2）
- **WHEN** 未登入大廳時切到大廳帳號
- **THEN** 顯示「登入遊戲王大廳」按鈕，不顯示遊戲

#### Scenario: 登入後（LOBBY-3）
- **WHEN** 在大廳註冊或登入後回到大廳帳號模式
- **THEN** 名稱欄顯示大廳暱稱且唯讀，並顯示冒險、勝場、陣亡、最高層

### Requirement: 服務端驗票
服務端 SHALL 對每個請求驗證大廳票證的 ES256 簽章、簽發者、`aud=spire`、期限與票證編號（`jti`），帳號與名稱只取自票證。每張票證 SHALL 只能用一次：同一帳號已用過的 `jti` 再送來回 401「票證已使用過」，已用過的編號保存到票證期限後 30 秒。帶了不在白名單的瀏覽器來源 SHALL 回 403。前端 SHALL 每次呼叫服務端都向大廳拿新票證。

#### Scenario: 錯票（LOBBY-7）
- **WHEN** 沒帶票、亂碼、竄改簽章、竄改帳號、其他遊戲（`aud=reversi`）或未知金鑰
- **THEN** 回 401 與對應原因，不讀寫任何帳號資料

#### Scenario: 重送同一張票（LOBBY-10）
- **WHEN** 同一張票證第二次送到服務端，或票證沒有 `jti`
- **THEN** 回 401，對局不變；第一次使用即使動作被拒也算用過

#### Scenario: 畫面上的錯票（LOBBY-8）
- **WHEN** 前端送出的票被竄改
- **THEN** 顯示「票證簽章無效」與「重試」，不顯示登入按鈕；重試後恢復登入

#### Scenario: 冒名
- **WHEN** 開新局的請求內容帶了別人的名稱
- **THEN** 服務端忽略它，名稱仍是票證上的暱稱

### Requirement: 帳號隔離
每個大廳帳號 SHALL 有自己的對局與戰績；拿別人的 `runId` 送動作 SHALL 回 409，且不影響對方。

#### Scenario: 用別人的對局（LOBBY-4）
- **WHEN** 帳號 B 用帳號 A 目前對局的 `runId` 結束回合
- **THEN** 回 409「這局已不存在或已被取代」，A 的對局不變

### Requirement: 對局由服務端推進
服務端 SHALL 只接受選角、開始冒險、出牌、結束回合、選獎勵卡、繼續冒險六種動作，出牌只收手牌的 `instanceId`，敵人行動由服務端在結束回合時執行。重新整理或重新登入 SHALL 回到同一局。

#### Scenario: 重新整理（LOBBY-5）
- **WHEN** 開始冒險並出一張牌後重新整理
- **THEN** 回到同一局，手牌、能量與敵人生命值不變

#### Scenario: 作弊動作
- **WHEN** 送 `ENEMY_ACTION`、出牌時送整張卡片內容，或送不在手牌的 `instanceId`
- **THEN** 回 400，對局不變

#### Scenario: 完整一局（LOBBY-6）
- **WHEN** 在畫面上打贏第 1 層、選一張獎勵卡、進入第 2 層後一直結束回合直到陣亡
- **THEN** 牌組多一張，顯示「遊戲結束」，戰績為冒險 1、勝場 1、陣亡 1、最高層 2；之後再送動作回 400；按「重新開始」換成新的一局

### Requirement: 登出
登出 SHALL 清除大廳登入狀態並回到未登入畫面；重新登入後戰績與對局仍在。

#### Scenario: 登出（LOBBY-9）
- **WHEN** 按「登出」
- **THEN** 回到未登入畫面，重新整理仍未登入，大廳不再簽新票

#### Scenario: 重新登入
- **WHEN** 登出後再用同帳號登入
- **THEN** 戰績與目前對局和登出前相同

### Requirement: 請求限制
服務端 SHALL 拒絕超過 1024 bytes 的請求內容（413）與不是 JSON 的內容（400）。

#### Scenario: 請求太大
- **WHEN** 請求內容超過 1024 bytes
- **THEN** 回 413「請求內容太大」

## Evidence and limits

| 項目 | 證據 |
|---|---|
| 驗票、隔離、動作白名單、戰績、CORS、請求限制 | `server/test/*.test.js`，`npm run test:server` |
| 畫面行為（模式切換、登入、名稱唯讀、送 `instanceId`、409、錯票、登出） | `src/__tests__/lobby.test.js` |
| LOBBY-1 到 LOBBY-10 端對端 | `tests/lobby/roundtrip.ui.mjs`，`npm run test:lobby`，大廳用 game-lobby repo 的 worker（wrangler dev 本機模式，ad2d1fa 實測）；桌機 1280×900 與手機 390×844 截圖與 `roundtrip.json` 在 `docs/screenshots/lobby-sso/{desktop,mobile}/` |
| Worker 可打包 | `wrangler deploy --dry-run`，綁定 `PLAYERS` Durable Object |
| 正式環境 | `node tests/lobby/prod-verify.mjs <dir> desktop\|mobile`（2026-12-08，桌機 1440×900 與手機 390×844 各一輪，皆 ok、無頁面錯誤）：大廳既有帳號登入→ https://spire.yanchen.app/ 顯示大廳暱稱→第 1 層勝利→選卡→第 2 層失敗→戰績在重新整理後不變→回大廳→登出後 `/api/session` 的 user 為 null |
| 未驗 | 過期票證只有單元測試；登出後未用過的票在 5 分鐘內仍有效 |
