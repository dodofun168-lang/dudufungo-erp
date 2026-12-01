'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import type { Product } from '@/lib/types';
import { fmtMoney } from '@/lib/receipt';

function LiffProductOrderInner() {
  const params = useParams<{ code: string }>();
  const code = decodeURIComponent(params.code || '').toUpperCase();

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [qty, setQty] = useState(1);
  const [customerName, setCustomerName] = useState('');
  const [idToken, setIdToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/admin/bootstrap', { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          const found = (json.products as Product[]).find(p => p.code.toUpperCase() === code);
          setProduct(found || null);
        }
      } finally {
        setLoading(false);
      }
    })();

    const liffId = process.env.NEXT_PUBLIC_LINE_LIFF_ID;
    if (liffId) {
      (async () => {
        try {
          const liff = (await import('@line/liff')).default;
          await liff.init({ liffId });
          if (liff.isLoggedIn()) {
            setIdToken(liff.getIDToken());
          }
        } catch {
          // fallback to name input
        }
      })();
    }
  }, [code]);

  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    setError('');
    setSubmitting(true);
    try {
      const headers: HeadersInit = { 'Content-Type': 'application/json' };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const res = await fetch('/api/liff/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          product_code: product.code,
          quantity: qty,
          customer_name: customerName
        })
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || '下單失敗');
      } else {
        setDoneMsg(`✅ 已成功登記「${product.name}」× ${qty}！到貨後即可取貨付款。`);
      }
    } catch {
      setError('網路異常，請稍後再試');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        載入商品資訊中...
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-sm w-full text-center space-y-3">
          <div className="text-2xl">🔍</div>
          <div className="font-bold text-slate-900">找不到編號 #{code} 的團購商品</div>
          <Link href="/liff/orders" className="inline-block text-xs text-[#06c755] font-semibold hover:underline">
            查看我的取貨清單 →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-6 px-4">
      <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="space-y-1">
          <span className="inline-block font-mono text-xs font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
            #{product.code}
          </span>
          <h1 className="text-lg font-bold text-slate-900">{product.name}</h1>
          <div className="text-2xl font-extrabold text-[#06c755]">{fmtMoney(product.sell_price)}</div>
        </div>

        {product.image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image_url}
            alt={product.name}
            className="w-full max-h-60 object-cover rounded-xl border border-slate-100"
          />
        )}

        {product.description && (
          <p className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3 whitespace-pre-wrap leading-relaxed">
            {product.description}
          </p>
        )}

        {doneMsg ? (
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center space-y-3">
            <div className="text-sm font-bold text-emerald-800">{doneMsg}</div>
            <Link
              href="/liff/orders"
              className="inline-block px-4 py-2 rounded-lg bg-[#06c755] text-white text-xs font-semibold"
            >
              前往查看我的取貨清單
            </Link>
          </div>
        ) : (
          <form onSubmit={submitOrder} className="space-y-3 pt-1">
            {!idToken && (
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">您的 LINE 暱稱</label>
                <input
                  required
                  value={customerName}
                  onChange={e => setCustomerName(e.target.value)}
                  placeholder="請輸入與群組相同的 LINE 暱稱"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">喊單數量</label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setQty(q => Math.max(1, q - 1))}
                  className="w-10 h-10 rounded-lg border border-slate-200 text-lg font-bold"
                >
                  −
                </button>
                <span className="text-xl font-bold w-10 text-center">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty(q => Math.min(99, q + 1))}
                  className="w-10 h-10 rounded-lg border border-slate-200 text-lg font-bold"
                >
                  ＋
                </button>
                <span className="ml-auto text-sm font-bold text-slate-700">
                  小計 {fmtMoney(qty * product.sell_price)}
                </span>
              </div>
            </div>

            {error && (
              <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#06c755] hover:bg-[#05a847] text-white font-bold text-sm transition disabled:opacity-50"
            >
              {submitting ? '登記中...' : `一鍵 +${qty} 登記團購（取貨付款）`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function LiffProductOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
          載入商品資訊中...
        </div>
      }
    >
      <LiffProductOrderInner />
    </Suspense>
  );
}
