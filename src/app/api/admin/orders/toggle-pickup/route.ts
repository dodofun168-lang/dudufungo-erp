import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { toggleProductCustomerOrdersPickup } from '@/lib/store';

const schema = z.object({
  product_id: z.string().min(1),
  customer_id: z.string().min(1)
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { product_id, customer_id } = schema.parse(body);
    const next_status = await toggleProductCustomerOrdersPickup(product_id, customer_id);
    return NextResponse.json({ ok: true, fulfillment_status: next_status });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to toggle pickup';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
