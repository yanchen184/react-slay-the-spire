# 殺戮尖塔現況基線

程式基準 `f5165df`，驗證日期 2026-12-05。產品程式碼沒有修改。

**查過的位置都沒有可用的線上版。本機可以玩完一場戰鬥，但沒有後續關卡；失敗後立刻重新開始，可能整頁空白。**

## 來源與部署

| 項目 | 結果 |
|---|---|
| 歸屬 | `yanchen184/react-slay-the-spire`，尊上帳號下的私有 repo |
| 線上網址 | `https://yanchen184.github.io/react-slay-the-spire/` 回 404，GitHub Pages API 也回 404 |
| 最後部署紀錄 | 2025-04-07，`gh-pages` 的 `07b6ea5`，訊息標示來自 `f5165df` |
| 部署內容 | source map 裡的 18 個原始檔與 `f5165df` 完全相同 |
| 後端與資料庫 | 沒有 |

其他查過的位置：

- 404：`html.yanchen.app` 的 `/slay-the-spire/`、`/react-slay-the-spire/`、`/spire/`、`/sts/`，以及 `react-slay-the-spire` 的 `vercel.app`、`netlify.app`、`web.app`、`firebaseapp.com`。
- 連不上：`react-slay-the-spire.pages.dev`，以及 `yanchen.app` 的 `spire`、`slay-the-spire`、`sts` 子網域。

無法確認：是否另有未列出的部署位置；Actions 沒有任何執行紀錄的原因。

## 規則與版本差異

原作是 Mega Crit 的 Slay the Spire（[Steam](https://store.steampowered.com/app/646570/)，2019 年）。沒有找到官方規則文件，以下對照[社群 wiki](https://slay-the-spire.fandom.com/)：

| 項目 | 原作 | 本專案 |
|---|---|---|
| 格擋 | 通常在自己回合開始時移除 | 一直累積 |
| 易傷／虛弱 | 多受 50%／少造成 25% 攻擊傷害 | 沒有效果 |
| 沉默獵手起始牌 | 12 張 | 11 張，少一張 Survivor |
| 守護者血量 | 240 | 220 |
| 蝨虫血量 | 10～17 | 44 |
| 角色 | 四個，各有起始遺物 | 三個，沒有遺物 |

顎蟲、邪教徒、哥布林頭目、Lagavulin、六火亡靈與史萊姆王的血量在原作範圍內。

本專案也沒有地圖、商店、藥水與牌組成長。README 寫可以獲得新卡牌，實際上沒有。

| 版本 | 狀態 |
|---|---|
| 本專案 v0.2.0 | 目前 `main`，也是最後部署的版本 |
| 本專案 v0.1.0 | README 有記載，沒有另外測試 |
| [Slay the Spire 2](https://store.steampowered.com/app/2868840/)（2026 年） | 晚於本專案；規則差異沒有比對 |

以名稱篩選尊上帳號下的 repo，只找到這一個殺戮尖塔。

其他文件問題：README 寫 MIT，但沒有 LICENSE；列出的 `/utils` 不存在；`index.html` 與 `manifest.json` 引用的圖示檔不在 repo。

## 驗證結果

| 檢查 | 結果 |
|---|---|
| OpenSpec 嚴格驗證 | ✅ 3 份通過 |
| 自動測試 | ✅ 23 條通過，其中 10 條重現缺口 |
| 建置，指定 TypeScript 4.9.5 | ✅ 成功，有一個未使用變數的警告 |
| 建置，照部署流程全新安裝 | ❌ 取得 TypeScript 7.0.2，建置失敗 |
| Chrome：三個角色各玩一場 | ✅ 兩勝一敗，都有結算 |
| Chrome：失敗後立刻重新開始 | ❌ 整頁空白（FLOW-G2） |
| Chrome：敵人行動後立刻結束回合 | ❌ 下一輪有 10 張手牌（FLOW-G1） |
| Chrome：375px 手機寬度 | ❌ 需要橫向捲動；連點兩下可以出牌 |
| `npm audit --omit=dev` | ❌ 30 個弱點（1 嚴重、17 高、3 中、9 低），含建置工具 `react-scripts` 的依賴 |

Chrome 測的是 `gh-pages` 上的部署檔，在本機開啟。

名稱含「缺口」的測試斷言目前的錯誤行為；通過代表錯誤仍在，修正後要改寫。完整缺口在各份 spec。

## 重跑

在 Git Bash 執行：

```bash
npm install --no-package-lock --no-save --no-audit --no-fund typescript@4.9.5
CI=true npm test
CI=false npm run build
npx -y @fission-ai/openspec@2.3.0 validate --specs --strict --no-interactive
```

repo 沒有 `.gitignore`，提交時不要加入 `node_modules/` 與 `build/`。

## 安全操作

- 遊戲不連後端，測試與本機遊玩都不會寫入正式資料。
- `npm run deploy` 會發佈到 `gh-pages`。
- push 到 `main` 會觸發部署流程。以目前的相依套件，預期會停在建置失敗；修好後就會發佈。

本次未附資料庫截圖，原因：本專案沒有資料庫。

## 跨遊戲教訓

| 原則 | 本專案證據 | 其他遊戲 |
|---|---|---|
| 有部署紀錄不等於網站可用，要打開看 | 有部署紀錄，網址 404 | 永恆山谷、情書、記憶翻牌、詐賭巫師、西洋棋、黑白棋、自走棋 |
| 換回合只由一處負責，換局時取消舊計時器 | 殘留計時器造成多抽牌與整頁空白 | 黑白棋 |
| 畫面寫了不代表有作用，要驗結果 | 易傷、虛弱、充能球與勝利獎勵都沒有效果 | 情書、永恆山谷、詐賭巫師 |
| 從玩家入口測到終局，也要測終局後的下一步 | 能正常結算，重新開始才當掉 | 記憶翻牌、西洋棋、黑白棋、自走棋（測到終局） |
| 提交鎖檔，固定套件版本 | 全新安裝取得不相容的 TypeScript | 黑白棋、自走棋 |

## 未驗

- GitHub Actions 上的 Node 18 安裝、建置與部署；本機使用 Node 24。
- Chrome 以外的瀏覽器與實體手機。
- 卡牌的原作數值與稀有度譯名。
- 各份 spec 列為「讀碼得出、未實測」的項目。

## 待決

1. 是否修復並重新上線；私有 repo 能否使用 GitHub Pages 需先確認。
2. 是否補上連續關卡與獎勵，或維持單場戰鬥並修改文件。
