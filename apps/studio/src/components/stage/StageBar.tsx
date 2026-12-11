'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Home, Heart, RefreshCw } from 'lucide-react';
import { GAME_ENGINE_SECTIONS } from '@aep/content-library';
import type { LiveRoomStatus } from '@aep/tiktok-live';
import { useStudioStore } from '../../store/useStudioStore';
import { authManager } from '../../utils/authManager';

/** The single slim bar shown above every game: back, title, stream connection, support QR. */
export function StageBar() {
  const params = useSearchParams();
  const { tiktokEngine, currentRound } = useStudioStore();
  const [status, setStatus] = useState<LiveRoomStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState<string | null>(null);

  const engineId = params.get('engine') || currentRound?.engineType;
  const title = GAME_ENGINE_SECTIONS.find(s => s.id === engineId)?.title || 'ألعاب الشايب';

  useEffect(() => {
    setStatus(tiktokEngine.getRoomStatus());
    const onStatus = (s: LiveRoomStatus) => setStatus({ ...s });
    tiktokEngine.onStatus(onStatus);
    return () => tiktokEngine.offStatus(onStatus);
  }, [tiktokEngine]);

  if (params.get('overlay') === 'true') return null;

  const online = Boolean(status?.isOnline);

  const reconnect = async () => {
    setBusy(true);
    try {
      tiktokEngine.disconnect();
      setStatus({ ...(await tiktokEngine.connect(authManager.getTikTokChannel())) });
    } finally {
      setBusy(false);
    }
  };

  const toggleQr = () => {
    if (qr) return setQr(null);
    const { settings } = authManager.getActiveDonation();
    setQr(settings.qrImageUrl || `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(settings.url)}`);
  };

  const button = 'h-9 px-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors';

  return (
    <header className="h-14 shrink-0 px-3 flex items-center justify-between gap-2 border-b border-white/10 bg-[#08090C] relative z-40">
      <Link href="/" className={button} aria-label="العودة للرئيسية">
        <Home className="w-4 h-4" />
      </Link>
      <h1 className="flex-1 min-w-0 truncate text-sm sm:text-base font-black text-white font-cairo">{title}</h1>
      <button onClick={reconnect} disabled={busy} className={button} title="ربط البث">
        <span className={`w-2 h-2 rounded-full ${online ? 'bg-emerald-400' : 'bg-rose-500'}`} />
        <span className="hidden sm:inline text-slate-300">{busy ? 'جاري الربط…' : online ? 'متصل' : 'ربط البث'}</span>
        <RefreshCw className={`w-3.5 h-3.5 text-slate-400 ${busy ? 'animate-spin' : ''}`} />
      </button>
      <button onClick={toggleQr} className={button} aria-pressed={Boolean(qr)} title="رمز الدعم">
        <Heart className={`w-4 h-4 ${qr ? 'fill-rose-500 text-rose-500' : 'text-rose-400'}`} />
        <span className="hidden sm:inline text-slate-300">الدعم</span>
      </button>
      {qr && (
        <div className="absolute top-16 left-3 p-3 rounded-2xl bg-white shadow-2xl">
          <img src={qr} alt="رمز QR لدعم البث" className="w-40 h-40" />
        </div>
      )}
    </header>
  );
}
