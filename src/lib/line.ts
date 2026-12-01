import crypto from 'crypto';

/**
 * 驗證 LINE Messaging API Webhook 簽章 (X-Line-Signature HMAC-SHA256)
 */
export function verifyLineSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.LINE_CHANNEL_SECRET;
  if (!secret || !signature) return false;
  const hash = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('base64');
  try {
    return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(signature));
  } catch {
    return false;
  }
}

/**
 * 輕量規則預過濾：避免 200 人群組純閒聊消耗 Gemini Token
 */
export function shouldInvokeOrderAI(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 200) return false;
  return /([+＋-－]\s*\d|改|取消|不要了|不要|我要|幫我|再加|加購|收\s*\d|\d\s*(盒|包|罐|組|個|瓶|份|袋|條|箱))/i.test(t);
}

/**
 * 透過 LINE Messaging API 取得群組成員最新暱稱與頭像
 */
export async function getGroupMemberProfile(
  groupId: string,
  userId: string
): Promise<{ displayName: string; pictureUrl?: string } | null> {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) return null;
  try {
    const res = await fetch(
      `https://api.line.me/v2/bot/group/${encodeURIComponent(groupId)}/member/${encodeURIComponent(userId)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return { displayName: data.displayName || userId, pictureUrl: data.pictureUrl };
  } catch {
    return null;
  }
}

/**
 * 向 LINE API 驗證 LIFF idToken，確保客戶只能存取自己的訂單
 */
export async function verifyLiffIdToken(
  idToken: string
): Promise<{ lineUserId: string; displayName: string; pictureUrl?: string } | null> {
  const channelId = process.env.LINE_LOGIN_CHANNEL_ID;
  if (!channelId || !idToken) return null;
  try {
    const body = new URLSearchParams({ id_token: idToken, client_id: channelId });
    const res = await fetch('https://api.line.me/oauth2/v2.1/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.sub) return null;
    return {
      lineUserId: data.sub as string,
      displayName: (data.name as string) || data.sub,
      pictureUrl: data.picture as string | undefined
    };
  } catch {
    return null;
  }
}
