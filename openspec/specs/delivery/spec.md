# delivery Specification

## Purpose

定義這個專案的建置方式與部署現況，說明哪些操作會對外發佈，並列出目前無法建置與無法連線的原因或現象。

## Requirements

### Requirement: 建置
系統 SHALL 以提交的 `package-lock.json` 安裝固定版本，用 Vite 建置正式版到 `build/`，用 Vitest 跑前端測試；安裝後 `npm audit` SHALL 沒有任何弱點。

#### Scenario: 乾淨安裝後建置（DELIVERY-1）
- **WHEN** 在沒有 `node_modules` 的目錄執行 `npm ci` 與 `npm run build`
- **THEN** 產生 `build/index.html` 與 `build/assets/`

#### Scenario: 依賴弱點（DELIVERY-7）
- **WHEN** `npm ci` 後執行 `npm audit`
- **THEN** 回報 0 個弱點

### Requirement: PR 檢查
系統 SHALL 在每個 pull request 執行乾淨安裝、測試與建置，且不發佈。

#### Scenario: CI 設定（DELIVERY-3）
- **WHEN** 檢查 `.github/workflows/ci.yml`
- **THEN** 觸發條件是 `pull_request` 與手動執行，以 Node 22 依序執行 `npm ci`、`npm test`、`npm run test:server`、`npm run build`，權限只有讀取

### Requirement: 發佈觸發
系統 SHALL 以 Cloudflare Worker `spire` 發佈前端靜態檔與服務端 API，網域為 `spire.yanchen.app`。執行 `npm run deploy` 時建置後部署；push 到 `main` 或手動執行部署流程時，測試與建置通過且 repo 有 `CLOUDFLARE_API_TOKEN` secret 才部署，沒有 secret 時只建置並留下警告。

#### Scenario: 發佈設定（DELIVERY-2）
- **WHEN** 檢查 `.github/workflows/deploy.yml`、`package.json` 與 `server/wrangler.toml`
- **THEN** 部署流程依序執行 `npm ci`、`npm test`、`npm run test:server`、`npm run build`，再在 `server/` 執行 `wrangler deploy`
- **AND** `server/wrangler.toml` 的靜態檔目錄是 `../build`，`/api/*` 與 `/media/*` 先進 Worker，自訂網域是 `spire.yanchen.app`

#### Scenario: 靜態檔與 API 分流（DELIVERY-4）
- **WHEN** 請求路徑不是 `/api/` 開頭
- **THEN** Worker 回靜態檔，不驗票；`/api/` 開頭的請求走驗票

#### Scenario: 影片支援 Range（DELIVERY-6）
- **WHEN** 對 `/media/` 底下的檔案送單段 `Range: bytes=…` 請求
- **THEN** 回 206、`Content-Range` 與該段內容；起點超出檔長回 416；多段或格式不合回 200 全檔
- **AND** `/media/` 的回應都帶 `Accept-Ranges: bytes`

### Requirement: 公開網址
系統 SHALL 在 `https://spire.yanchen.app/` 提供遊戲頁。

#### Scenario: 開啟網址（DELIVERY-5）
- **WHEN** 開啟 `https://spire.yanchen.app/`
- **THEN** 回應 200 並顯示遊戲頁

## Evidence and limits

| 條件 | 證據 | 狀態 |
|---|---|---|
| DELIVERY-1 | 本機 Node 24：刪除 `node_modules` 後 `npm ci`、`npm run build` | ✅ 通過 |
| DELIVERY-7 | 2026-12-09 本機 `npm audit`：found 0 vulnerabilities（react-scripts 5 已移除，改用 Vite 8、Vitest 5） | ✅ 通過 |
| DELIVERY-2 | 讀設定檔 | ✅ 設定相符 |
| DELIVERY-3 | PR 上的 GitHub Actions 執行結果 | 見 PR checks |
| DELIVERY-4 | `server/test/api.test.js`「非 /api/ 路徑回前端靜態檔」「/api/ 路徑走驗票」 | ✅ 通過 |
| DELIVERY-6 | `server/test/range.test.js`；2026-12-08 正式環境 `curl -H "Range: bytes=0-1" https://spire.yanchen.app/media/spire-promo.mp4` 回 206、`Content-Range: bytes 0-1/2638538` | ✅ 通過 |
| DELIVERY-5 | 2026-12-07 正式環境：`curl https://spire.yanchen.app/` 回 200；`tests/lobby/prod-verify.mjs` 桌機與手機打完一局 | ✅ 通過 |
| 限制 | repo 沒有 `CLOUDFLARE_API_TOKEN` secret 時，GitHub Actions 只建置不部署，要在本機 `npm run deploy` | — |
