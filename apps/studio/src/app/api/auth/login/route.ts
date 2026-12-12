import { NextRequest, NextResponse } from 'next/server';
import { authenticateCredentials, createSessionToken, setSessionCookie } from '@/server/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const username = typeof body?.username === 'string' ? body.username : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!username || !password || username.length > 64 || password.length > 256) {
      return NextResponse.json({ success: false, error: 'بيانات الدخول غير صحيحة' }, { status: 400 });
    }

    const user = authenticateCredentials(username, password);
    if (!user) return NextResponse.json({ success: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة' }, { status: 401 });

    const response = NextResponse.json({ success: true, user });
    setSessionCookie(response, createSessionToken(user));
    return response;
  } catch (error) {
    console.error('[Auth] Login configuration error:', error);
    return NextResponse.json({ success: false, error: 'خدمة تسجيل الدخول غير مهيأة. راجع إعدادات الخادم.' }, { status: 503 });
  }
}
