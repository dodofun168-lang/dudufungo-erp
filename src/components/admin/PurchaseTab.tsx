'use client';

import { useMemo, useState } from 'react';
import type { BootstrapPayload } from '@/lib/types';
import { fmtMoney, getOrderItemLabel } from '@/lib/receipt';

interface Props {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

interface ManualRow {
  item_name: string;
  quantity: number;
  total_revenue: string;
  total_cost: string;
}

export function PurchaseTab({ data, onRefresh, onToast }: Props) {
  const allMonths = useMemo(() => {
    const set = new Set<string>(data.orders.map(o => o.order_month));
    set.add(new Date().toISOString().slice(0, 7));
    return Array.from(set).sort().reverse();
  }, [data.orders]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => allMonths[0] || '2026-11');
  const [formMonth, setFormMonth] = useState<string>(() => allMonths[0] || '2026-11');
  const [customerName, setCustomerName] = useState('');
  const [fulfillmentStatus, setFulfillmentStatus] = useState<'ready' | 'picked_up'>('ready');
  const [rows, setRows] = useState<ManualRow[]>([
    { item_name: '', quantity: 1, total_revenue: '', total_cost: '' }
  ]);
  const [submitting, setSubmitting] = useState(false);

  // Monthly comparison summary (only picked_up orders realize profit)
  const monthlyStats = useMemo(() => {
    return allMonths.map(m => {
      const picked = data.orders.filter(o => o.order_month === m && o.fulfillment_status === 'picked_up');
      const gb = picked.filter(o => o.source_type !== 'manual');
      const man = picked.filter(o => o.source_type === 'manual');
      const gbRev = gb.reduce((s, o) => s + o.quantity * o.unit_price, 0);
      const gbCost = gb.reduce((s, o) => s + o.quantity * o.unit_cost, 0);
      const manRev = man.reduce((s, o) => s + o.quantity * o.unit_price, 0);
      const manCost = man.reduce((s, o) => s + o.quantity * o.unit_cost, 0);
      return {
        month: m,
        count: picked.length,
        gbProfit: gbRev - gbCost,
        manProfit: manRev - manCost,
        totalRev: gbRev + manRev,
        totalCost: gbCost + manCost,
        totalProfit: gbRev - gbCost + (manRev - manCost)
      };
    });
  }, [allMonths, data.orders]);

  const currentStat = monthlyStats.find(s => s.month === selectedMonth) || {
    month: selectedMonth,
    count: 0,
    gbProfit: 0,
    manProfit: 0,
    totalRev: 0,
    totalCost: 0,
    totalProfit: 0
  };

  const monthPickedOrders = useMemo(
    () =>
      data.orders.filter(
        o => o.order_month === selectedMonth && o.fulfillment_status === 'picked_up'
      ),
    [data.orders, selectedMonth]
  );

  const pendingManualOrders = useMemo(
    () =>
      data.orders.filter(
        o => o.source_type === 'manual' && o.fulfillment_status !== 'picked_up'
      ),
    [data.orders]
  );

  function addRow() {
    setRows(prev => [...prev, { item_name: '', quantity: 1, total_revenue: '', total_cost: '' }]);
  }

  function updateRow(idx: number, patch: Partial<ManualRow>) {
    setRows(prev => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  }

  function removeRow(idx: number) {
    setRows(prev => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cname = customerName.trim();
    if (!cname) {
      onToast('請輸入客戶名字');
      return;
    }
    const validItems = rows
      .filter(r => r.item_name.trim())
      .map(r => ({
        item_name: r.item_name.trim(),
        quantity: Math.max(1, Number(r.quantity) || 1),
        total_revenue: Math.max(0, Number(r.total_revenue) || 0),
        total_cost: Math.max(0, Number(r.total_cost) || 0)
      }));
    if (validItems.length === 0) {
      onToast('請至少填寫一項商品名稱');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/orders/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month: formMonth,
          customer_name: cname,
          fulfillment_status: fulfillmentStatus,
          items: validItems
        })
      });
      if (!res.ok) throw new Error('新增失敗');
      setSelectedMonth(formMonth);
      setCustomerName('');
      setRows([{ item_name: '', quantity: 1, total_revenue: '', total_cost: '' }]);
      onToast(
        fulfillmentStatus === 'picked_up'
          ? `已為「${cname}」新增 ${validItems.length} 項並計入 ${formMonth} 獲利！`
          : `已為「${cname}」新增 ${validItems.length} 項可取貨明細（同步至對帳與客戶 LIFF）！`
      );
      await onRefresh();
    } catch {
      onToast('新增手動銷售失敗');
    } finally {
      setSubmitting(false);
    }
  }

  async function markManualPickedUp(orderId: string) {
    const res = await fetch(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fulfillment_status: 'picked_up' })
    });
    if (res.ok) {
      onToast('已標記取貨並計入當月獲利！');
      await onRefresh();
    }
  }

  async function deleteManualOrder(orderId: string) {
    if (!confirm('確定要刪除此筆手動新增紀錄嗎？')) return;
    const res = await fetch(`/api/admin/orders/${orderId}`, { method: 'DELETE' });
    if (res.ok) {
      onToast('已刪除該筆手動紀錄');
      await onRefresh();
    }
  }

  return (
    <div className="space-y-6">
      {/* Month selector + KPI cards */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-slate-900">進貨與月份已取貨獲利總覽</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              僅於客戶「已取貨」後計入該筆訂單所屬月份（order_month）的實收銷售額、成本與毛利。
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {allMonths.map(m => (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMonth(m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  selectedMonth === m
                    ? 'bg-[#06c755] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">{selectedMonth} 已取貨總銷售額</div>
            <div className="text-xl font-bold text-slate-900 mt-1">{fmtMoney(currentStat.totalRev)}</div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">{selectedMonth} 已取貨總成本</div>
            <div className="text-xl font-bold text-slate-700 mt-1">{fmtMoney(currentStat.totalCost)}</div>
          </div>
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5">
            <div className="text-xs text-emerald-700">{selectedMonth} 團購 + 手動總獲利</div>
            <div className="text-xl font-bold text-emerald-700 mt-1">{fmtMoney(currentStat.totalProfit)}</div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div className="text-xs text-slate-500">獲利組成（已取貨 {currentStat.count} 筆）</div>
            <div className="text-xs text-slate-700 mt-1.5 space-y-0.5">
              <div>團購：{fmtMoney(currentStat.gbProfit)}</div>
              <div>手動：{fmtMoney(currentStat.manProfit)}</div>
            </div>
          </div>
        </div>

        {/* Monthly comparison summary table */}
        <div className="overflow-x-auto pt-1">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 text-left">
                <th className="py-2 pr-3">月份</th>
                <th className="py-2 pr-3 text-right">已取貨筆數</th>
                <th className="py-2 pr-3 text-right">團購獲利</th>
                <th className="py-2 pr-3 text-right">手動加購獲利</th>
                <th className="py-2 text-right">當月總獲利</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {monthlyStats.map(s => (
                <tr
                  key={s.month}
                  onClick={() => setSelectedMonth(s.month)}
                  className={`cursor-pointer hover:bg-slate-50 ${
                    s.month === selectedMonth ? 'bg-emerald-50/60 font-semibold' : ''
                  }`}
                >
                  <td className="py-2 pr-3">{s.month}</td>
                  <td className="py-2 pr-3 text-right">{s.count} 筆</td>
                  <td className="py-2 pr-3 text-right">{fmtMoney(s.gbProfit)}</td>
                  <td className="py-2 pr-3 text-right">{fmtMoney(s.manProfit)}</td>
                  <td className="py-2 text-right text-emerald-700 font-bold">{fmtMoney(s.totalProfit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Multi-item manual sales entry form */}
      <form
        onSubmit={handleManualSubmit}
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs"
      >
        <div>
          <h3 className="font-bold text-slate-900">手動新增銷售與成本（支援單客多品項・同名自動合併）</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            輸入與既有團友相同的客戶名字，系統將自動併入該客戶的對帳單、902 明細表、58mm 小票及客戶 LIFF 可取貨清單。
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">歸屬月份</label>
            <input
              type="month"
              value={formMonth}
              onChange={e => setFormMonth(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">客戶名字（同名自動合併）</label>
            <input
              list="customer-name-suggestions"
              value={customerName}
              onChange={e => setCustomerName(e.target.value)}
              placeholder="例如：Peggi、阿明..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
            <datalist id="customer-name-suggestions">
              {data.customers.map(c => (
                <option key={c.line_user_id} value={c.display_name} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">取貨狀態</label>
            <select
              value={fulfillmentStatus}
              onChange={e => setFulfillmentStatus(e.target.value as 'ready' | 'picked_up')}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
            >
              <option value="ready">可取貨（併入對帳與客戶 LIFF，待取貨後入帳）</option>
              <option value="picked_up">已取貨（現場已買走，立即計入當月獲利）</option>
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <div className="hidden sm:grid sm:grid-cols-12 gap-2 text-xs text-slate-500 px-1">
            <div className="col-span-5">品名</div>
            <div className="col-span-2">數量</div>
            <div className="col-span-2">總銷售額 (NT$)</div>
            <div className="col-span-2">總成本 (NT$)</div>
            <div className="col-span-1" />
          </div>
          {rows.map((row, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-slate-50 sm:bg-transparent p-2 sm:p-0 rounded-xl">
              <input
                type="text"
                placeholder="商品名稱（如：現場零買米餅）"
                value={row.item_name}
                onChange={e => updateRow(idx, { item_name: e.target.value })}
                className="sm:col-span-5 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
              />
              <input
                type="number"
                min={1}
                placeholder="數量"
                value={row.quantity}
                onChange={e => updateRow(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })}
                className="sm:col-span-2 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
              />
              <input
                type="number"
                min={0}
                placeholder="總銷售額"
                value={row.total_revenue}
                onChange={e => updateRow(idx, { total_revenue: e.target.value })}
                className="sm:col-span-2 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
              />
              <input
                type="number"
                min={0}
                placeholder="總成本"
                value={row.total_cost}
                onChange={e => updateRow(idx, { total_cost: e.target.value })}
                className="sm:col-span-2 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
              />
              <div className="sm:col-span-1 text-right">
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRow(idx)}
                    className="text-xs text-red-500 hover:underline px-2 py-1"
                  >
                    移除
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={addRow}
            className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
          >
            ＋ 再加一項商品
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 rounded-lg bg-[#06c755] hover:bg-[#05a847] text-white text-sm font-semibold disabled:opacity-50"
          >
            {submitting ? '儲存中...' : '確認新增銷售紀錄'}
          </button>
        </div>
      </form>

      {/* Pending manual items awaiting pickup */}
      {pendingManualOrders.length > 0 && (
        <div className="bg-white border border-blue-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-blue-900 text-sm">
              手動新增「可取貨」待入帳明細（{pendingManualOrders.length} 筆，取貨後自動計入月份獲利）
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2 pr-3">月份</th>
                  <th className="py-2 pr-3">客戶</th>
                  <th className="py-2 pr-3">品名</th>
                  <th className="py-2 pr-3 text-right">數量</th>
                  <th className="py-2 pr-3 text-right">銷售額</th>
                  <th className="py-2 pr-3 text-right">成本</th>
                  <th className="py-2 pr-3 text-right">預估毛利</th>
                  <th className="py-2 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingManualOrders.map(o => {
                  const cust = data.customers.find(c => c.line_user_id === o.customer_line_user_id);
                  const rev = o.quantity * o.unit_price;
                  const cost = o.quantity * o.unit_cost;
                  return (
                    <tr key={o.id}>
                      <td className="py-2 pr-3 font-mono">{o.order_month}</td>
                      <td className="py-2 pr-3 font-semibold text-slate-900">{cust?.display_name || o.customer_line_user_id}</td>
                      <td className="py-2 pr-3">{o.custom_name}</td>
                      <td className="py-2 pr-3 text-right">{o.quantity}</td>
                      <td className="py-2 pr-3 text-right">{fmtMoney(rev)}</td>
                      <td className="py-2 pr-3 text-right">{fmtMoney(cost)}</td>
                      <td className="py-2 pr-3 text-right font-semibold text-emerald-700">{fmtMoney(rev - cost)}</td>
                      <td className="py-2 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => markManualPickedUp(o.id)}
                          className="px-2.5 py-1 rounded bg-[#06c755] hover:bg-[#05a847] text-white font-semibold"
                        >
                          標記已取貨入帳
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteManualOrder(o.id)}
                          className="px-2 py-1 rounded bg-red-50 hover:bg-red-100 text-red-600 font-medium"
                        >
                          刪除
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Realized monthly profit ledger */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
        <h3 className="font-bold text-slate-900 text-sm">
          {selectedMonth} 已取貨獲利明細表（共 {monthPickedOrders.length} 筆）
        </h3>
        {monthPickedOrders.length === 0 ? (
          <div className="text-xs text-slate-400 py-6 text-center">此月份尚無已取貨入帳之訂單。</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 text-left">
                  <th className="py-2 pr-3">來源</th>
                  <th className="py-2 pr-3">客戶</th>
                  <th className="py-2 pr-3">商品名稱</th>
                  <th className="py-2 pr-3 text-right">數量</th>
                  <th className="py-2 pr-3 text-right">銷售額</th>
                  <th className="py-2 pr-3 text-right">成本</th>
                  <th className="py-2 text-right">毛利</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthPickedOrders.map(o => {
                  const cust = data.customers.find(c => c.line_user_id === o.customer_line_user_id);
                  const rev = o.quantity * o.unit_price;
                  const cost = o.quantity * o.unit_cost;
                  const profit = rev - cost;
                  return (
                    <tr key={o.id}>
                      <td className="py-2 pr-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded font-medium ${
                            o.source_type === 'manual'
                              ? 'bg-purple-50 text-purple-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {o.source_type === 'manual' ? '手動加購' : '團購訂單'}
                        </span>
                      </td>
                      <td className="py-2 pr-3 font-semibold text-slate-900">{cust?.display_name || o.customer_line_user_id}</td>
                      <td className="py-2 pr-3 text-slate-700">{getOrderItemLabel(o, data.products)}</td>
                      <td className="py-2 pr-3 text-right">{o.quantity}</td>
                      <td className="py-2 pr-3 text-right">{fmtMoney(rev)}</td>
                      <td className="py-2 pr-3 text-right">{fmtMoney(cost)}</td>
                      <td className="py-2 text-right font-bold text-emerald-700">{fmtMoney(profit)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
