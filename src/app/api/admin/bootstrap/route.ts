import { NextRequest, NextResponse } from 'next/server';
import { getBootstrapData, isSupabaseLive, resetDemoDB } from '@/lib/store';

export async function GET(req: NextRequest) {
  if (!isSupabaseLive() && req.nextUrl.searchParams.get('reset') === '1') {
    const data = resetDemoDB();
    return NextResponse.json(data);
  }
  const data = await getBootstrapData();
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (body.action === 'reset_demo') {
    const data = resetDemoDB();
    return NextResponse.json(data);
  }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
