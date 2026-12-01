import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createOrder, ensureCustomer } from '@/lib/store';

const manualItemSchema = z.object({
  item_name: z.string().min(1),
  quantity: z.coerce.number().int().min(1),
  total_revenue: z.coerce.number().min(0),
  total_cost: z.coerce.number().min(0)
});

const payloadSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  customer_name: z.string().min(1),
  fulfillment_status: z.enum(['ready', 'picked_up']).default('ready'),
  items: z.array(manualItemSchema).min(1)
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = payloadSchema.parse(body);

    const customer = await ensureCustomer({
      display_name: parsed.customer_name,
      note: '手動建單'
    });

    const created = [];
    for (const item of parsed.items) {
      const unit_price = Math.round(item.total_revenue / item.quantity);
      const unit_cost = Math.round(item.total_cost / item.quantity);
      const order = await createOrder({
        product_id: null,
        custom_name: item.item_name.trim(),
        customer_line_user_id: customer.line_user_id,
        quantity: item.quantity,
        unit_price,
        unit_cost,
        fulfillment_status: parsed.fulfillment_status,
        seller_note: '',
        source_type: 'manual',
        raw_message: '手動新增',
        order_month: parsed.month
      });
      created.push(order);
    }

    return NextResponse.json({ customer, orders: created }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid payload';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
