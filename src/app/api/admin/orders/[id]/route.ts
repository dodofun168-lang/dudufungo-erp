import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { deleteOrder, updateOrder } from '@/lib/store';

const patchSchema = z.object({
  fulfillment_status: z.enum(['pending', 'ready', 'picked_up']).optional(),
  seller_note: z.string().optional(),
  quantity: z.coerce.number().int().min(1).optional()
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const patch = patchSchema.parse(body);
    const updated = await updateOrder(id, patch);
    if (!updated) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    return NextResponse.json({ order: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid update';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await deleteOrder(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
