import { NextRequest } from 'next/server';
import { TikTokConnectionManager } from '@/server/tiktok-gateway';
import type { AEPRealtimeEvent } from '@/server/tiktok-gateway';
import { readSession, isAuthorizedForChannel } from '@/server/auth';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  const user = readSession(request);
  if (!user) return new Response(JSON.stringify({ error: 'يلزم تسجيل الدخول' }), { status: 401, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

  const { searchParams } = new URL(request.url);
  const requested = (searchParams.get('username') || user.tiktokChannel).trim().replace(/^@/, '');
  const username = requested === 'sou180813' ? 'soul80813' : requested;
  if (!username) return new Response(JSON.stringify({ error: 'اسم المستخدم مطلوب' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  if (!isAuthorizedForChannel(user, username)) return new Response(JSON.stringify({ error: 'لا تملك صلاحية مشاهدة أحداث هذه القناة' }), { status: 403, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

  const manager = TikTokConnectionManager.getInstance();
  const activeChannel = manager.getHealth().broadcasterUsername;
  if (activeChannel && activeChannel.toLowerCase() !== username.toLowerCase() && !isAuthorizedForChannel(user, activeChannel)) {
    return new Response(JSON.stringify({ error: 'يوجد اتصال نشط لقناة أخرى. اطلب من الإدارة تحرير الاتصال قبل التبديل.' }), {
      status: 409,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  }
  manager.connect(username).catch(err => console.warn('[SSE Route] Background connect error:', err?.message || err));

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let keepAliveTimer: NodeJS.Timeout | null = null;
  let isStreamClosed = false;

  const stream = new ReadableStream({
    start(controller) {
      const close = () => {
        if (isStreamClosed) return;
        isStreamClosed = true;
        if (keepAliveTimer) { clearInterval(keepAliveTimer); keepAliveTimer = null; }
        if (unsubscribe) { unsubscribe(); unsubscribe = null; }
        try { controller.close(); } catch {}
      };
      keepAliveTimer = setInterval(() => {
        if (isStreamClosed) return;
        try { controller.enqueue(encoder.encode(`: keepalive ${Date.now()}\n\n`)); } catch { close(); }
      }, 15000);
      const sendRaw = (eventName: string, data: unknown) => {
        if (isStreamClosed) return;
        try { controller.enqueue(encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`)); } catch { close(); }
      };
      const handleEvent = (event: AEPRealtimeEvent) => {
        if (isStreamClosed || event.broadcasterUsername?.toLowerCase() !== username.toLowerCase()) return;
        sendRaw('aep_event', event);
        switch (event.type) {
          case 'chat':
            sendRaw('comment', { id:event.id, userId:event.payload.userId, username:event.payload.uniqueId, displayName:event.payload.nickname, avatarUrl:event.payload.avatarUrl, comment:event.payload.comment, timestamp:event.timestamp });
            break;
          case 'gift':
            sendRaw('gift', { id:event.id, userId:event.payload.userId, username:event.payload.uniqueId, displayName:event.payload.nickname, avatarUrl:event.payload.avatarUrl, giftName:event.payload.giftName, diamondCount:event.payload.diamondCount, repeatCount:event.payload.repeatCount, totalDiamonds:event.payload.totalDiamonds, timestamp:event.timestamp });
            break;
          case 'viewer_update':
            sendRaw('roomInfo', { viewerCount:event.payload.viewerCount, timestamp:event.timestamp });
            break;
          case 'connection_state':
            sendRaw('status', { type:event.payload.currentState.toLowerCase(), username:event.payload.broadcasterUsername, roomId:event.payload.roomId, isOnline:event.payload.currentState==='CONNECTED'||event.payload.currentState==='STREAMING', message:event.payload.message, timestamp:event.timestamp });
            break;
          case 'room_update':
            sendRaw('roomInfo', { roomId:event.payload.roomId, viewerCount:event.payload.viewerCount, totalLikes:event.payload.totalLikes, isLive:event.payload.isLive, timestamp:event.timestamp });
            break;
        }
      };
      unsubscribe = manager.subscribe('*', handleEvent);
      const health = manager.getHealth();
      sendRaw('status', { type:health.status.toLowerCase(), username, roomId:health.broadcasterUsername?.toLowerCase()===username.toLowerCase()?health.roomId:null, isOnline:health.broadcasterUsername?.toLowerCase()===username.toLowerCase()&&health.isOnline, message:health.broadcasterUsername?.toLowerCase()===username.toLowerCase()&&health.isOnline?`🟢 متصل ببث @${username}`:`⏳ حالة الاتصال: ${health.status}`, timestamp:Date.now() });
      for (const event of manager.getRecentEvents(25)) handleEvent(event);
      request.signal.addEventListener('abort', close, { once:true });
    },
    cancel() {
      isStreamClosed = true;
      if (keepAliveTimer) clearInterval(keepAliveTimer);
      if (unsubscribe) unsubscribe();
    }
  });
  return new Response(stream, { headers: { 'Content-Type':'text/event-stream', 'Cache-Control':'no-cache, no-transform, no-store', Connection:'keep-alive', 'X-Accel-Buffering':'no' } });
}
