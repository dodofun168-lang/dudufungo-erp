# 嘟嘟FUN購 — LINE 團購 AI 自動化進銷存系統

專為 LINE 團購賣家（取貨付款模式）打造的 AI 進銷存系統，採用 **Next.js (App Router + TypeScript) + Tailwind CSS + Supabase (PostgreSQL) + LINE Messaging API / LIFF + Gemini 2.5 Flash**。

## 核心功能

- **雙模式零阻力啟動**：
  - 未設定 `.env.local` 時自動啟用 **本機 Demo 模式**（`.demo-db.json`，內建 4 位客人 × 5 項商品測試資料），執行 `npm run dev` 即可立即體驗完整流程。
  - 填入 `.env.local` 後無縫切換至 **Supabase + LINE + Gemini 正式環境**。
- **LINE Webhook AI 自動喊單擷取 (`/api/webhook/line`)**：
  - HMAC-SHA256 簽章驗證、事件冪等去重、規則預過濾、60 秒圖片文字對應。
  - 賣家群組發文自動建立草稿商品；買家喊單由 Gemini 2.5 Flash 結構化解析，信心度 < 0.85 自動進入「待人工確認佇列」。
- **商品與開團管理 (`/admin` → 商品與開團)**：
  - 完整顯示商品全名不截斷、介紹文案預設收合、一鍵標記「已到貨／待叫貨」、單列即時顯示各客戶喊單與點擊切換取貨、一鍵複製團購文（含 LIFF 一鍵 +1 連結）、LINE 記事本文字/截圖 AI 批次匯入。
- **進貨與月份已取貨毛利統計 (`/admin` → 進貨與毛利)**：
  - 以訂單成立月份 (`order_month`) 分月統計，僅於「已取貨」後實現毛利。
  - 支援**單客多品項手動新增銷售與成本**，同名客戶自動合併至對帳單、902 明細表、58mm 小票及客戶 LIFF 可取貨清單。
- **對帳與發貨管理 (`/admin` → 對帳與發貨)**：
  - 依客戶／依商品雙視角檢視、已取貨自動劃線置底、即時儲存賣家備註。
  - 獨立彈窗：**902 風格高解析 Canvas 可取貨明細表**（一鍵剪下複製圖片貼給 LINE 客人）與 **58mm 熱感應小票預覽／一鍵列印**。
- **客戶 LIFF 自助查單與一鍵下單 (`/liff/orders`, `/liff/products/[code]`)**：
  - 正式環境透過 LINE LIFF `idToken` 自動登入，每位客戶僅能看到自己的訂單；「已取貨」歷史預設收合。

## 快速啟動（本機 Demo 模式）

```bash
npm install
npm run dev
```

開啟 `http://localhost:3000/admin` 即可使用，客戶端預覽為 `/liff/orders`。

## 正式環境部署（Supabase + LINE + Gemini + Vercel）

1. **建立 Supabase 資料庫**：於 Supabase SQL Editor 執行 [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql)。
2. **設定環境變數**：複製 `.env.example` 為 `.env.local` 並填入：
   - `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY`
   - `LINE_CHANNEL_SECRET` / `LINE_CHANNEL_ACCESS_TOKEN` / `LINE_LOGIN_CHANNEL_ID` / `NEXT_PUBLIC_LINE_LIFF_ID`
   - `GEMINI_API_KEY`
3. **部署至 Vercel**：連結 GitHub 儲存庫並匯入上述環境變數，再將 LINE Messaging API Webhook URL 設為 `https://<your-domain>/api/webhook/line`，LIFF Endpoint URL 設為 `https://<your-domain>/liff/orders`。
