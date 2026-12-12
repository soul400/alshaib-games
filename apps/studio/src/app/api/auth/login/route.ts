import { NextRequest, NextResponse } from 'next/server';
import { authenticateCredentials, createSessionToken, setSessionCookie, checkLoginRateLimit, recordLoginFailure, clearLoginFailures } from '@/server/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const username = typeof body?.username === 'string' ? body.username : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!username || !password || username.length > 64 || password.length > 256) {
      return NextResponse.json({ success: false, error: 'بيانات الدخول غير صحيحة' }, { status: 400 });
    }

    const rateLimit = checkLoginRateLimit(username);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { success: false, error: 'تم تجاوز عدد محاولات الدخول. حاول لاحقاً.' },
        { status: 429, headers: { 'Retry-After': String(rateLimit.retryAfterSeconds), 'Cache-Control': 'no-store' } }
      );
    }

    const user = authenticateCredentials(username, password);
    if (!user) {
      recordLoginFailure(username);
      return NextResponse.json({ success: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة' }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
    }
    clearLoginFailures(username);

    const response = NextResponse.json({ success: true, user });
    setSessionCookie(response, createSessionToken(user));
    return response;
  } catch (error) {
    console.error('[Auth] Login configuration error:', error);
    return NextResponse.json({ success: false, error: 'خدمة تسجيل الدخول غير مهيأة. راجع إعدادات الخادم.' }, { status: 503 });
  }
}
