'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { BootstrapPayload, Customer, FulfillmentStatus, Order } from '@/lib/types';
import {
  buildReadyReceiptData,
  buildReceiptPaperHTML,
  fmtMoney,
  getOrderItemLabel,
  renderCustomerTableCanvas
} from '@/lib/receipt';

interface Props {
  data: BootstrapPayload;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

const STATUS_RANK: Record<FulfillmentStatus, number> = {
  ready: 0,
  pending: 1,
  picked_up: 2
};

function InlineNoteInput({
  orderId,
  initialValue,
  onSave
}: {
  orderId: string;
  initialValue: string;
  onSave: (orderId: string, val: string) => Promise<void>;
}) {
  const [val, setVal] = useState(initialValue);
  useEffect(() => {
    setVal(initialValue);
  }, [initialValue]);

  return (
    <input
      type="text"
      value={val}
      onChange={e => setVal(e.target.value)}
      onBlur={() => {
        if (val !== initialValue) {
          void onSave(orderId, val);
        }
      }}
      placeholder="賣家備註..."
      className="w-32 sm:w-40 px-2 py-1 border border-slate-200 rounded-md text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#06c755]"
    />
  );
}

export function OrdersTab({ data, onRefresh, onToast }: Props) {
  const [subTab, setSubTab] = useState<'byCustomer' | 'byProduct'>('byCustomer');
  const [tableModalCustomer, setTableModalCustomer] = useState<Customer | null>(null);
  const [receiptModalCustomer, setReceiptModalCustomer] = useState<Customer | null>(null);
  const [tableImgUrl, setTableImgUrl] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Render 902 Canvas whenever tableModalCustomer changes
  useEffect(() => {
    if (!tableModalCustomer) {
      setTableImgUrl('');
      return;
    }
    const canvas = canvasRef.current || document.createElement('canvas');
    const rData = buildReadyReceiptData(tableModalCustomer, data.orders, data.products);
    renderCustomerTableCanvas(canvas, rData, data.settings.store_name);
    setTableImgUrl(canvas.toDataURL('image/png'));
  }, [tableModalCustomer, data.orders, data.products, data.settings.store_name]);

  async function updateFulfillment(orderId: string, status: FulfillmentStatus) {
    const res = await fetch(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fulfillment_status: status })
    });
    if (res.ok) {
      onToast(
        status === 'picked_up'
          ? '已標記取貨（已計入所屬月份獲利）'
          : status === 'ready'
            ? '已改為可取貨'
            : '已改為待到貨'
      );
      await onRefresh();
    }
  }

  async function saveNote(orderId: string, seller_note: string) {
    const res = await fetch(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ seller_note })
    });
    if (res.ok) {
      onToast('備註已儲存');
      await onRefresh();
    }
  }

  async function copyTableImageToClipboard() {
    if (!tableModalCustomer) return;
    try {
      const canvas = document.createElement('canvas');
      const rData = buildReadyReceiptData(tableModalCustomer, data.orders, data.products);
      renderCustomerTableCanvas(canvas, rData, data.settings.store_name);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('無法產生圖片');
      if (navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        onToast('✂️ 已複製明細表圖片！可直接於 LINE 對話框貼上');
      } else {
        onToast('此瀏覽器不支援直接寫入剪貼簿，請長按或右鍵複製圖片');
      }
    } catch {
      onToast('複製圖片失敗，請直接右鍵或長按圖片複製');
    }
  }

  function printThermalReceipt(customer: Customer) {
    const rData = buildReadyReceiptData(customer, data.orders, data.products);
    const html = buildReceiptPaperHTML(rData, data.settings);
    const area = document.getElementById('thermal-print-area');
    if (area) {
      area.innerHTML = html;
      window.print();
    }
  }

  // Group orders by customer
  const customerGroups = useMemo(() => {
    return data.customers
      .map(c => {
        const orders = data.orders
          .filter(o => o.customer_line_user_id === c.line_user_id)
          .sort((a, b) => STATUS_RANK[a.fulfillment_status] - STATUS_RANK[b.fulfillment_status]);
        const readyOrders = orders.filter(o => o.fulfillment_status === 'ready');
        const readyQty = readyOrders.reduce((s, o) => s + o.quantity, 0);
        const readyAmt = readyOrders.reduce((s, o) => s + o.quantity * o.unit_price, 0);
        return { customer: c, orders, readyQty, readyAmt };
      })
      .filter(g => g.orders.length > 0);
  }, [data.customers, data.orders]);

  // Group orders by product (including manual custom items as 【手動加購】品名)
  const productGroups = useMemo(() => {
    const map = new Map<string, { key: string; title: string; isManual: boolean; orders: Order[] }>();
    for (const o of data.orders) {
      const isManual = !o.product_id;
      const key = o.product_id || `manual::${o.custom_name || '現場加購'}`;
      const title = isManual
        ? `【手動加購】${o.custom_name || '現場加購'}`
        : getOrderItemLabel(o, data.products);
      const cur = map.get(key) || { key, title, isManual, orders: [] };
      cur.orders.push(o);
      map.set(key, cur);
    }
    return Array.from(map.values()).map(g => ({
      ...g,
      orders: g.orders.sort((a, b) => STATUS_RANK[a.fulfillment_status] - STATUS_RANK[b.fulfillment_status])
    }));
  }, [data.orders, data.products]);

  return (
    <div className="space-y-4">
      <canvas ref={canvasRef} className="hidden" />

      {/* Sub-tabs only: 依客戶檢視對帳 / 依商品檢視發貨 */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSubTab('byCustomer')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
            subTab === 'byCustomer'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          依客戶檢視對帳
        </button>
        <button
          type="button"
          onClick={() => setSubTab('byProduct')}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition ${
            subTab === 'byProduct'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          依商品檢視發貨
        </button>
      </div>

      {subTab === 'byCustomer' ? (
        <div className="space-y-4">
          {customerGroups.map(({ customer, orders, readyQty, readyAmt }) => (
            <div key={customer.line_user_id} className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-sm">
                    {customer.display_name.slice(0, 1)}
                  </div>
                  <div>
                    <div className="font-bold text-slate-900">{customer.display_name}</div>
                    <div className="text-xs text-slate-500">
                      共 {orders.length} 筆明細 {readyQty > 0 ? `・可取貨 ${readyQty} 件 (${fmtMoney(readyAmt)})` : '・目前無可取貨商品'}
                    </div>
                  </div>
                </div>

                {readyQty > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTableModalCustomer(customer)}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs"
                    >
                      ✂️ 可取貨明細表 ({readyQty}件·${readyAmt})
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptModalCustomer(customer)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold shadow-xs"
                    >
                      🖨️ 小票列印
                    </button>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 text-left">
                      <th className="py-2 pr-3">商品明細</th>
                      <th className="py-2 pr-3 text-right">數量</th>
                      <th className="py-2 pr-3 text-right">金額</th>
                      <th className="py-2 pr-3">備註</th>
                      <th className="py-2 text-right">發貨狀態</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.map(o => {
                      const isPicked = o.fulfillment_status === 'picked_up';
                      return (
                        <tr key={o.id} className={isPicked ? 'line-through opacity-60 bg-slate-50/50' : ''}>
                          <td className="py-2.5 pr-3 font-medium text-slate-800">
                            {getOrderItemLabel(o, data.products)}
                            {o.source_type === 'manual' && (
                              <span className="ml-1.5 inline-block no-underline text-[10px] px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 font-semibold">
                                手動加購
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 pr-3 text-right whitespace-nowrap">{o.quantity}</td>
                          <td className="py-2.5 pr-3 text-right font-semibold whitespace-nowrap">
                            {fmtMoney(o.quantity * o.unit_price)}
                          </td>
                          <td className="py-2.5 pr-3">
                            {isPicked ? (
                              <span className="text-slate-400">{o.seller_note || '—'}</span>
                            ) : (
                              <InlineNoteInput orderId={o.id} initialValue={o.seller_note || ''} onSave={saveNote} />
                            )}
                          </td>
                          <td className="py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden bg-white">
                              {(['pending', 'ready', 'picked_up'] as FulfillmentStatus[]).map(st => {
                                const labels: Record<FulfillmentStatus, string> = {
                                  pending: '待到貨',
                                  ready: '可取貨',
                                  picked_up: '已取貨'
                                };
                                const active = o.fulfillment_status === st;
                                const activeCls =
                                  st === 'picked_up'
                                    ? 'bg-emerald-600 text-white'
                                    : st === 'ready'
                                      ? 'bg-blue-600 text-white'
                                      : 'bg-slate-700 text-white';
                                return (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() => updateFulfillment(o.id, st)}
                                    className={`px-2 py-1 text-[11px] font-semibold transition ${
                                      active ? activeCls : 'text-slate-600 hover:bg-slate-50'
                                    }`}
                                  >
                                    {labels[st]}
                                  </button>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {productGroups.map(g => {
            const totalQty = g.orders.reduce((s, o) => s + o.quantity, 0);
            return (
              <div key={g.key} className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-900">{g.title}</div>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                    總計 {totalQty} 件
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 text-left">
                        <th className="py-2 pr-3">客戶</th>
                        <th className="py-2 pr-3 text-right">數量</th>
                        <th className="py-2 pr-3 text-right">金額</th>
                        <th className="py-2 pr-3">備註</th>
                        <th className="py-2 text-right">發貨狀態</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {g.orders.map(o => {
                        const cust = data.customers.find(c => c.line_user_id === o.customer_line_user_id);
                        const isPicked = o.fulfillment_status === 'picked_up';
                        return (
                          <tr key={o.id} className={isPicked ? 'line-through opacity-60 bg-slate-50/50' : ''}>
                            <td className="py-2.5 pr-3 font-semibold text-slate-900">
                              {cust?.display_name || o.customer_line_user_id}
                            </td>
                            <td className="py-2.5 pr-3 text-right">{o.quantity}</td>
                            <td className="py-2.5 pr-3 text-right font-semibold">{fmtMoney(o.quantity * o.unit_price)}</td>
                            <td className="py-2.5 pr-3">
                              {isPicked ? (
                                <span className="text-slate-400">{o.seller_note || '—'}</span>
                              ) : (
                                <InlineNoteInput orderId={o.id} initialValue={o.seller_note || ''} onSave={saveNote} />
                              )}
                            </td>
                            <td className="py-2.5 text-right whitespace-nowrap">
                              <div className="inline-flex rounded-lg border border-slate-200 overflow-hidden bg-white">
                                {(['pending', 'ready', 'picked_up'] as FulfillmentStatus[]).map(st => {
                                  const labels: Record<FulfillmentStatus, string> = {
                                    pending: '待到貨',
                                    ready: '可取貨',
                                    picked_up: '已取貨'
                                  };
                                  const active = o.fulfillment_status === st;
                                  const activeCls =
                                    st === 'picked_up'
                                      ? 'bg-emerald-600 text-white'
                                      : st === 'ready'
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-slate-700 text-white';
                                  return (
                                    <button
                                      key={st}
                                      type="button"
                                      onClick={() => updateFulfillment(o.id, st)}
                                      className={`px-2 py-1 text-[11px] font-semibold transition ${
                                        active ? activeCls : 'text-slate-600 hover:bg-slate-50'
                                      }`}
                                    >
                                      {labels[st]}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Standalone 902.jpg Canvas Table Image Modal (ONLY image + scissors copy button) */}
      {tableModalCustomer && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-3xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">
                ✂️ {tableModalCustomer.display_name} — 可取貨明細表
              </h3>
              <button
                type="button"
                onClick={() => setTableModalCustomer(null)}
                className="text-slate-400 hover:text-slate-600 text-lg"
              >
                ✕
              </button>
            </div>
            <div className="bg-slate-100 rounded-xl p-3 flex justify-center overflow-x-auto">
              {tableImgUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={tableImgUrl} alt="可取貨明細表" className="max-w-full rounded shadow-xs" />
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTableModalCustomer(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-sm font-medium"
              >
                關閉
              </button>
              <button
                type="button"
                onClick={copyTableImageToClipboard}
                className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
              >
                ✂️ 剪下複製圖片
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standalone 58mm Thermal Receipt Print Modal */}
      {receiptModalCustomer && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">
                🖨️ {receiptModalCustomer.display_name} — 58mm 小票預覽
              </h3>
              <button
                type="button"
                onClick={() => setReceiptModalCustomer(null)}
                className="text-slate-400 hover:text-slate-600 text-lg"
              >
                ✕
              </button>
            </div>
            <div
              className="bg-slate-100 rounded-xl py-4 flex justify-center overflow-y-auto max-h-[60vh]"
              dangerouslySetInnerHTML={{
                __html: buildReceiptPaperHTML(
                  buildReadyReceiptData(receiptModalCustomer, data.orders, data.products),
                  data.settings
                )
              }}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReceiptModalCustomer(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-sm font-medium"
              >
                關閉
              </button>
              <button
                type="button"
                onClick={() => printThermalReceipt(receiptModalCustomer)}
                className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
              >
                🖨️ 一鍵列印小票
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
