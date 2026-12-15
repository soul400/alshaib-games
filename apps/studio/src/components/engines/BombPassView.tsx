'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Clock, Play, RotateCcw, Users, Volume2, VolumeX } from 'lucide-react';
import type { AEPRealtimeEvent, SoundEffectType, TikTokLiveComment } from '@aep/types';
import { soundFX } from '@aep/audio-visual-fx';
import { useStudioStore } from '../../store/useStudioStore';
import * as sim from './bomb/sim';
import { BombScene } from './bomb/scene3d';
import { BombIntro } from './bomb/BombIntro';

const SOUNDS: Record<sim.BombSound, SoundEffectType> = {
  join: 'lock_click',
  tick: 'countdown_tick',
  danger: 'bomb_danger_tick',
  pass: 'bomb_transfer',
  impact: 'bomb_impact',
  boom: 'bomb_explosion',
  shield: 'shield_protect',
  fake: 'bomb_fake_click',
  freeze: 'freeze_tick',
  round: 'round_start',
  win: 'winner_announcement',
  error: 'pin_error',
  chaos: 'round_start',
  power: 'lock_clack',
};

const JOIN = ['العب', 'انضم', 'دخول', 'join', 'play'];
const BOTS = ['سعود', 'محمد', 'أحمد', 'خالد', 'عبدالله', 'فهد', 'سلطان', 'فيصل', 'عمر', 'ياسر', 'تركي', 'ماجد', 'نايف', 'بدر'];

export function BombPassView(_props: { question?: unknown; isAnswerRevealed?: boolean }) {
  const { liveComments, tiktokEngine } = useStudioStore();
  const gameRef = useRef(sim.createGame());
  const sceneRef = useRef<BombScene | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const seen = useRef<Set<string> | null>(null);
  const muted = useRef(false);
  const awarded = useRef(false);
  const [, setTick] = useState(0);
  const [isMuted, setMuted] = useState(false);
  const [showTimer, setShowTimer] = useState(false);

  const refresh = useCallback(() => setTick(t => t + 1), []);

  const play = useCallback((sound: sim.BombSound, volume = 0.7) => {
    if (!muted.current) soundFX.play(SOUNDS[sound], volume);
  }, []);

  const apply = useCallback((events: sim.Fx[]) => {
    if (!events.length) return;
    sceneRef.current?.handle(events, gameRef.current);
    for (const e of events) {
      if (e.kind === 'sound') play(e.sound);
      else if (e.kind === 'tick') play(e.danger ? 'danger' : 'tick', e.danger ? 0.7 : 0.35);
      else if (e.kind === 'pass') setTimeout(() => play('impact', 0.6), 450);
      else if (e.kind === 'likes') play('freeze', 0.25);
      else if (e.kind === 'crowd') play('chaos', 0.6);
    }
  }, [play]);

  const award = useCallback(() => {
    sim.ranking(gameRef.current).slice(0, 3).forEach((p, i) => {
      if (p.isBot) return;
      tiktokEngine.awardPoints({ userId: p.userId, username: p.username, displayName: p.name, avatarUrl: p.avatarUrl, points: sim.POINTS[i] });
    });
  }, [tiktokEngine]);

  // simulation and drawing live outside React; the HUD refreshes ~8x a second
  useEffect(() => {
    const scene = new BombScene(stageRef.current!);
    sceneRef.current = scene;
    let frame = 0;
    let last = performance.now();
    let hudAt = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let g = gameRef.current;
      apply(sim.step(g, dt));
      if (g.phase === 'WINNER') {
        if (!awarded.current) {
          awarded.current = true;
          award();
        }
        if (g.auto && g.clock > sim.WINNER_SECONDS) {
          gameRef.current = g = sim.createGame('LOBBY');
          awarded.current = false;
          scene.clearEffects();
        }
      }
      scene.update(g, dt, now / 1000);
      if (now - hudAt > 120) {
        hudAt = now;
        refresh();
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      scene.dispose();
      sceneRef.current = null;
    };
  }, [apply, award, refresh]);

  // chat: join in the lobby, pass the bomb during a round
  useEffect(() => {
    if (seen.current === null) {
      seen.current = new Set(liveComments.map(c => c.id));
      return;
    }
    [...liveComments].reverse().forEach((c: TikTokLiveComment) => {
      if (seen.current!.has(c.id)) return;
      seen.current!.add(c.id);
      const g = gameRef.current;
      const userId = String(c.userId || c.username);
      const text = (c.comment || '').trim();
      if (g.phase === 'LOBBY') {
        if (JOIN.includes(text.toLowerCase()) && sim.join(g, { ...c, userId })) play('join', 0.35);
      } else {
        apply(sim.chat(g, userId, text));
      }
    });
    refresh();
  }, [liveComments, apply, play, refresh]);

  // likes and gifts
  useEffect(() => {
    const openedAt = Date.now();
    const done = new Set<string>();
    const onEvent = (e: AEPRealtimeEvent) => {
      if (e.timestamp < openedAt || done.has(e.id)) return;
      done.add(e.id);
      const p = e.payload;
      if (e.type === 'like') apply(sim.like(gameRef.current, p.likeCount || 1));
      if (e.type === 'gift') apply(sim.gift(gameRef.current, String(p.userId)));
    };
    tiktokEngine.onEvent(onEvent);
    return () => tiktokEngine.offEvent(onEvent);
  }, [tiktokEngine, apply]);

  const g = gameRef.current;
  const living = sim.alive(g);
  const holder = sim.byId(g, g.bombs[0]?.holder);
  const heat = g.phase === 'ACTIVE' ? 1 - Math.max(0, Math.min(...g.bombs.map(b => b.fuse / b.total))) : 0;
  const winner = sim.byId(g, g.winnerId);
  const ranks = g.phase === 'WINNER' ? sim.ranking(g) : [];

  const unlock = () => soundFX.play('lock_click', 0.3);
  const openLobby = () => { unlock(); sim.openLobby(g); refresh(); };
  const startNow = () => { unlock(); sim.start(g); refresh(); };
  const reset = () => {
    gameRef.current = sim.createGame('LOBBY');
    awarded.current = false;
    sceneRef.current?.clearEffects();
    refresh();
  };
  const addBots = () => {
    const from = g.players.length;
    for (let i = from; i < Math.min(sim.MAX_PLAYERS, from + 6); i++) {
      sim.join(g, { userId: `bot-${i}`, username: `bot${i}`, displayName: BOTS[i % BOTS.length] }, true);
    }
    refresh();
  };

  const chip = 'h-10 px-2.5 sm:px-3 shrink-0 rounded-xl bg-black/55 border border-white/15 backdrop-blur text-xs font-black text-white flex items-center gap-2 cursor-pointer hover:bg-black/75 transition-colors';
  const topChip = 'px-3 py-1 rounded-full bg-black/55 border border-white/15 backdrop-blur text-xs sm:text-sm font-black text-white';

  return (
    <div className="relative w-full flex-1 min-h-[max(520px,calc(100dvh-8rem))] rounded-2xl overflow-hidden bg-[#05060f] font-cairo select-none" dir="rtl">
      <div ref={stageRef} className="absolute inset-0" />

      {/* danger vignette: pulses faster as the fuse burns down */}
      {heat > 0.35 && (
        <div
          className="absolute inset-0 pointer-events-none animate-pulse"
          style={{
            animationDuration: `${(1.1 - heat) * 0.9 + 0.12}s`,
            boxShadow: `inset 0 0 ${80 + heat * 160}px ${20 + heat * 50}px rgba(255,30,10,${0.15 + heat * 0.45})`,
          }}
        />
      )}

      {/* top bar */}
      {g.phase !== 'INTRO' && (
        <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-2">
            <span className={topChip}>💣 القنبلة الموقوتة</span>
            {g.round > 0 && <span className={topChip}>الجولة {g.round}</span>}
          </div>
          <span className={topChip}>👥 {living.length}{g.phase !== 'LOBBY' ? ` / ${g.players.length}` : ''}</span>
        </div>
      )}

      {/* chaos banner */}
      {g.banner && (
        <div key={g.banner.text} className="absolute top-14 inset-x-0 flex justify-center pointer-events-none">
          <span className="px-6 py-2 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-orange-500 text-white text-lg sm:text-2xl font-black shadow-[0_0_40px_rgba(244,63,94,0.6)] animate-in zoom-in-75 duration-300">
            {g.banner.text}
          </span>
        </div>
      )}

      {/* lobby */}
      {g.phase === 'LOBBY' && (
        <div className="absolute top-14 inset-x-4 flex flex-col items-center gap-2 text-center pointer-events-none">
          <h2 className="px-5 py-1 rounded-2xl bg-black/55 text-2xl sm:text-4xl font-black text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.9)]">
            اكتب <span className="px-3 rounded-xl bg-orange-500 text-slate-950">العب</span> للتسجيل
          </h2>
          <p className="text-sm sm:text-lg font-black text-amber-300 drop-shadow">
            {g.players.length} / {sim.MAX_PLAYERS} لاعب
            {g.lobbyLeft !== null && ` · تبدأ خلال ${Math.ceil(g.lobbyLeft)} ثانية`}
            {g.players.length < 2 && ' · نحتاج لاعبَين على الأقل'}
          </p>
        </div>
      )}

      {g.phase === 'COUNTDOWN' && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span key={Math.floor(g.clock)} className="text-[9rem] font-black text-white drop-shadow-[0_0_40px_rgba(255,90,30,0.95)] animate-in zoom-in-50 duration-300">
            {Math.max(1, 3 - Math.floor(g.clock))}
          </span>
        </div>
      )}

      {/* holder card */}
      {g.phase === 'ACTIVE' && holder && (
        <div className="absolute bottom-16 inset-x-0 flex flex-col items-center gap-2 pointer-events-none">
          {showTimer && g.bombs[0] && (
            <span className="px-4 py-1 rounded-xl bg-black/70 border border-red-500/60 font-mono text-2xl font-black text-red-300 tabular-nums">
              {Math.max(0, g.bombs[0].fuse).toFixed(1)}
            </span>
          )}
          <div className={`px-5 py-2 rounded-2xl bg-black/65 border-2 backdrop-blur text-center ${heat > 0.7 ? 'border-red-500 animate-pulse' : 'border-orange-400/70'}`}>
            <p className="text-orange-300 text-xs font-black">🔥 القنبلة عند</p>
            <p className="text-2xl sm:text-3xl font-black text-white max-w-[14ch] truncate">{holder.name}</p>
            <p className="text-[11px] sm:text-sm font-bold text-slate-200 mt-0.5">مرّرها بكتابة <b className="text-amber-300">رقم اللاعب</b> أو اسمه</p>
          </div>
        </div>
      )}

      {/* explosion verdict */}
      {g.phase === 'EXPLODING' && g.clock > 0.9 && (
        <div className="absolute inset-x-0 top-1/3 flex justify-center pointer-events-none">
          <span className="px-6 py-2 rounded-2xl bg-black/70 border border-white/20 text-xl sm:text-3xl font-black text-white animate-in zoom-in-90 duration-300">
            {g.fizzled ? '😏 كانت قنبلة وهمية!' : `💥 خرج ${g.victimName}`}
          </span>
        </div>
      )}

      {/* last events */}
      {(g.phase === 'ACTIVE' || g.phase === 'EXPLODING') && (
        <ul className="absolute bottom-16 start-3 flex flex-col gap-1 pointer-events-none max-w-[44%]">
          {g.feed.slice(0, 3).map(f => (
            <li key={f.id} className="px-3 py-1 rounded-full bg-black/60 text-[11px] sm:text-xs font-bold text-white w-fit">{f.text}</li>
          ))}
        </ul>
      )}

      {/* winner */}
      {g.phase === 'WINNER' && winner && g.clock > 1.2 && (
        <div className="absolute inset-x-0 top-14 flex justify-center p-4 pointer-events-none">
          <div className="w-full max-w-md rounded-3xl bg-[#0b0e1c]/90 border border-amber-400/60 p-4 text-center shadow-[0_0_60px_rgba(250,204,21,0.35)] animate-in zoom-in-90 duration-500">
            <p className="text-amber-300 font-black text-sm">🏆 الناجي الأخير</p>
            <p className="text-3xl sm:text-4xl font-black text-white truncate mt-1">{winner.name}</p>
            <div className="mt-3 flex justify-center gap-2 flex-wrap">
              {ranks.slice(0, 3).map((p, i) => (
                <span key={p.id} className="px-3 py-1 rounded-full bg-white/10 text-xs font-black text-white">
                  {['🥇', '🥈', '🥉'][i]} {p.name}{!p.isBot && <b className="text-emerald-300"> +{sim.POINTS[i]}</b>}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {g.phase === 'INTRO' && <BombIntro secondsLeft={g.auto ? Math.ceil(Math.max(0, g.introLeft)) : null} onStart={openLobby} />}

      {/* host controls */}
      <div className="absolute bottom-3 inset-x-3 flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap">
        {g.phase === 'LOBBY' && (
          <>
            <button onClick={startNow} disabled={g.players.length < 2} className={`${chip} !bg-orange-500 !text-slate-950 disabled:opacity-50`}>
              <Play className="w-4 h-4 fill-current" /> ابدأ الآن
            </button>
            <button onClick={addBots} className={chip}><Users className="w-4 h-4" /> تجربة</button>
            <button onClick={() => { sim.showIntro(g); refresh(); }} className={chip}><BookOpen className="w-4 h-4" /> التعليمات</button>
          </>
        )}
        {g.phase !== 'INTRO' && (
          <button onClick={() => { g.auto = !g.auto; refresh(); }} className={chip} aria-pressed={g.auto}>{g.auto ? '⚡ تلقائي' : '✋ يدوي'}</button>
        )}
        <button onClick={() => setShowTimer(v => !v)} className={`${chip} ${showTimer ? '!border-red-400' : ''}`} title="إظهار المؤقت"><Clock className="w-4 h-4" /></button>
        <button onClick={reset} className={chip} title="لعبة جديدة"><RotateCcw className="w-4 h-4" /></button>
        <button onClick={() => { muted.current = !isMuted; setMuted(!isMuted); }} className={chip} title="الصوت">
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
