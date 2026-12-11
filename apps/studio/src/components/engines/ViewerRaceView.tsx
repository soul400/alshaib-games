'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Play, RotateCcw, Users, Volume2, VolumeX } from 'lucide-react';
import type { AEPRealtimeEvent, SoundEffectType, TikTokLiveComment } from '@aep/types';
import { isRaceBoostComment, isRaceJoinComment } from '@aep/game-engines';
import { soundFX } from '@aep/audio-visual-fx';
import { useStudioStore } from '../../store/useStudioStore';
import * as sim from './race/sim';
import { createScene, draw } from './race/render';

const SOUNDS: Record<sim.RaceSound, SoundEffectType> = {
  join: 'lock_click',
  tick: 'countdown_tick',
  start: 'race_horn',
  turbo: 'race_turbo',
  overtake: 'overtake_swoosh',
  win: 'winner_announcement',
};

const BOT_NAMES = ['سعود', 'محمد', 'أحمد', 'خالد', 'عبدالله', 'فهد', 'سلطان', 'فيصل', 'عمر', 'ياسر', 'تركي', 'ماجد'];

export function ViewerRaceView(_props: { question?: unknown; isAnswerRevealed?: boolean }) {
  const { liveComments, tiktokEngine } = useStudioStore();
  const raceRef = useRef(sim.createRace());
  const sceneRef = useRef(createScene());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const seen = useRef<Set<string> | null>(null);
  const muted = useRef(false);
  const autoRef = useRef(true);
  const [, setTick] = useState(0);
  const [isMuted, setMuted] = useState(false);
  const [auto, setAuto] = useState(true);

  const refresh = useCallback(() => setTick(t => t + 1), []);

  const play = useCallback((sound: sim.RaceSound | null) => {
    if (sound && !muted.current) soundFX.play(SOUNDS[sound], sound === 'join' ? 0.35 : 0.7);
  }, []);

  const award = useCallback(() => {
    // points for the real viewers on the podium
    sim.standings(raceRef.current).slice(0, 3).forEach((h, i) => {
      if (h.isBot) return;
      tiktokEngine.awardPoints({ userId: h.id, username: h.username, displayName: h.name, avatarUrl: h.avatarUrl, points: [500, 300, 150][i] });
    });
  }, [tiktokEngine]);

  // animation loop: simulation and drawing live outside React, the HUD refreshes ~8x a second
  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    let frame = 0;
    let last = performance.now();
    let hudAt = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const race = raceRef.current;
      if (!autoRef.current && race.phase === 'LOBBY') race.lobbyLeft = null;

      sim.step(race, dt).forEach(sound => {
        play(sound);
        if (sound === 'win') award();
      });
      if (race.phase === 'PODIUM' && autoRef.current && race.clock > sim.PODIUM_SECONDS) {
        raceRef.current = sim.createRace();
        sceneRef.current.particles = [];
      }

      const ratio = window.devicePixelRatio || 1;
      const { clientWidth: w, clientHeight: h } = canvas;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw(ctx, w, h, raceRef.current, sceneRef.current, dt, now / 1000);

      if (now - hudAt > 120) {
        hudAt = now;
        refresh();
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [play, award, refresh]);

  // chat: join in the lobby, sprint / cheer during the race
  useEffect(() => {
    // comments already on screen when the game opens are old news
    if (seen.current === null) {
      seen.current = new Set(liveComments.map(c => c.id));
      return;
    }
    [...liveComments].reverse().forEach((c: TikTokLiveComment) => {
      if (seen.current!.has(c.id)) return;
      seen.current!.add(c.id);
      const race = raceRef.current;
      const userId = String(c.userId || c.username);
      if (race.phase === 'LOBBY') {
        if (isRaceJoinComment(c.comment) && sim.join(race, { ...c, userId })) play('join');
      } else {
        play(sim.chat(race, userId, c.comment, isRaceBoostComment(c.comment)));
      }
    });
    refresh();
  }, [liveComments, play, refresh]);

  // likes and gifts from riders
  useEffect(() => {
    const openedAt = Date.now();
    const done = new Set<string>();
    const onEvent = (e: AEPRealtimeEvent) => {
      // the server replays recent events after a reconnect: count each one once
      if (e.timestamp < openedAt || done.has(e.id)) return;
      done.add(e.id);
      const p = e.payload;
      if (e.type === 'like') play(sim.like(raceRef.current, String(p.userId), p.likeCount || 1));
      if (e.type === 'gift') play(sim.gift(raceRef.current, String(p.userId), p.giftName, p.totalDiamonds || p.diamondCount || 1));
    };
    tiktokEngine.onEvent(onEvent);
    return () => tiktokEngine.offEvent(onEvent);
  }, [tiktokEngine, play]);

  const race = raceRef.current;
  const order = sim.standings(race);

  const startNow = () => {
    soundFX.play('lock_click', 0.3); // unlocks audio on the host's click
    sim.start(race);
    refresh();
  };
  const reset = () => {
    raceRef.current = sim.createRace();
    sceneRef.current.particles = [];
    refresh();
  };
  const addBots = () => {
    const from = race.horses.length;
    for (let i = from; i < Math.min(sim.MAX_HORSES, from + 6); i++) {
      sim.join(race, { userId: `bot-${i}`, username: `bot${i}`, displayName: BOT_NAMES[i], avatarUrl: '' }, true);
    }
    refresh();
  };

  const chip = 'h-10 px-2.5 sm:px-3 shrink-0 rounded-xl bg-black/55 border border-white/15 backdrop-blur text-xs font-black text-white flex items-center gap-2 cursor-pointer hover:bg-black/75 transition-colors';

  return (
    <div className="relative w-full flex-1 min-h-[420px] overflow-hidden bg-[#070b1f] font-cairo select-none" dir="rtl">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* progress bar and top three */}
      {(race.phase === 'RACING' || race.phase === 'PODIUM') && (
        <div className="absolute top-3 inset-x-3 flex flex-col gap-2 pointer-events-none">
          <div className="relative h-3 rounded-full bg-black/50 border border-white/15" dir="ltr">
            {race.horses.map(h => (
              <span key={h.id} className="absolute top-1/2 w-4 h-4 -mt-2 -ml-2 rounded-full border-2 border-white text-[8px] leading-3 text-center font-black text-white" style={{ left: `${Math.min(100, (h.x / sim.TRACK_METERS) * 100)}%`, background: h.color }}>
                {h.number}
              </span>
            ))}
          </div>
          <ol className="flex gap-2 justify-center flex-wrap">
            {order.slice(0, 3).map((h, i) => (
              <li key={h.id} className="px-3 py-1 rounded-full bg-black/60 border border-white/15 text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
                <span>{['🥇', '🥈', '🥉'][i]}</span>
                <span className="max-w-[9ch] truncate">{h.name}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* lobby */}
      {race.phase === 'LOBBY' && (
        <div className="absolute top-4 inset-x-4 flex flex-col items-center gap-2 text-center pointer-events-none">
          <h2 className="text-2xl sm:text-4xl font-black text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.9)]">
            اكتب <span className="px-3 rounded-xl bg-amber-400 text-slate-950">العب</span> وادخل السباق
          </h2>
          <p className="px-3 py-1 rounded-full bg-black/60 text-xs sm:text-sm font-bold text-slate-200">
            أثناء السباق: اكتب «اسرع» · كبّس · أو اكتب رقم الحصان لتشجيعه
          </p>
          <p className="text-sm sm:text-lg font-black text-amber-300 drop-shadow">
            {race.horses.length} / {sim.MAX_HORSES} متسابق
            {race.lobbyLeft !== null && ` · ينطلق خلال ${Math.ceil(race.lobbyLeft)} ثانية`}
          </p>
        </div>
      )}

      {race.phase === 'COUNTDOWN' && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <span key={Math.floor(race.clock)} className="text-[9rem] font-black text-white drop-shadow-[0_0_40px_rgba(250,204,21,0.9)] animate-in zoom-in-50 duration-300">
            {Math.max(1, 3 - Math.floor(race.clock))}
          </span>
        </div>
      )}

      {/* podium */}
      {race.phase === 'PODIUM' && race.clock > 1.2 && (
        <div className="absolute inset-0 flex items-center justify-center p-4 pointer-events-none">
          <div className="w-full max-w-lg rounded-3xl bg-[#0b0e1c]/90 border border-amber-400/50 p-5 text-center shadow-[0_0_60px_rgba(250,204,21,0.35)]">
            <p className="text-amber-300 font-black text-sm">🏆 بطل السباق</p>
            <p className="text-3xl sm:text-4xl font-black text-white truncate mt-1">{order[0]?.name}</p>
            <div className="mt-4 flex items-end justify-center gap-3">
              {[1, 0, 2].map(i => order[i] && (
                <div key={order[i].id} className="flex flex-col items-center gap-1 w-24">
                  <span className="text-xs font-bold text-white truncate max-w-full">{order[i].name}</span>
                  <div className="w-full rounded-t-xl flex items-start justify-center pt-1 text-2xl" style={{ height: [96, 68, 48][i], background: order[i].color }}>
                    {['🥇', '🥈', '🥉'][i]}
                  </div>
                  {!order[i].isBot && <span className="text-[11px] font-black text-emerald-300">+{[500, 300, 150][i]}</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* latest moments */}
      {race.phase === 'RACING' && race.feed[0] && (
        <div key={race.feed[0].id} className="absolute bottom-16 inset-x-0 flex justify-center pointer-events-none">
          <span className="px-4 py-1.5 rounded-full bg-black/70 text-sm font-black text-white animate-in slide-in-from-bottom-2">{race.feed[0].text}</span>
        </div>
      )}

      {/* host controls */}
      <div className="absolute bottom-3 inset-x-3 flex items-center justify-center gap-1.5 sm:gap-2">
        {race.phase === 'LOBBY' ? (
          <>
            <button onClick={startNow} disabled={race.horses.length < 2} className={`${chip} !bg-amber-400 !text-slate-950 disabled:opacity-50`}>
              <Play className="w-4 h-4 fill-current" /> انطلق الآن
            </button>
            <button onClick={addBots} className={chip}><Users className="w-4 h-4" /> تجربة</button>
            <button onClick={() => { autoRef.current = !auto; setAuto(!auto); if (!auto && race.horses.length >= 2) race.lobbyLeft = sim.LOBBY_SECONDS; }} className={chip} aria-pressed={auto}>
              {auto ? '⚡ تلقائي' : '✋ يدوي'}
            </button>
          </>
        ) : null}
        <button onClick={reset} className={chip} title="سباق جديد"><RotateCcw className="w-4 h-4" /></button>
        <button onClick={() => { muted.current = !isMuted; setMuted(!isMuted); }} className={chip} title="الصوت">
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
