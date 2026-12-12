import { NextResponse } from 'next/server';
import { clearSessionCookie, hasTrustedRequestOrigin } from '@/server/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: import('next/server').NextRequest) {
  if (!hasTrustedRequestOrigin(request)) return NextResponse.json({ success: false, error: 'مصدر الطلب غير موثوق' }, { status: 403 });
  const response = NextResponse.json({ success: true });
  clearSessionCookie(response);
  return response;
}
