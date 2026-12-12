import { NextResponse } from 'next/server';
import { TikTokConnectionManager } from '@/server/tiktok-gateway';
import { readSession } from '@/server/auth';
import { NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const user = readSession(request);
  if (!user) return NextResponse.json({ success: false, error: 'يلزم تسجيل الدخول' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  try {
    const manager = TikTokConnectionManager.getInstance();
    const metrics = manager.getHealth();

    return NextResponse.json({
      success: true,
      data: metrics,
      timestamp: Date.now(),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error: any) {
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Failed to retrieve gateway metrics',
      },
      { status: 500 }
    );
  }
}
