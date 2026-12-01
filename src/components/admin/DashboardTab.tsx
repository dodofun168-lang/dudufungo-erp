'use client';

import type { BootstrapPayload } from '@/lib/types';
import { fmtMoney, getOrderItemLabel } from '@/lib/receipt';

interface Props {
  data: BootstrapPayload;
  onNavigate: (tab: 'dashboard' | 'products' | 'queue' | 'purchase' | 'orders' | 'settings') => void;
}

export function DashboardTab({ data, onNavigate }: Props) {
  const activeProducts = data.products.filter(p => p.status === 'open' || p.status === 'arrived').length;
  const draftCount = data.products.filter(p => p.status === 'draft').length;
  const readyOrders = data.orders.filter(o => o.fulfillment_status === 'ready');
  const readyTotal = readyOrders.reduce((s, o) => s + o.quantity * o.unit_price, 0);

  const months = Array.from(new Set(data.orders.map(o => o.order_month))).sort().reverse();
  const latestMonth = months[0] || new Date().toISOString().slice(0, 7);
  const monthPicked = data.orders.filter(
    o => o.order_month === latestMonth && o.fulfillment_status === 'picked_up'
  );
  const monthProfit = monthPicked.reduce((s, o) => s + o.quantity * (o.unit_price - o.unit_cost), 0);

  const recentOrders = [...data.orders].reverse().slice(0, 8);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('products')}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-[#06c755] transition shadow-xs"
        >
          <div className="text-xs text-slate-500">開團 / 已到貨商品</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{activeProducts} 項</div>
          {draftCount > 0 && (
            <div className="text-xs text-amber-600 mt-1">另有 {draftCount} 項 AI 草稿待補成本</div>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('queue')}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-amber-400 transition shadow-xs"
        >
          <div className="text-xs text-slate-500">待人工確認喊單</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{data.review_queue.length} 筆</div>
          <div className="text-xs text-slate-400 mt-1">信心度低於 0.85 或歧義</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('orders')}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-blue-400 transition shadow-xs"
        >
          <div className="text-xs text-slate-500">可取貨待發貨金額</div>
          <div className="text-2xl font-bold text-blue-600 mt-1">{fmtMoney(readyTotal)}</div>
          <div className="text-xs text-slate-400 mt-1">共 {readyOrders.length} 筆可取貨（取貨付款）</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('purchase')}
          className="text-left bg-white border border-slate-200 rounded-2xl p-4 hover:border-emerald-400 transition shadow-xs"
        >
          <div className="text-xs text-slate-500">{latestMonth} 已取貨實現獲利</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{fmtMoney(monthProfit)}</div>
          <div className="text-xs text-slate-400 mt-1">已取貨 {monthPicked.length} 筆入帳</div>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-slate-900 text-base">最新訂單動態</h2>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="text-xs font-semibold text-[#06c755] hover:underline"
          >
            前往對帳與發貨管理 →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-slate-500 text-xs text-left">
                <th className="py-2 pr-3">時間</th>
                <th className="py-2 pr-3">客戶</th>
                <th className="py-2 pr-3">商品明細</th>
                <th className="py-2 pr-3 text-right">數量</th>
                <th className="py-2 pr-3 text-right">金額</th>
                <th className="py-2 text-right">取貨狀態</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentOrders.map(o => {
                const cust = data.customers.find(c => c.line_user_id === o.customer_line_user_id);
                const statusMap = {
                  pending: { label: '待到貨', cls: 'bg-slate-100 text-slate-600' },
                  ready: { label: '可取貨', cls: 'bg-blue-50 text-blue-700' },
                  picked_up: { label: '已取貨', cls: 'bg-emerald-50 text-emerald-700' }
                };
                const st = statusMap[o.fulfillment_status];
                return (
                  <tr key={o.id} className={o.fulfillment_status === 'picked_up' ? 'opacity-65' : ''}>
                    <td className="py-2.5 pr-3 text-xs text-slate-400 whitespace-nowrap">{o.created_at}</td>
                    <td className="py-2.5 pr-3 font-medium text-slate-900 whitespace-nowrap">
                      {cust?.display_name || o.customer_line_user_id}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">
                      {getOrderItemLabel(o, data.products)}
                      {o.source_type === 'manual' && (
                        <span className="ml-1.5 inline-block text-[10px] px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-medium">
                          手動加購
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-right">{o.quantity}</td>
                    <td className="py-2.5 pr-3 text-right font-medium">{fmtMoney(o.quantity * o.unit_price)}</td>
                    <td className="py-2.5 text-right">
                      <span className={`inline-block text-xs px-2 py-0.5 rounded-full font-medium ${st.cls}`}>
                        {st.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
