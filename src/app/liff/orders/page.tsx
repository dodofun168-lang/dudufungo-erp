'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Customer, Order, Product } from '@/lib/types';
import { fmtMoney, getOrderItemLabel } from '@/lib/receipt';

interface LiffPayload {
  auth_mode: 'line_liff' | 'demo_preview';
  customer: Customer | null;
  customers?: Array<{ line_user_id: string; display_name: string }>;
  orders: Order[];
  products: Product[];
  settings: {
    store_name: string;
    pickup_note: string;
    receipt_phone: string;
  };
}

export default function LiffOrdersPage() {
  const [payload, setPayload] = useState<LiffPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchText, setSearchText] = useState('');

  const fetchOrders = useCallback(async (opts?: { customerId?: string; q?: string; idToken?: string }) => {
    setError('');
    try {
      const params = new URLSearchParams();
      if (opts?.customerId) params.set('customerId', opts.customerId);
      if (opts?.q) params.set('q', opts.q);
      const headers: HeadersInit = {};
      if (opts?.idToken) headers.Authorization = `Bearer ${opts.idToken}`;

      const res = await fetch(`/api/liff/my-orders?${params.toString()}`, {
        headers,
        cache: 'no-store'
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || '讀取訂單失敗');
      } else {
        setPayload(json as LiffPayload);
      }
    } catch {
      setError('網路異常，請稍後再試');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const liffId = process.env.NEXT_PUBLIC_LINE_LIFF_ID;
    if (!liffId) {
      void fetchOrders();
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const liffModule = await import('@line/liff');
        const liff = liffModule.default;
        await liff.init({ liffId });
        if (!liff.isLoggedIn()) {
          liff.login();
          return;
        }
        const idToken = liff.getIDToken() || undefined;
        if (!cancelled) {
          await fetchOrders({ idToken });
        }
      } catch {
        if (!cancelled) {
          await fetchOrders();
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fetchOrders]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 text-sm">
        正在載入您的取貨明細...
      </div>
    );
  }

  if (error || !payload) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-sm w-full text-center space-y-2">
          <div className="text-2xl">⚠️</div>
          <div className="font-bold text-slate-900">{error || '無法載入資料'}</div>
        </div>
      </div>
    );
  }

  const readyOrders = payload.orders.filter(o => o.fulfillment_status === 'ready');
  const pendingOrders = payload.orders.filter(o => o.fulfillment_status === 'pending');
  const pickedOrders = payload.orders.filter(o => o.fulfillment_status === 'picked_up');

  const readyTotal = readyOrders.reduce((s, o) => s + o.quantity * o.unit_price, 0);
  const readyQty = readyOrders.reduce((s, o) => s + o.quantity, 0);

  return (
    <div className="min-h-screen bg-slate-50 py-5 px-4">
      <div className="max-w-md mx-auto space-y-4">
        {/* Store Header */}
        <div className="bg-[#06c755] text-white rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs opacity-90">{payload.settings.store_name}</div>
              <h1 className="text-xl font-bold mt-0.5">
                {payload.customer ? `${payload.customer.display_name} 的取貨清單` : '我的取貨清單'}
              </h1>
            </div>
            <span className="text-xs bg-white/20 px-2.5 py-1 rounded-full font-semibold">取貨付款</span>
          </div>

          <div className="bg-white/15 rounded-xl p-3.5 flex items-baseline justify-between">
            <span className="text-xs">目前可取貨金額（共 {readyQty} 件）</span>
            <span className="text-2xl font-extrabold">{fmtMoney(readyTotal)}</span>
          </div>
        </div>

        {/* Demo / Preview Mode Customer Search */}
        {payload.auth_mode === 'demo_preview' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5 shadow-xs">
            <div className="text-[11px] font-semibold text-slate-500">
              賣家預覽 / Demo 切換客戶（正式 LIFF 上線後將自動登入僅顯示本人訂單）
            </div>
            <form
              onSubmit={e => {
                e.preventDefault();
                void fetchOrders({ q: searchText });
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={searchText}
                onChange={e => setSearchText(e.target.value)}
                placeholder="輸入客戶名字查詢（如 Peggi、阿明）..."
                className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg text-sm"
              />
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                查詢
              </button>
            </form>
            {payload.customers && payload.customers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {payload.customers.map(c => (
                  <button
                    key={c.line_user_id}
                    type="button"
                    onClick={() => {
                      setSearchText(c.display_name);
                      void fetchOrders({ customerId: c.line_user_id });
                    }}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium transition ${
                      payload.customer?.line_user_id === c.line_user_id
                        ? 'bg-[#06c755] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {c.display_name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Pickup Note (Pay on pickup — no bank account) */}
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 text-xs text-emerald-900 space-y-1">
          <div className="font-bold">📍 門市取貨說明（現場取貨付款）</div>
          <p className="leading-relaxed text-emerald-800">{payload.settings.pickup_note}</p>
          {payload.settings.receipt_phone && (
            <div className="text-emerald-700 font-medium pt-0.5">聯絡資訊：{payload.settings.receipt_phone}</div>
          )}
        </div>

        {/* Ready to pick up */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-900 text-sm">📦 可取貨明細（{readyOrders.length} 筆）</h2>
            <span className="text-xs font-bold text-blue-600">{fmtMoney(readyTotal)}</span>
          </div>
          {readyOrders.length === 0 ? (
            <div className="text-xs text-slate-400 py-4 text-center">目前沒有待取貨的商品喔！</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {readyOrders.map(o => (
                <div key={o.id} className="py-2.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">
                      {getOrderItemLabel(o, payload.products, false)}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5 text-xs text-slate-500">
                      <span>單價 ${o.unit_price} × {o.quantity}</span>
                      {o.source_type === 'manual' && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-semibold">
                          現場加購
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-sm font-bold text-slate-900 whitespace-nowrap">
                    {fmtMoney(o.quantity * o.unit_price)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pending / Pre-order */}
        {pendingOrders.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5 shadow-xs">
            <h2 className="font-bold text-slate-800 text-sm">⏳ 預購備貨中（尚未到貨・{pendingOrders.length} 筆）</h2>
            <div className="divide-y divide-slate-100">
              {pendingOrders.map(o => (
                <div key={o.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="text-slate-700 font-medium">
                    {getOrderItemLabel(o, payload.products, false)} × {o.quantity}
                  </div>
                  <div className="text-slate-500 whitespace-nowrap">{fmtMoney(o.quantity * o.unit_price)}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Picked up history — collapsed by default */}
        <details className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <summary className="cursor-pointer font-bold text-slate-600 text-sm select-none">
            ✅ 已取貨（共 {pickedOrders.length} 筆，點擊查看紀錄）
          </summary>
          {pickedOrders.length === 0 ? (
            <div className="text-xs text-slate-400 pt-3">尚無歷史取貨紀錄。</div>
          ) : (
            <div className="divide-y divide-slate-100 mt-3">
              {pickedOrders.map(o => (
                <div key={o.id} className="py-2 flex items-center justify-between gap-2 text-xs text-slate-500">
                  <div>
                    <div className="font-medium text-slate-700">
                      {getOrderItemLabel(o, payload.products, false)} × {o.quantity}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {o.order_month} {o.source_type === 'manual' ? '・現場加購' : ''}
                    </div>
                  </div>
                  <div className="font-semibold whitespace-nowrap">{fmtMoney(o.quantity * o.unit_price)}</div>
                </div>
              ))}
            </div>
          )}
        </details>
      </div>
    </div>
  );
}
