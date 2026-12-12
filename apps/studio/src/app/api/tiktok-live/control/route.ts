import { NextRequest, NextResponse } from 'next/server';
import { TikTokConnectionManager } from '@/server/tiktok-gateway';
import { readSession, isAuthorizedForChannel, hasTrustedRequestOrigin } from '@/server/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  if (!hasTrustedRequestOrigin(request)) return NextResponse.json({ success: false, error: 'مصدر الطلب غير موثوق' }, { status: 403 });
  const user = readSession(request);
  if (!user) return NextResponse.json({ success: false, error: 'يلزم تسجيل الدخول' }, { status: 401 });

  try {
    const body = await request.json();
    const action = typeof body?.action === 'string' ? body.action : '';
    const requestedUsername = typeof body?.username === 'string' && body.username.trim()
      ? body.username.trim().replace(/^@/, '')
      : user.tiktokChannel;

    if (!isAuthorizedForChannel(user, requestedUsername)) {
      return NextResponse.json({ success: false, error: 'لا تملك صلاحية التحكم بهذه القناة' }, { status: 403 });
    }

    const manager = TikTokConnectionManager.getInstance();
    const activeChannel = manager.getHealth().broadcasterUsername;
    if (['connect', 'disconnect', 'reconnect'].includes(action) && activeChannel && activeChannel.toLowerCase() !== requestedUsername.toLowerCase() && !isAuthorizedForChannel(user, activeChannel)) {
      return NextResponse.json({ success: false, error: 'لا تملك صلاحية التحكم بالاتصال الحالي' }, { status: 403 });
    }
    switch (action) {
      case 'reconnect':
        await manager.forceReconnect(requestedUsername);
        return NextResponse.json({ success: true, message: 'جاري إعادة الاتصال...', health: manager.getHealth() });
      case 'disconnect':
        manager.disconnect();
        return NextResponse.json({ success: true, message: 'تم إيقاف الاتصال', health: manager.getHealth() });
      case 'connect':
        await manager.connect(requestedUsername);
        return NextResponse.json({ success: true, message: 'جاري الاتصال...', health: manager.getHealth() });
      default:
        return NextResponse.json({ success: false, error: 'إجراء غير صالح (Invalid action)' }, { status: 400 });
    }
  } catch (error) {
    console.error('[TikTok Control] Request failed:', error);
    return NextResponse.json({ success: false, error: 'فشلت معالجة الطلب' }, { status: 500 });
  }
}
