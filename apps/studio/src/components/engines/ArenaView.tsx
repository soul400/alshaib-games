'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Crown, Hand, Play, RotateCcw, Square, Trash2, Users, Volume2, VolumeX, Zap } from 'lucide-react';
import type { AEPRealtimeEvent, SoundEffectType, TikTokLiveComment } from '@aep/types';
import { soundFX, triggerVisualEffect } from '@aep/audio-visual-fx';
import { useStudioStore } from '../../store/useStudioStore';
import * as sim from './arena/sim';
import { ArenaScene } from './arena/scene3d';
import { ArenaIntro } from './arena/ArenaIntro';

const SOUNDS: Record<sim.ArenaSound, SoundEffectType> = {
  join: 'lock_click', tick: 'countdown_tick', round: 'round_start', jump: 'lock_click', punch: 'bomb_impact', block: 'shield_protect',
  shield: 'shield_protect', revive: 'winner_announcement', thunder: 'bomb_explosion', warn: 'bomb_danger_tick', quake: 'bomb_impact',
  ball: 'wheel_spin', bomb: 'bomb_danger_tick', boom: 'bomb_explosion', collapse: 'bomb_impact', fall: 'wrong_answer', win: 'winner_announcement', locate: 'score_update',
};
const JOIN = ['العب', 'انضم', 'دخول', 'join', 'play'];
const BOTS = ['سعود', 'محمد', 'أحمد', 'خالد', 'عبدالله', 'فهد', 'سلطان', 'فيصل', 'عمر', 'ياسر', 'تركي', 'ماجد', 'نايف', 'بدر', 'سالم', 'راشد', 'مشعل', 'ريان'];

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function ArenaView(_props: { question?: unknown; isAnswerRevealed?: boolean }) {
  const { liveComments, tiktokEngine } = useStudioStore();
  const gameRef = useRef(sim.createGame());
  const sceneRef = useRef<ArenaScene | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const seen = useRef<Set<string> | null>(null);
  const muted = useRef(false);
  const awarded = useRef(false);
  const [, setTick] = useState(0);
  const [isMuted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [removing, setRemoving] = useState(false);
  const pausedRef = useRef(false);

  const refresh = useCallback(() => setTick(t => t + 1), []);
  const play = useCallback((sound: sim.ArenaSound, volume = 0.6) => { if (!muted.current) soundFX.play(SOUNDS[sound], volume); }, []);

  const apply = useCallback((events: sim.Fx[]) => {
    if (!events.length) return;
    sceneRef.current?.handle(events, gameRef.current);
    for (const e of events) {
      if (e.kind === 'sound') play(e.sound, e.sound === 'tick' ? 0.4 : 0.7);
      else if (e.kind === 'punch' && e.to) play('punch', 0.3);
      else if (e.kind === 'out') play('fall', 0.35);
    }
  }, [play]);

  const award = useCallback(() => {
    sim.ranking(gameRef.current).slice(0, 3).forEach((p, i) => {
      if (p.isBot) return;
      tiktokEngine.awardPoints({ userId: p.userId, username: p.username, displayName: p.name, avatarUrl: p.avatarUrl, points: sim.POINTS[i] });
    });
  }, [tiktokEngine]);

  useEffect(() => {
    const scene = new ArenaScene(stageRef.current!);
    sceneRef.current = scene;
    let frame = 0;
    let last = performance.now();
    let hudAt = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let g = gameRef.current;
      if (!pausedRef.current) apply(sim.step(g, dt));
      if (g.phase === 'WINNER') {
        if (!awarded.current) {
          awarded.current = true;
          award();
          triggerVisualEffect('confetti');
        }
        if (g.auto && g.clock > sim.WINNER_SECONDS) {
          gameRef.current = g = sim.createGame('LOBBY', g.round);
          awarded.current = false;
          scene.clearEffects();
        }
      }
      scene.update(g, pausedRef.current ? 0 : dt, now / 1000);
      if (now - hudAt > 120) { hudAt = now; refresh(); }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(frame); scene.dispose(); sceneRef.current = null; };
  }, [apply, award, refresh]);

  // chat: join in the lobby; commands during the round; "وين" shows where you are
  useEffect(() => {
    if (seen.current === null) { seen.current = new Set(liveComments.map(c => c.id)); return; }
    [...liveComments].reverse().forEach((c: TikTokLiveComment) => {
      if (seen.current!.has(c.id)) return;
      seen.current!.add(c.id);
      const g = gameRef.current;
      const userId = String(c.userId || c.username);
      const text = (c.comment || '').trim();
      if (g.phase === 'LOBBY' && JOIN.includes(text.toLowerCase())) {
        if (sim.join(g, { ...c, userId })) { const p = g.players[g.players.length - 1]; apply([{ kind: 'join', id: p.id }, { kind: 'sound', sound: 'join' }]); }
        return;
      }
      apply(sim.chat(g, userId, text));
    });
    refresh();
  }, [liveComments, apply, refresh]);

  // gifts
  useEffect(() => {
    const openedAt = Date.now();
    const done = new Set<string>();
    const onEvent = (e: AEPRealtimeEvent) => {
      if (e.timestamp < openedAt || done.has(e.id) || e.type !== 'gift') return;
      done.add(e.id);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const p: any = e.payload;
      const coins = Number(p?.totalDiamonds) || Number(p?.diamondCount ?? 0) * Number(p?.repeatCount ?? 1);
      apply(sim.gift(gameRef.current, [p?.userId, p?.uniqueId, p?.username, p?.nickname].filter(Boolean).map(String), coins));
    };
    tiktokEngine.onEvent(onEvent);
    return () => tiktokEngine.offEvent(onEvent);
  }, [tiktokEngine, apply]);

  const g = gameRef.current;
  const living = sim.alive(g);
  const winner = sim.byId(g, g.winnerId);
  const ranks = g.phase === 'WINNER' ? sim.ranking(g) : [];
  const recent = [...g.players].slice(-6).reverse();

  const unlock = () => soundFX.play('lock_click', 0.3);
  const openLobby = () => { unlock(); sim.openLobby(g); refresh(); };
  const startNow = () => { unlock(); sim.start(g); refresh(); };
  const reset = () => { gameRef.current = sim.createGame('LOBBY', g.round); awarded.current = false; sceneRef.current?.clearEffects(); setRemoving(false); refresh(); };
  const addBots = () => {
    const from = g.players.length;
    for (let i = from; i < Math.min(sim.MAX_PLAYERS, from + 10); i++) {
      sim.join(g, { userId: `bot-${i}`, username: `bot${i}`, displayName: BOTS[i % BOTS.length] }, true);
    }
    refresh();
  };
  const togglePause = () => { pausedRef.current = !pausedRef.current; setPaused(pausedRef.current); };
  const manual = () => {
    const kinds: ('quake' | 'ball' | 'bomb' | 'collapse')[] = ['quake', 'ball', 'bomb', 'collapse'];
    sim.manualEvent(g, kinds[Math.floor(Math.random() * kinds.length)]);
    refresh();
  };

  const chip = 'h-10 px-3 shrink-0 rounded-xl bg-[#101a3a]/85 border border-white/20 backdrop-blur text-xs font-black text-white flex items-center gap-2 cursor-pointer hover:bg-[#1a2a5a] transition-colors';
  const panel = 'rounded-2xl bg-[#0b1430]/75 border border-white/15 backdrop-blur-sm';
  const timerWarn = g.phase === 'ACTIVE' && g.t > 150;

  return (
    <div className="relative w-full flex-1 min-h-[max(560px,calc(100dvh-8rem))] rounded-2xl overflow-hidden bg-[#8cc8ff] font-cairo select-none" dir="rtl">
      <div ref={stageRef} className="absolute inset-0" />

      {g.phase !== 'INTRO' && (
        <>
          {/* title banner */}
          <div className="absolute top-2 inset-x-0 flex justify-center pointer-events-none">
            <div className="px-8 py-1.5 rounded-b-3xl rounded-t-xl bg-gradient-to-b from-[#1d3a8a] to-[#0f1f55] border-2 border-amber-300 shadow-[0_6px_24px_rgba(0,0,0,0.45)] flex items-center gap-3">
              <Crown className="w-6 h-6 text-amber-300 fill-amber-300" />
              <h2 className="text-xl sm:text-3xl font-black text-white drop-shadow">معركة آخر لاعب</h2>
              <Crown className="w-6 h-6 text-amber-300 fill-amber-300" />
            </div>
          </div>
          {/* timer + players */}
          <div className="absolute top-3 start-3 flex flex-col gap-1.5 pointer-events-none">
            <div className={`${panel} px-4 py-1.5 flex items-center gap-2 ${timerWarn ? '!border-red-400' : ''}`}>
              <span className="text-lg">⏱️</span>
              <span className="text-2xl font-black text-white tabular-nums">{fmt(g.phase === 'ACTIVE' || g.phase === 'WINNER' ? g.t : 0)}</span>
            </div>
            {g.round > 0 && <span className={`${panel} px-3 py-0.5 text-xs font-black text-amber-200 w-fit`}>الجولة {g.round}</span>}
          </div>
          <div className="absolute top-3 end-3 pointer-events-none">
            <div className={`${panel} px-4 py-1.5 flex items-center gap-2`}>
              <span className="text-lg">👥</span>
              <span className="text-sm font-black text-slate-200">اللاعبون</span>
              <span className="text-2xl font-black text-white tabular-nums">{g.phase === 'LOBBY' ? g.players.length : living.length}<span className="text-slate-300 text-lg">/{g.phase === 'LOBBY' ? sim.MAX_PLAYERS : g.players.length}</span></span>
            </div>
          </div>

          {/* chat commands panel */}
          <div className={`${panel} absolute top-24 start-3 w-52 sm:w-60 p-2.5 pointer-events-none hidden sm:block`}>
            <p className="text-center text-xs font-black text-amber-200 mb-1.5">💬 أوامر الشات</p>
            <ul className="flex flex-col gap-1 min-h-[7.5rem]">
              {g.feed.slice(0, 6).map(f => (
                <li key={f.id} className="flex items-center gap-1.5 text-[11px] font-bold text-white bg-white/10 rounded-lg px-2 py-0.5">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: f.color }} />
                  <span className="truncate max-w-[6.5rem]">{f.name}</span>
                  <span className="ms-auto text-amber-200 truncate">{f.text}</span>
                </li>
              ))}
              {g.feed.length === 0 && <li className="text-[11px] text-slate-300 font-bold text-center pt-3">اكتب «العب» للتسجيل</li>}
            </ul>
            <p className="mt-2 text-[10.5px] leading-5 font-bold text-slate-200 border-t border-white/15 pt-1.5">
              يمين · يسار · أمام · خلف · وسط<br />قفز · ضرب · <b className="text-amber-300">وين</b> (أين أنا؟)
            </p>
          </div>

          {/* gift legend */}
          <div className={`${panel} absolute top-24 end-3 w-48 sm:w-56 p-2.5 pointer-events-none hidden sm:block`}>
            <p className="text-center text-xs font-black text-amber-200 mb-1.5">🎁 الهدايا</p>
            <ul className="flex flex-col gap-1.5 text-[11px] font-black text-white">
              <li className="flex items-center gap-2 bg-white/10 rounded-lg px-2 py-1"><span className="text-lg">🌹</span> ورد<span className="ms-auto text-sky-200">درع حماية</span></li>
              <li className="flex items-center gap-2 bg-white/10 rounded-lg px-2 py-1"><span className="text-lg">💰</span> 100+ كوينز<span className="ms-auto text-emerald-300">إحياء فوري</span></li>
              <li className="flex items-center gap-2 bg-white/10 rounded-lg px-2 py-1"><span className="text-lg">⚡</span> هدية كبيرة<span className="ms-auto text-yellow-300">صاعقة</span></li>
            </ul>
          </div>
        </>
      )}

      {/* banners */}
      {g.banner && g.phase === 'ACTIVE' && (
        <div key={g.banner.text} className="absolute top-20 inset-x-0 flex justify-center pointer-events-none">
          <span className="px-6 py-2 rounded-2xl bg-gradient-to-r from-rose-600 to-orange-500 text-white text-lg sm:text-2xl font-black shadow-[0_0_40px_rgba(244,63,94,0.55)] animate-in zoom-in-75 duration-300">{g.banner.text}</span>
        </div>
      )}

      {g.phase === 'LOBBY' && (
        <div className="absolute top-20 inset-x-4 flex flex-col items-center gap-1.5 text-center pointer-events-none">
          <h2 className="px-5 py-1 rounded-2xl bg-[#0b1430]/75 text-2xl sm:text-4xl font-black text-white">اكتب <span className="px-3 rounded-xl bg-amber-400 text-slate-950">العب</span> للتسجيل</h2>
          <p className="px-4 rounded-full bg-[#0b1430]/70 text-sm sm:text-lg font-black text-amber-300">
            {g.players.length} / {sim.MAX_PLAYERS} لاعب{g.lobbyLeft !== null && ` · تبدأ خلال ${Math.ceil(g.lobbyLeft)} ثانية`}{g.players.length < 2 && ' · نحتاج لاعبَين على الأقل'}
          </p>
          <p className="px-4 rounded-full bg-[#0b1430]/70 text-xs sm:text-sm font-bold text-sky-200">بعد التسجيل اكتب «وين» لتعرف مكان شخصيتك 📍</p>
        </div>
      )}

      {g.phase === 'COUNTDOWN' && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span key={Math.floor(g.clock)} className="text-[9rem] font-black text-white drop-shadow-[0_0_40px_rgba(251,191,36,0.95)] animate-in zoom-in-50 duration-300">{Math.max(1, 3 - Math.floor(g.clock))}</span>
        </div>
      )}

      {/* recent players */}
      {g.phase !== 'INTRO' && g.players.length > 0 && (
        <div className={`${panel} absolute bottom-16 end-3 p-2 pointer-events-none hidden sm:block`}>
          <p className="text-[11px] font-black text-amber-200 text-center mb-1">آخر المنضمين</p>
          <div className="flex gap-1.5">
            {recent.map(p => (
              <div key={p.id} className="flex flex-col items-center w-11" title={p.name}>
                <span className="relative w-9 h-9 rounded-full flex items-center justify-center text-sm font-black text-white border-2 overflow-hidden" style={{ background: p.color, borderColor: p.alive ? '#fff' : '#64748b', opacity: p.alive ? 1 : 0.5 }}>
                  {p.avatarUrl ? <img src={p.avatarUrl} alt="" className="absolute inset-0 w-full h-full object-cover" onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }} /> : null}
                  <span className="relative">{p.number}</span>
                </span>
                <span className="text-[9px] font-bold text-white truncate w-full text-center">{p.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* winner */}
      {g.phase === 'WINNER' && winner && g.clock > 1.2 && (
        <div className="absolute inset-x-0 top-24 flex justify-center p-4 pointer-events-none">
          <div className="w-full max-w-md rounded-3xl bg-[#0b1430]/90 border-2 border-amber-300 p-4 text-center shadow-[0_0_60px_rgba(251,191,36,0.45)] animate-in zoom-in-90 duration-500">
            <p className="text-amber-300 font-black text-sm">👑 آخر لاعب في الجزيرة</p>
            <p className="text-3xl sm:text-4xl font-black text-white truncate mt-1"><span className="text-amber-300">#{winner.number}</span> {winner.name}</p>
            <div className="mt-3 flex justify-center gap-2 flex-wrap">
              {ranks.slice(0, 3).map((p, i) => (
                <span key={p.id} className="px-3 py-1 rounded-full bg-white/10 text-xs font-black text-white">{['🥇', '🥈', '🥉'][i]} {p.name}{!p.isBot && <b className="text-emerald-300"> +{sim.POINTS[i]}</b>}</span>
              ))}
            </div>
            {g.auto && <p className="mt-2 text-[11px] font-bold text-slate-300">جولة جديدة بعد {Math.max(0, Math.ceil(sim.WINNER_SECONDS - g.clock))} ثانية</p>}
          </div>
        </div>
      )}

      {/* remove-player picker */}
      {removing && (
        <div className="absolute bottom-16 inset-x-3 sm:inset-x-auto sm:start-3 sm:w-80 max-h-64 overflow-y-auto rounded-2xl bg-[#0b1430]/95 border border-white/20 p-2 z-20">
          <p className="text-xs font-black text-amber-200 px-1 pb-1">اختر لاعباً لحذفه</p>
          {g.players.length === 0 && <p className="text-xs text-slate-300 p-2">لا يوجد لاعبون</p>}
          {g.players.map(p => (
            <button key={p.id} onClick={() => { sim.removePlayer(g, p.id); refresh(); }} className="w-full flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-white/10 text-start text-xs font-bold text-white">
              <span className="w-6 h-6 rounded-full flex items-center justify-center font-black" style={{ background: p.color }}>{p.number}</span>
              <span className="truncate">{p.name}</span>
              <Trash2 className="w-3.5 h-3.5 ms-auto text-rose-300" />
            </button>
          ))}
        </div>
      )}

      {g.phase === 'INTRO' && <ArenaIntro secondsLeft={g.auto ? Math.ceil(Math.max(0, g.introLeft - g.clock)) : null} onStart={openLobby} />}

      {/* host controls */}
      <div className="absolute bottom-3 inset-x-3 flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap z-10">
        {g.phase === 'LOBBY' && (
          <>
            <button onClick={startNow} disabled={g.players.length < 2} className={`${chip} !bg-amber-400 !text-slate-950 disabled:opacity-50`}><Play className="w-4 h-4 fill-current" /> ابدأ الآن</button>
            <button onClick={addBots} className={chip}><Users className="w-4 h-4" /> تجربة</button>
            <button onClick={() => { sim.showIntro(g); refresh(); }} className={chip}><BookOpen className="w-4 h-4" /> التعليمات</button>
          </>
        )}
        {g.phase === 'ACTIVE' && (
          <>
            <button onClick={togglePause} className={`${chip} ${paused ? '!bg-rose-600' : ''}`}><Square className="w-4 h-4" /> {paused ? 'استئناف' : 'إيقاف'}</button>
            <button onClick={manual} className={chip}><Zap className="w-4 h-4" /> حدث يدوي</button>
          </>
        )}
        {g.phase !== 'INTRO' && <button onClick={() => setRemoving(v => !v)} className={chip}><Trash2 className="w-4 h-4" /> حذف لاعب</button>}
        {g.phase !== 'INTRO' && <button onClick={reset} className={chip}><RotateCcw className="w-4 h-4" /> جولة جديدة</button>}
        {g.phase !== 'INTRO' && <button onClick={() => { g.auto = !g.auto; refresh(); }} className={chip} aria-pressed={g.auto}><Hand className="w-4 h-4" /> {g.auto ? '⚡ تلقائي' : '✋ يدوي'}</button>}
        <button onClick={() => { muted.current = !isMuted; setMuted(!isMuted); }} className={chip} title="الصوت">{isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}</button>
      </div>
    </div>
  );
}
