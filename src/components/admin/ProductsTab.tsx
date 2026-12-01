'use client';

import { useMemo, useState } from 'react';
import type { BootstrapPayload, NoteImportEntry, Product, ProductStatus } from '@/lib/types';
import { fmtMoney, formatListingDate } from '@/lib/receipt';

interface Props {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

const THUMB_META: Record<string, { emoji: string; bg: string }> = {
  soap: { emoji: '💊', bg: 'bg-amber-50 text-amber-700' },
  shrimp: { emoji: '🍢', bg: 'bg-orange-50 text-orange-700' },
  mango: { emoji: '🫐', bg: 'bg-purple-50 text-purple-700' },
  apple: { emoji: '🍎', bg: 'bg-rose-50 text-rose-700' },
  cake: { emoji: '🍰', bg: 'bg-yellow-50 text-yellow-700' },
  box: { emoji: '📦', bg: 'bg-slate-100 text-slate-700' }
};

const STATUS_BADGE: Record<ProductStatus, { label: string; cls: string }> = {
  draft: { label: 'AI 草稿待補成本', cls: 'bg-amber-100 text-amber-800' },
  open: { label: '開團收單中', cls: 'bg-emerald-100 text-emerald-800' },
  closed: { label: '已結團', cls: 'bg-slate-200 text-slate-700' },
  arrived: { label: '已到貨', cls: 'bg-blue-100 text-blue-800' },
  completed: { label: '已結案', cls: 'bg-slate-100 text-slate-500' }
};

export function ProductsTab({ data, onRefresh, onToast }: Props) {
  const [search, setSearch] = useState('');
  const [editModal, setEditModal] = useState<{ open: boolean; product: Product | null }>({ open: false, product: null });
  const [form, setForm] = useState({
    code: '',
    name: '',
    description: '',
    cost_price: 0,
    sell_price: 0,
    supplier_id: '',
    show_image: true,
    image_url: null as string | null,
    thumb: 'box',
    status: 'open' as ProductStatus
  });
  const [saving, setSaving] = useState(false);

  // LINE Note AI Import Modal State
  const [noteModal, setNoteModal] = useState<Product | null>(null);
  const [noteText, setNoteText] = useState('');
  const [noteImageBase64, setNoteImageBase64] = useState<string | null>(null);
  const [noteImageMime, setNoteImageMime] = useState<string | null>(null);
  const [noteEntries, setNoteEntries] = useState<NoteImportEntry[]>([]);
  const [noteParsing, setNoteParsing] = useState(false);
  const [noteImporting, setNoteImporting] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.products;
    return data.products.filter(
      p => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)
    );
  }, [data.products, search]);

  function openNewModal() {
    const nextNum = data.products.length + 1;
    setForm({
      code: `A${String(nextNum).padStart(2, '0')}`,
      name: '',
      description: '',
      cost_price: 0,
      sell_price: 0,
      supplier_id: data.suppliers[0]?.id || '',
      show_image: true,
      image_url: null,
      thumb: 'box',
      status: 'open'
    });
    setEditModal({ open: true, product: null });
  }

  function openEditModal(p: Product) {
    setForm({
      code: p.code,
      name: p.name,
      description: p.description,
      cost_price: p.cost_price,
      sell_price: p.sell_price,
      supplier_id: p.supplier_id || '',
      show_image: p.show_image,
      image_url: p.image_url,
      thumb: p.thumb || 'box',
      status: p.status
    });
    setEditModal({ open: true, product: p });
  }

  function handleImageUpload(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setForm(prev => ({ ...prev, image_url: String(reader.result || ''), show_image: true }));
    };
    reader.readAsDataURL(file);
  }

  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim() || !form.code.trim()) {
      onToast('請填寫商品編號與完整品名');
      return;
    }
    setSaving(true);
    try {
      const url = editModal.product ? `/api/admin/products/${editModal.product.id}` : '/api/admin/products';
      const method = editModal.product ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          supplier_id: form.supplier_id || null,
          cost_price: Number(form.cost_price) || 0,
          sell_price: Number(form.sell_price) || 0
        })
      });
      if (!res.ok) throw new Error('儲存失敗');
      setEditModal({ open: false, product: null });
      onToast(editModal.product ? '商品已更新' : '新商品已上架');
      await onRefresh();
    } catch {
      onToast('儲存商品失敗，請稍後再試');
    } finally {
      setSaving(false);
    }
  }

  async function toggleArrived(p: Product) {
    const nextStatus: ProductStatus = p.status === 'arrived' ? 'open' : 'arrived';
    const res = await fetch(`/api/admin/products/${p.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus })
    });
    if (res.ok) {
      onToast(nextStatus === 'arrived' ? `【${p.name}】已標記到貨，訂單自動轉為可取貨` : `【${p.name}】已切回待叫貨／收單中`);
      await onRefresh();
    }
  }

  async function toggleCustomerPickup(productId: string, customerId: string, customerName: string) {
    const res = await fetch('/api/admin/orders/toggle-pickup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: productId, customer_id: customerId })
    });
    if (res.ok) {
      const json = await res.json();
      onToast(`${customerName} 已切換為「${json.fulfillment_status === 'picked_up' ? '已取貨' : '待取貨'}」`);
      await onRefresh();
    }
  }

  async function copyGroupPost(p: Product) {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const link = `${origin}/liff/products/${encodeURIComponent(p.code)}`;
    const text = `[#${p.code}] ${p.name}\n💰 團購價：NT$ ${p.sell_price}\n${p.description ? p.description + '\n' : ''}\n👇 留言 +1 或直接點連結下單：\n${link}`;
    try {
      await navigator.clipboard.writeText(text);
      onToast(`已複製 [#${p.code}] 團購貼文（含一鍵 +1 連結）`);
    } catch {
      onToast('無法自動複製，請手動選取');
    }
  }

  function handleNoteScreenshot(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const match = res.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        setNoteImageMime(match[1]);
        setNoteImageBase64(match[2]);
      }
    };
    reader.readAsDataURL(file);
  }

  async function parseNote() {
    if (!noteModal) return;
    if (!noteText.trim() && !noteImageBase64) {
      onToast('請貼上記事本留言文字或上傳截圖');
      return;
    }
    setNoteParsing(true);
    try {
      const res = await fetch(`/api/admin/products/${noteModal.id}/import-note`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'parse',
          text: noteText,
          imageBase64: noteImageBase64,
          imageMimeType: noteImageMime
        })
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '解析失敗');
      setNoteEntries(json.entries || []);
      onToast(`AI 已解析出 ${(json.entries || []).length} 筆喊單紀錄，請確認後匯入`);
    } catch {
      onToast('AI 解析失敗，請確認格式');
    } finally {
      setNoteParsing(false);
    }
  }

  async function commitNoteEntries() {
    if (!noteModal || noteEntries.length === 0) return;
    setNoteImporting(true);
    try {
      const res = await fetch(`/api/admin/products/${noteModal.id}/import-note`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'commit', entries: noteEntries })
      });
      if (!res.ok) throw new Error('匯入失敗');
      onToast(`已成功匯入 ${noteEntries.length} 筆記事本喊單！`);
      setNoteModal(null);
      setNoteText('');
      setNoteImageBase64(null);
      setNoteEntries([]);
      await onRefresh();
    } catch {
      onToast('匯入失敗');
    } finally {
      setNoteImporting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="搜尋商品全名或編號（如 A01、葉黃素）..."
            className="w-full px-3.5 py-2 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#06c755]"
          />
        </div>
        <button
          type="button"
          onClick={openNewModal}
          className="px-4 py-2 rounded-xl bg-[#06c755] hover:bg-[#05a847] text-white text-sm font-semibold shadow-xs transition"
        >
          ＋ 新增團購商品
        </button>
      </div>

      <div className="space-y-3">
        {filteredProducts.map(p => {
          const prodOrders = data.orders.filter(o => o.product_id === p.id);
          const totalQty = prodOrders.reduce((s, o) => s + o.quantity, 0);
          const supplier = data.suppliers.find(s => s.id === p.supplier_id);
          const st = STATUS_BADGE[p.status] || STATUS_BADGE.open;
          const isArrived = p.status === 'arrived';

          // Aggregate per-customer breakdown
          const byCustMap = new Map<string, { id: string; name: string; qty: number; allPicked: boolean }>();
          for (const o of prodOrders) {
            const c = data.customers.find(x => x.line_user_id === o.customer_line_user_id);
            const cur = byCustMap.get(o.customer_line_user_id) || {
              id: o.customer_line_user_id,
              name: c?.display_name || o.customer_line_user_id,
              qty: 0,
              allPicked: true
            };
            cur.qty += o.quantity;
            if (o.fulfillment_status !== 'picked_up') cur.allPicked = false;
            byCustMap.set(o.customer_line_user_id, cur);
          }
          const custBreakdowns = Array.from(byCustMap.values());
          const thumbInfo = THUMB_META[p.thumb] || THUMB_META.box;

          return (
            <div key={p.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row gap-3 sm:items-start">
                {p.show_image && (
                  <div className="shrink-0">
                    {p.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.image_url}
                        alt={p.name}
                        className="w-16 h-16 rounded-xl object-cover border border-slate-200"
                      />
                    ) : (
                      <div className={`w-16 h-16 rounded-xl flex items-center justify-center text-2xl ${thumbInfo.bg}`}>
                        {thumbInfo.emoji}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-2">
                  {/* Top metadata line */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      #{p.code}
                    </span>
                    <span className="text-slate-400">上架 {formatListingDate(p.created_at)}</span>
                    <span className={`px-2 py-0.5 rounded-full font-semibold ${st.cls}`}>{st.label}</span>
                    <button
                      type="button"
                      onClick={() => toggleArrived(p)}
                      className={`px-2.5 py-0.5 rounded-full font-semibold border transition ${
                        isArrived
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      {isArrived ? '✓ 已到貨（點擊改回待叫貨）' : '📦 待叫貨（點擊標記到貨）'}
                    </button>
                  </div>

                  {/* Full product name without truncation */}
                  <div className="overflow-x-auto">
                    <h3 className="text-base font-bold text-slate-900 whitespace-nowrap">{p.name}</h3>
                  </div>

                  {/* Price & Supplier */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span>售價：<strong className="text-slate-900">{fmtMoney(p.sell_price)}</strong></span>
                    <span>成本：<strong className="text-slate-800">{fmtMoney(p.cost_price)}</strong></span>
                    <span>單件毛利：<strong className="text-emerald-600">{fmtMoney(p.sell_price - p.cost_price)}</strong></span>
                    <span>供應商：<strong>{supplier?.name || '未指定'}</strong></span>
                  </div>

                  {/* Collapsible product description */}
                  {p.description && (
                    <details className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-lg px-3 py-1.5">
                      <summary className="cursor-pointer font-medium text-slate-500 select-none">
                        展開商品介紹文案
                      </summary>
                      <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-slate-700">{p.description}</p>
                    </details>
                  )}

                  {/* Inline total orders + per-customer clickable breakdown */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2">
                    <span className="font-bold text-slate-800 mr-1">目前總喊單: {totalQty}</span>
                    {custBreakdowns.length === 0 ? (
                      <span className="text-slate-400">（尚無客戶喊單）</span>
                    ) : (
                      custBreakdowns.map((c, idx) => (
                        <span key={c.id} className="inline-flex items-center">
                          <button
                            type="button"
                            onClick={() => toggleCustomerPickup(p.id, c.id, c.name)}
                            title="點擊切換已取貨／待取貨"
                            className={`px-2 py-0.5 rounded-md font-medium transition ${
                              c.allPicked
                                ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                            }`}
                          >
                            {c.name}+{c.qty} [{c.allPicked ? '已取貨' : '待取貨'}]
                          </button>
                          {idx < custBreakdowns.length - 1 && <span className="text-slate-300 mx-1">、</span>}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => copyGroupPost(p)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold"
                >
                  📋 複製團購文
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNoteModal(p);
                    setNoteText('');
                    setNoteImageBase64(null);
                    setNoteEntries([]);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold"
                >
                  ✨ 記事本 AI 匯入
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(p)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                >
                  ✏️ 編輯商品
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Product Modal */}
      {editModal.open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={saveProduct}
            className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">{editModal.product ? '編輯商品' : '新增團購商品'}</h3>
              <button
                type="button"
                onClick={() => setEditModal({ open: false, product: null })}
                className="text-slate-400 hover:text-slate-600 text-lg"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">商品編號</label>
                <input
                  required
                  value={form.code}
                  onChange={e => setForm({ ...form, code: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">商品狀態</label>
                <select
                  value={form.status}
                  onChange={e => setForm({ ...form, status: e.target.value as ProductStatus })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                >
                  <option value="open">開團收單中</option>
                  <option value="arrived">已到貨（訂單轉可取貨）</option>
                  <option value="draft">AI 草稿待補成本</option>
                  <option value="closed">已結團</option>
                  <option value="completed">已結案</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">完整商品名稱</label>
              <input
                required
                value={form.name}
                onChange={e => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">團購售價 (NT$)</label>
                <input
                  type="number"
                  min={0}
                  value={form.sell_price}
                  onChange={e => setForm({ ...form, sell_price: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">進貨成本 (NT$)</label>
                <input
                  type="number"
                  min={0}
                  value={form.cost_price}
                  onChange={e => setForm({ ...form, cost_price: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">供應商</label>
              <select
                value={form.supplier_id}
                onChange={e => setForm({ ...form, supplier_id: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
              >
                <option value="">未指定</option>
                {data.suppliers.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">商品介紹文案（商品頁預設收合）</label>
              <textarea
                rows={3}
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.show_image}
                  onChange={e => setForm({ ...form, show_image: e.target.checked })}
                />
                在商品卡片顯示縮圖
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="file"
                  accept="image/*"
                  onChange={e => handleImageUpload(e.target.files?.[0])}
                  className="text-xs text-slate-600"
                />
                {form.image_url && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, image_url: null })}
                    className="text-xs text-red-600 hover:underline"
                  >
                    移除圖片
                  </button>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditModal({ open: false, product: null })}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-sm font-medium"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg bg-[#06c755] hover:bg-[#05a847] text-white text-sm font-semibold disabled:opacity-50"
              >
                {saving ? '儲存中...' : '儲存商品'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* LINE Note AI Import Modal */}
      {noteModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900">✨ LINE 記事本 AI 批次匯入</h3>
                <p className="text-xs text-slate-500 mt-0.5">[#{noteModal.code}] {noteModal.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setNoteModal(null)}
                className="text-slate-400 hover:text-slate-600 text-lg"
              >
                ✕
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600">
                貼上 LINE 記事本留言文字（例如：Peggi：+2）
              </label>
              <textarea
                rows={4}
                value={noteText}
                onChange={e => setNoteText(e.target.value)}
                placeholder={'Peggi：+2\nAlax：我要1盒\n小美：+3'}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-600">或上傳記事本留言截圖（Gemini 多模態辨識）</label>
              <input
                type="file"
                accept="image/*"
                onChange={e => handleNoteScreenshot(e.target.files?.[0])}
                className="text-xs text-slate-600"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={noteParsing}
                onClick={parseNote}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {noteParsing ? 'AI 解析中...' : '1. AI 解析留言名單'}
              </button>
            </div>

            {noteEntries.length > 0 && (
              <div className="border border-indigo-100 bg-indigo-50/40 rounded-xl p-3 space-y-2">
                <div className="text-xs font-bold text-indigo-900">預覽解析結果（共 {noteEntries.length} 筆）</div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {noteEntries.map((ent, idx) => (
                    <div key={idx} className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs">
                      <span className="font-semibold text-slate-800">{ent.display_name}</span>
                      <span className="text-slate-500">數量：+{ent.quantity}</span>
                      <button
                        type="button"
                        onClick={() => setNoteEntries(prev => prev.filter((_, i) => i !== idx))}
                        className="text-red-500 hover:underline"
                      >
                        移除
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={noteImporting}
                  onClick={commitNoteEntries}
                  className="w-full py-2 rounded-lg bg-[#06c755] hover:bg-[#05a847] text-white text-sm font-semibold disabled:opacity-50"
                >
                  {noteImporting ? '匯入中...' : '2. 確認批次匯入訂單'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
