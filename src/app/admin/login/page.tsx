'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { getSupabaseBrowser } from '@/lib/supabase';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const hasSupabase = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const sb = getSupabaseBrowser();
      if (!sb) {
        router.push('/admin');
        return;
      }
      const { error: authErr } = await sb.auth.signInWithPassword({ email, password });
      if (authErr) {
        setError(authErr.message);
      } else {
        router.push('/admin');
      }
    } catch {
      setError('登入失敗，請稍後再試');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-5">
        <div className="text-center space-y-1">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#06c755] text-white font-bold text-xl">
            嘟
          </div>
          <h1 className="text-xl font-bold text-slate-900">嘟嘟FUN購 賣家後台</h1>
          <p className="text-xs text-slate-500">LINE 團購 AI 自動化進銷存系統</p>
        </div>

        {!hasSupabase && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3 text-xs space-y-2">
            <div className="font-semibold">目前為本機 Demo 展示模式（尚未設定 Supabase 金鑰）</div>
            <p className="text-emerald-700">
              您可以直接免登入進入後台體驗所有功能，待填入 <code>.env.local</code> 後自動啟用正式帳號驗證。
            </p>
            <button
              type="button"
              onClick={() => router.push('/admin')}
              className="w-full py-2 rounded-lg bg-[#06c755] hover:bg-[#05a847] text-white font-semibold text-sm transition"
            >
              直接進入賣家後台（Demo 模式）
            </button>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">賣家 Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="seller@example.com"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#06c755]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">密碼</label>
            <input
              type="password"
              required
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#06c755]"
            />
          </div>
          {error && <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm disabled:opacity-60 transition"
          >
            {loading ? '登入中...' : '登入賣家後台'}
          </button>
        </form>
      </div>
    </div>
  );
}
