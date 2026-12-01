'use client';

import { useState } from 'react';
import type { BootstrapPayload } from '@/lib/types';

interface Props {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function QueueTab({ data, onRefresh, onToast }: Props) {
  const [selectedProd, setSelectedProd] = useState<Record<string, string>>({});
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  async function resolve(id: string, action: 'approve' | 'ignore', defaultProdId: string | null, defaultQty: number) {
    setBusyId(id);
    try {
      const product_id = selectedProd[id] ?? defaultProdId ?? data.products[0]?.id;
      const quantity = selectedQty[id] ?? defaultQty ?? 1;
      const res = await fetch(`/api/admin/review-queue/${id}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, product_id, quantity })
      });
      if (!res.ok) throw new Error('操作失敗');
      onToast(action === 'approve' ? '已確認入帳並加入客戶訂單' : '已標記忽略此筆訊息');
      await onRefresh();
    } catch {
      onToast('處理失敗，請稍後再試');
    } finally {
      setBusyId(null);
    }
  }

  if (data.review_queue.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
        <div className="text-3xl">🎉</div>
        <div className="font-bold text-slate-800">目前沒有待人工確認的喊單</div>
        <div className="text-xs text-slate-500">AI 信心度達 0.85 以上之群組喊單皆已自動入帳。</div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-800">
        當 LINE 群組訊息未引用商品貼文、商品名稱模糊或 AI 信心度低於 0.85 時，系統會暫存於此佇列，避免誤判入帳。
      </div>

      {data.review_queue.map(item => {
        const prodVal = selectedProd[item.id] ?? item.suggested_product_id ?? data.products[0]?.id ?? '';
        const qtyVal = selectedQty[item.id] ?? item.suggested_qty ?? 1;
        return (
          <div key={item.id} className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900">{item.display_name}</span>
                <span className="text-xs text-slate-400">{item.created_at}</span>
              </div>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
                {item.reason_label || item.reason}
              </span>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-800">
              「{item.raw_message}」
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <select
                value={prodVal}
                onChange={e => setSelectedProd(prev => ({ ...prev, [item.id]: e.target.value }))}
                className="flex-1 min-w-[200px] px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
              >
                {data.products.map(p => (
                  <option key={p.id} value={p.id}>
                    [#{p.code}] {p.name} (${p.sell_price})
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-500">數量</span>
                <input
                  type="number"
                  min={1}
                  value={qtyVal}
                  onChange={e => setSelectedQty(prev => ({ ...prev, [item.id]: Math.max(1, Number(e.target.value) || 1) }))}
                  className="w-20 px-2.5 py-2 border border-slate-200 rounded-lg text-sm text-center"
                />
              </div>

              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => resolve(item.id, 'approve', item.suggested_product_id, item.suggested_qty)}
                className="px-4 py-2 rounded-lg bg-[#06c755] hover:bg-[#05a847] text-white text-sm font-semibold disabled:opacity-50"
              >
                確認入帳
              </button>

              <button
                type="button"
                disabled={busyId === item.id}
                onClick={() => resolve(item.id, 'ignore', item.suggested_product_id, item.suggested_qty)}
                className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium disabled:opacity-50"
              >
                標記忽略
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
