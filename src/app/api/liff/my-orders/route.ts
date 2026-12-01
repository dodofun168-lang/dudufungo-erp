import { NextRequest, NextResponse } from 'next/server';
import { verifyLiffIdToken } from '@/lib/line';
import { ensureCustomer, getBootstrapData } from '@/lib/store';

/**
 * GET /api/liff/my-orders
 * - 正式模式（設定 LINE_LOGIN_CHANNEL_ID）：驗證 Authorization: Bearer <idToken>，只回傳該客戶自己的訂單（保護隱私）。
 * - Demo / 預覽模式：允許透過 ?customerId= 或 ?q= 查詢測試客戶。
 */
export async function GET(req: NextRequest) {
  const data = await getBootstrapData();
  const liffConfigured = Boolean(process.env.LINE_LOGIN_CHANNEL_ID);
  const authHeader = req.headers.get('authorization');

  if (liffConfigured && authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const verified = await verifyLiffIdToken(token);
    if (!verified) {
      return NextResponse.json({ error: '無效的 LINE 登入憑證，請重新開啟頁面' }, { status: 401 });
    }
    const customer = await ensureCustomer({
      line_user_id: verified.lineUserId,
      display_name: verified.displayName,
      picture_url: verified.pictureUrl
    });
    const orders = data.orders.filter(o => o.customer_line_user_id === customer.line_user_id);
    return NextResponse.json({
      auth_mode: 'line_liff',
      customer,
      orders,
      products: data.products,
      settings: {
        store_name: data.settings.store_name,
        pickup_note: data.settings.pickup_note,
        receipt_phone: data.settings.receipt_phone
      }
    });
  }

  if (liffConfigured && !req.nextUrl.searchParams.get('preview')) {
    return NextResponse.json({ error: '需要透過 LINE LIFF 登入驗證' }, { status: 401 });
  }

  // Demo / Seller Preview Mode
  const customerId = req.nextUrl.searchParams.get('customerId');
  const q = (req.nextUrl.searchParams.get('q') || '').trim().toLowerCase();

  let customer = customerId
    ? data.customers.find(c => c.line_user_id === customerId)
    : undefined;

  if (!customer && q) {
    customer =
      data.customers.find(c => c.display_name.toLowerCase() === q) ||
      data.customers.find(c => c.display_name.toLowerCase().includes(q));
  }

  if (!customer && !q) {
    customer = data.customers[0];
  }

  const orders = customer
    ? data.orders.filter(o => o.customer_line_user_id === customer.line_user_id)
    : [];

  return NextResponse.json({
    auth_mode: 'demo_preview',
    customer: customer || null,
    customers: data.customers.map(c => ({
      line_user_id: c.line_user_id,
      display_name: c.display_name
    })),
    orders,
    products: data.products,
    settings: {
      store_name: data.settings.store_name,
      pickup_note: data.settings.pickup_note,
      receipt_phone: data.settings.receipt_phone
    }
  });
}
