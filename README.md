# XXL Citia：霓虹韻律誌

[🎮 **立即遊玩（GitHub Pages）**](https://lehungryboi.github.io/XXL_Citia/)

XXL Citia 是一款結合節奏遊戲與視覺小說的瀏覽器遊戲。支援鍵盤與觸控操作。

## 本機執行

需要安裝 [Bun](https://bun.sh/)。

```bash
bun install --frozen-lockfile
bun run dev
```

接著開啟終端機顯示的本機網址（預設為 http://localhost:3000）。

## 建置

```bash
bun install --frozen-lockfile
bun run build
```

建置結果會輸出至 `dist/bundle.js`。

## GitHub Pages

推送至 `main` 分支時，GitHub Actions 會自動建置遊戲並部署至 GitHub Pages。第一次部署前，請到 **Settings → Pages**，將 **Build and deployment** 的 **Source** 設為 **GitHub Actions**。
