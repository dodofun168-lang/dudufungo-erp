import { NextResponse } from 'next/server';
import { updateProduct } from '@/lib/store';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const patch = await req.json();
  const product = await updateProduct(id, patch);
  if (!product) {
    return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  }
  return NextResponse.json({ product });
}
