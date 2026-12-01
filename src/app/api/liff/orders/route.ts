import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyLiffIdToken } from '@/lib/line';
import { createOrder, ensureCustomer, getBootstrapData } from '@/lib/store';

const schema = z.object({
  product_code: z.string().min(1),
  quantity: z.coerce.number().int().min(1).max(99),
  customer_name: z.string().optional(),
  customer_id: z.string().optional()
});

/**
 * POST /api/liff/orders
 * LINE 記事本商品連結「一鍵 +1」下單 API
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = schema.parse(body);
    const data = await getBootstrapData();

    const product = data.products.find(
      p => p.code.toUpperCase() === parsed.product_code.trim().toUpperCase()
    );
    if (!product) {
      return NextResponse.json({ error: '找不到此商品編號' }, { status: 404 });
    }
    if (product.status === 'closed' || product.status === 'completed') {
      return NextResponse.json({ error: '此商品已結團停止接單' }, { status: 400 });
    }

    const authHeader = req.headers.get('authorization');
    let customer;

    if (process.env.LINE_LOGIN_CHANNEL_ID && authHeader?.startsWith('Bearer ')) {
      const verified = await verifyLiffIdToken(authHeader.slice(7).trim());
      if (!verified) {
        return NextResponse.json({ error: 'LINE 登入憑證無效' }, { status: 401 });
      }
      customer = await ensureCustomer({
        line_user_id: verified.lineUserId,
        display_name: verified.displayName,
        picture_url: verified.pictureUrl
      });
    } else if (parsed.customer_id) {
      const existing = data.customers.find(c => c.line_user_id === parsed.customer_id);
      customer = existing || (await ensureCustomer({ display_name: parsed.customer_name || '新團友' }));
    } else if (parsed.customer_name?.trim()) {
      customer = await ensureCustomer({ display_name: parsed.customer_name.trim() });
    } else {
      return NextResponse.json({ error: '請輸入您的 LINE 暱稱或透過 LINE 登入' }, { status: 400 });
    }

    const order = await createOrder({
      product_id: product.id,
      customer_line_user_id: customer.line_user_id,
      quantity: parsed.quantity,
      unit_price: product.sell_price,
      unit_cost: product.cost_price,
      fulfillment_status: product.status === 'arrived' ? 'ready' : 'pending',
      source_type: 'liff_order',
      raw_message: `LIFF 一鍵 +${parsed.quantity}`
    });

    return NextResponse.json({ ok: true, customer, order }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : '下單失敗';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
