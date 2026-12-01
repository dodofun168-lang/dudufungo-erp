import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '嘟嘟FUN購 — LINE 團購 AI 自動化進銷存系統',
  description: 'LINE 團購賣家後台、AI 喊單擷取、月份毛利統計、58mm 小票列印與客戶 LIFF 取貨查詢'
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
        <div id="thermal-print-area" aria-hidden="true" />
      </body>
    </html>
  );
}
