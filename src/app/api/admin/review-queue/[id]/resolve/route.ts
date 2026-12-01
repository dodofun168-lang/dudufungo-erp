import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { resolveReviewQueueItem } from '@/lib/store';

const schema = z.object({
  action: z.enum(['approve', 'ignore']),
  product_id: z.string().optional(),
  quantity: z.coerce.number().int().min(1).optional()
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = schema.parse(body);
    await resolveReviewQueueItem(id, parsed.action, parsed.product_id, parsed.quantity);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to resolve item';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
