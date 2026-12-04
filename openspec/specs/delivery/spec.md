# delivery Specification

## Purpose

定義這個專案的建置方式與部署現況，說明哪些操作會對外發佈，並列出目前無法建置與無法連線的原因或現象。

## Requirements

### Requirement: 建置
系統 SHALL 在使用 TypeScript 4.9.5 時完成正式版建置。

#### Scenario: 指定 TypeScript 版本（DELIVERY-1）
- **WHEN** 安裝相依套件與 TypeScript 4.9.5 後執行 `CI=false npm run build`
- **THEN** 產生 `build/`

### Requirement: 發佈觸發
系統 SHALL 在 push 到 `main`、手動執行部署流程或執行 `npm run deploy` 時發佈到 `gh-pages`。

#### Scenario: 發佈設定（DELIVERY-2）
- **WHEN** 檢查 `.github/workflows/deploy.yml` 與 `package.json`
- **THEN** 上述三種操作都設定為發佈到 `gh-pages`

### Requirement: 缺口：全新安裝無法建置
系統目前 SHALL 在沒有鎖檔的全新安裝中取得不相容的 TypeScript 版本。

#### Scenario: 照部署流程安裝（DELIVERY-G1）
- **WHEN** 在乾淨目錄執行 `npm install` 與 `CI=false npm run build`
- **THEN** 安裝到 TypeScript 7.0.2，建置失敗

### Requirement: 缺口：線上網址無法使用
系統目前 SHALL 沒有可用的公開網址。

#### Scenario: 開啟 README 的網址（DELIVERY-G2）
- **WHEN** 開啟 `https://yanchen184.github.io/react-slay-the-spire/`
- **THEN** 回應 404

## Evidence and limits

| 條件 | 證據 | 狀態 |
|---|---|---|
| DELIVERY-1 | 本機 Node 24 建置 | ✅ 通過 |
| DELIVERY-2 | 讀設定檔，沒有執行 | ✅ 設定相符 |
| DELIVERY-G1 | 副本重現；只把 TypeScript 換成 4.9.5 就能建置 | ❌ 缺口已重現 |
| DELIVERY-G2 | HTTP 請求；GitHub Pages API 也回 404 | ❌ 缺口已重現 |
