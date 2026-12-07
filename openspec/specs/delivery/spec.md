# delivery Specification

## Purpose

定義這個專案的建置方式與部署現況，說明哪些操作會對外發佈，並列出目前無法建置與無法連線的原因或現象。

## Requirements

### Requirement: 建置
系統 SHALL 以提交的 `package-lock.json` 安裝固定版本（含 TypeScript 4.9.5），並在建置警告視為錯誤時完成正式版建置。

#### Scenario: 乾淨安裝後建置（DELIVERY-1）
- **WHEN** 在沒有 `node_modules` 的目錄執行 `npm ci` 與 `CI=true npm run build`
- **THEN** 安裝到 TypeScript 4.9.5，產生 `build/`，沒有警告

### Requirement: PR 檢查
系統 SHALL 在每個 pull request 執行乾淨安裝、測試與建置，且不發佈。

#### Scenario: CI 設定（DELIVERY-3）
- **WHEN** 檢查 `.github/workflows/ci.yml`
- **THEN** 觸發條件是 `pull_request` 與手動執行，以 Node 22 依序執行 `npm ci`、`npm test`、`npm run test:server`、`npm run build`，權限只有讀取

### Requirement: 發佈觸發
系統 SHALL 在 push 到 `main`、手動執行部署流程或執行 `npm run deploy` 時發佈到 `gh-pages`；部署流程在測試通過後才建置與發佈。

#### Scenario: 發佈設定（DELIVERY-2）
- **WHEN** 檢查 `.github/workflows/deploy.yml` 與 `package.json`
- **THEN** 上述三種操作都設定為發佈到 `gh-pages`
- **AND** 部署流程依序執行 `npm ci`、`npm test`、`npm run build`

### Requirement: 缺口：線上網址無法使用
系統目前 SHALL 沒有可用的公開網址。

#### Scenario: 開啟 README 的網址（DELIVERY-G2）
- **WHEN** 開啟 `https://yanchen184.github.io/react-slay-the-spire/`
- **THEN** 回應 404

## Evidence and limits

| 條件 | 證據 | 狀態 |
|---|---|---|
| DELIVERY-1 | 本機 Node 24：刪除 `node_modules` 後 `npm ci`、`CI=true npm run build` | ✅ 通過 |
| DELIVERY-2 | 讀設定檔，沒有執行 | ✅ 設定相符 |
| DELIVERY-3 | PR 上的 GitHub Actions 執行結果 | 見 PR checks |
| DELIVERY-G2 | HTTP 請求；GitHub Pages API 也回 404 | ❌ 缺口已重現 |
