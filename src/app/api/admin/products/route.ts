import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createProduct, getBootstrapData } from '@/lib/store';

const createProductSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional().default(''),
  cost_price: z.coerce.number().min(0),
  sell_price: z.coerce.number().min(0),
  supplier_id: z.string().nullable().optional().default(null),
  show_image: z.boolean().optional().default(false),
  image_url: z.string().nullable().optional().default(null),
  thumb: z.string().optional().default('box')
});

export async function GET() {
  const data = await getBootstrapData();
  return NextResponse.json({ products: data.products });
}

export async function POST(req: Request) {
  const json = await req.json();
  const parsed = createProductSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const product = await createProduct(parsed.data);
  return NextResponse.json({ product }, { status: 201 });
}
