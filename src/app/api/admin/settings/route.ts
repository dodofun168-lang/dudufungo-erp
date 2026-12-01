import { NextRequest, NextResponse } from 'next/server';
import { updateSettings } from '@/lib/store';

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const settings = await updateSettings(body);
    return NextResponse.json({ settings });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update settings';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
