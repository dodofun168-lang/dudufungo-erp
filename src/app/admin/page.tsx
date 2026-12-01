'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { BootstrapPayload } from '@/lib/types';
import { DashboardTab } from '@/components/admin/DashboardTab';
import { ProductsTab } from '@/components/admin/ProductsTab';
import { QueueTab } from '@/components/admin/QueueTab';
import { PurchaseTab } from '@/components/admin/PurchaseTab';
import { OrdersTab } from '@/components/admin/OrdersTab';
import { SettingsTab } from '@/components/admin/SettingsTab';

type TabKey = 'dashboard' | 'products' | 'queue' | 'purchase' | 'orders' | 'settings';

const NAV_ITEMS: Array<{ key: TabKey; label: string; shortLabel: string; icon: string }> = [
  { key: 'dashboard', label: '營運總覽', shortLabel: '總覽', icon: '📊' },
  { key: 'products', label: '商品與開團', shortLabel: '商品', icon: '🛍️' },
  { key: 'queue', label: '待人工確認', shortLabel: '待確認', icon: '🤖' },
  { key: 'purchase', label: '進貨與毛利', shortLabel: '毛利', icon: '💰' },
  { key: 'orders', label: '對帳與發貨', shortLabel: '發貨', icon: '📦' },
  { key: 'settings', label: '系統設定', shortLabel: '設定', icon: '⚙️' }
];

export default function AdminPage() {
  const [tab, setTab] = useState<TabKey>('products');
  const [data, setData] = useState<BootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast(prev => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const refresh = useCallback(async () => {
    const res = await fetch('/api/admin/bootstrap', { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as BootstrapPayload;
      setData(json);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 text-sm">
        載入嘟嘟FUN購進銷存系統中...
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 pb-20 lg:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-60 bg-white border-r border-slate-200 p-4 shrink-0">
        <div className="flex items-center gap-2.5 px-2 pb-5 border-b border-slate-100">
          <div className="w-9 h-9 rounded-xl bg-[#06c755] text-white font-bold flex items-center justify-center text-lg">
            嘟
          </div>
          <div>
            <div className="font-bold text-slate-900 leading-tight">{data.settings.store_name}</div>
            <div className="text-[11px] text-slate-400">
              {data.mode === 'supabase' ? 'Supabase 正式版' : '本機 Demo 模式'}
            </div>
          </div>
        </div>

        <nav className="mt-4 space-y-1 flex-1">
          {NAV_ITEMS.map(item => {
            const active = tab === item.key;
            const badge = item.key === 'queue' ? data.review_queue.length : 0;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-semibold transition ${
                  active
                    ? 'bg-emerald-50 text-[#05a847]'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                {badge > 0 && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-slate-100 space-y-2">
          <Link
            href="/liff/orders"
            target="_blank"
            className="block w-full text-center px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
          >
            📱 開啟客戶 LIFF 查單頁
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between">
          <div>
            <h1 className="font-bold text-slate-900 text-base sm:text-lg">
              {NAV_ITEMS.find(n => n.key === tab)?.icon} {NAV_ITEMS.find(n => n.key === tab)?.label}
            </h1>
            <p className="text-[11px] text-slate-400 hidden sm:block">
              {data.settings.group_name} ・ 取貨付款模式
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/liff/orders"
              target="_blank"
              className="lg:hidden px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
            >
              📱 客戶 LIFF
            </Link>
            <button
              type="button"
              onClick={() => void refresh()}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600"
            >
              ↻ 重新整理
            </button>
          </div>
        </header>

        <main className="p-4 sm:p-6 max-w-6xl w-full mx-auto">
          {tab === 'dashboard' && <DashboardTab data={data} onNavigate={setTab} />}
          {tab === 'products' && <ProductsTab data={data} onRefresh={refresh} onToast={showToast} />}
          {tab === 'queue' && <QueueTab data={data} onRefresh={refresh} onToast={showToast} />}
          {tab === 'purchase' && <PurchaseTab data={data} onRefresh={refresh} onToast={showToast} />}
          {tab === 'orders' && <OrdersTab data={data} onRefresh={refresh} onToast={showToast} />}
          {tab === 'settings' && (
            <SettingsTab mode={data.mode} settings={data.settings} onRefresh={refresh} onToast={showToast} />
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 grid grid-cols-6">
        {NAV_ITEMS.map(item => {
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`py-2 flex flex-col items-center justify-center text-[10px] font-semibold relative ${
                active ? 'text-[#05a847]' : 'text-slate-500'
              }`}
            >
              <span className="text-base leading-none mb-0.5">{item.icon}</span>
              <span>{item.shortLabel}</span>
              {item.key === 'queue' && data.review_queue.length > 0 && (
                <span className="absolute top-1 right-2 w-4 h-4 rounded-full bg-amber-500 text-white text-[9px] flex items-center justify-center">
                  {data.review_queue.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-24 lg:bottom-6 right-4 sm:right-6 z-50 bg-slate-900 text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-xl shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
