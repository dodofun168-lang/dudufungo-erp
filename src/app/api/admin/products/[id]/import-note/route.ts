import { NextResponse } from 'next/server';
import { parseNoteComments } from '@/lib/gemini';
import { createOrder, ensureCustomer, getBootstrapData } from '@/lib/store';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = await req.json();
  const data = await getBootstrapData();
  const product = data.products.find(p => p.id === id);
  if (!product) {
    return NextResponse.json({ error: 'Product not found' }, { status: 404 });
  }

  // Step 1: Parse preview
  if (body.mode === 'parse') {
    const entries = await parseNoteComments({
      rawText: body.rawText,
      imageBase64: body.imageBase64,
      imageMimeType: body.imageMimeType
    });
    const enriched = entries.map(entry => {
      const matched = data.customers.find(
        c => c.display_name.trim().toLowerCase() === entry.display_name.trim().toLowerCase()
      );
      return { ...entry, matched_customer_id: matched?.line_user_id || null };
    });
    return NextResponse.json({ entries: enriched });
  }

  // Step 2: Confirm batch import
  if (body.mode === 'confirm' && Array.isArray(body.entries)) {
    let importedCount = 0;
    for (const entry of body.entries) {
      const cust = await ensureCustomer({
        line_user_id: entry.matched_customer_id || undefined,
        display_name: entry.display_name,
        note: '記事本 AI 匯入'
      });
      await createOrder({
        product_id: product.id,
        customer_line_user_id: cust.line_user_id,
        quantity: Math.max(1, Number(entry.quantity) || 1),
        unit_price: product.sell_price,
        unit_cost: product.cost_price,
        fulfillment_status: product.status === 'arrived' ? 'ready' : 'pending',
        source_type: 'note_ai_import',
        raw_message: entry.raw_snippet || `${entry.display_name} +${entry.quantity}`
      });
      importedCount++;
    }
    return NextResponse.json({ importedCount });
  }

  return NextResponse.json({ error: 'Invalid mode' }, { status: 400 });
}
