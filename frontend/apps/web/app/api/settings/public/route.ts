import { NextResponse } from 'next/server';
import { apiServer as api } from '@/lib/api-server';

export async function GET() {
  try {
    const data = await api().get('/v1/settings');
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ liveChat: { provider: 'none' } });
  }
}