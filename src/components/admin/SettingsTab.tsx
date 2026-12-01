'use client';

import { useState } from 'react';
import type { AppSettings } from '@/lib/types';

interface Props {
  mode: 'supabase' | 'demo';
  settings: AppSettings;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function SettingsTab({ mode, settings, onRefresh, onToast }: Props) {
  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);

  async function save(patch?: Partial<AppSettings>) {
    setSaving(true);
    try {
      const next = { ...form, ...(patch || {}) };
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next)
      });
      if (!res.ok) throw new Error('儲存失敗');
      setForm(next);
      onToast('系統設定已儲存');
      await onRefresh();
    } catch {
      onToast('儲存設定失敗');
    } finally {
      setSaving(false);
    }
  }

  async function resetDemo() {
    if (!confirm('確定要將本機 Demo 測試資料重置為初始 4 位客人 × 5 件商品狀態嗎？')) return;
    await fetch('/api/admin/bootstrap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reset_demo' })
    });
    onToast('已重置 Demo 測試資料');
    await onRefresh();
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-900">LINE 群組與賣家身分綁定</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              僅監聽指定團購群組；開啟偵測模式後於群組輸入 <code>/綁定賣家</code> 即可自動寫入賣家 ID。
            </p>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full font-semibold bg-emerald-50 text-emerald-700">
            {mode === 'supabase' ? 'Supabase 正式連線' : '本機 Demo 模式'}
          </span>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">團購群組名稱</label>
            <input
              value={form.group_name}
              onChange={e => setForm({ ...form, group_name: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">LINE Target Group ID</label>
            <input
              value={form.target_group_id}
              onChange={e => setForm({ ...form, target_group_id: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono text-xs"
            />
          </div>
        </div>

        <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl p-3">
          <div>
            <div className="text-sm font-semibold text-slate-800"><code>/綁定賣家</code> 群組指令偵測模式</div>
            <div className="text-xs text-slate-500">開啟後，賣家或小幫手於群組發送 /綁定賣家 即可自動加入白名單</div>
          </div>
          <button
            type="button"
            onClick={() => save({ binding_detect_mode: !form.binding_detect_mode })}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              form.binding_detect_mode
                ? 'bg-[#06c755] text-white'
                : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
            }`}
          >
            {form.binding_detect_mode ? '偵測中（點擊關閉）' : '已關閉（點擊開啟）'}
          </button>
        </div>

        <div>
          <div className="text-xs font-medium text-slate-600 mb-1.5">已綁定賣家 / 小幫手白名單</div>
          <div className="space-y-1.5">
            {form.sellers.map(s => (
              <div key={s.id} className="flex items-center justify-between text-xs bg-slate-50 border border-slate-100 rounded-lg px-3 py-2">
                <span className="font-semibold text-slate-800">{s.name}</span>
                <span className="font-mono text-slate-400">{s.id}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
        <div>
          <h2 className="font-bold text-slate-900">門市取貨說明與 58mm 小票設定</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            全站採現場取貨付款模式，以下設定將同步顯示於客戶 LIFF 取貨頁及 58mm 熱感應小票。
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">商店名稱（小票抬頭）</label>
            <input
              value={form.store_name}
              onChange={e => setForm({ ...form, store_name: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">聯絡電話（小票頁尾第 2 行）</label>
            <input
              value={form.receipt_phone}
              onChange={e => setForm({ ...form, receipt_phone: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">小票頁尾歡迎詞（小票頁尾第 1 行）</label>
          <input
            value={form.receipt_footer}
            onChange={e => setForm({ ...form, receipt_footer: e.target.value })}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">客戶 LIFF 取貨說明（取貨付款）</label>
          <textarea
            rows={2}
            value={form.pickup_note}
            onChange={e => setForm({ ...form, pickup_note: e.target.value })}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
          />
        </div>

        <div className="flex items-center justify-between pt-2">
          {mode === 'demo' ? (
            <button
              type="button"
              onClick={resetDemo}
              className="px-3.5 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold"
            >
              重置 Demo 測試資料
            </button>
          ) : (
            <div />
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => save()}
            className="px-5 py-2 rounded-lg bg-[#06c755] hover:bg-[#05a847] text-white text-sm font-semibold disabled:opacity-50"
          >
            {saving ? '儲存中...' : '儲存設定'}
          </button>
        </div>
      </div>
    </div>
  );
}
