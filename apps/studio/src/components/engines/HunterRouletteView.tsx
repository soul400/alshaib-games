'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Play, RotateCcw, Undo2, Users, Volume2, VolumeX, X } from 'lucide-react';
import type { AEPRealtimeEvent, SoundEffectType, TikTokLiveComment } from '@aep/types';
import { soundFX } from '@aep/audio-visual-fx';
import { useStudioStore } from '../../store/useStudioStore';
import * as sim from './hunter/sim';
import { HunterScene } from './hunter/scene3d';
import { HunterIntro } from './hunter/HunterIntro';
import { Wheel } from './hunter/Wheel';

const SOUNDS: Record<sim.HSound, SoundEffectType> = {
  join: 'lock_click',
  tick: 'countdown_tick',
  spin: 'wheel_spin',
  chosen: 'round_start',
  cock: 'lock_click',
  live: 'wrong_answer',
  blank: 'correct_answer',
  shield: 'shield_protect',
  revive: 'winner_announcement',
  win: 'winner_announcement',
  error: 'pin_error',
  power: 'lock_clack',
  skip: 'pin_error',
};

const JOIN = ['العب', 'انضم', 'دخول', 'join', 'play'];
const BOTS = ['سعود', 'محمد', 'أحمد', 'خالد', 'عبدالله', 'فهد', 'سلطان', 'فيصل', 'عمر', 'ياسر', 'تركي', 'ماجد', 'نايف', 'بدر'];

function Avatar({ p, size }: { p: sim.HPlayer; size: string }) {
  return (
    <span className={`relative ${size} rounded-full overflow-hidden grid place-items-center font-black text-white shrink-0 border-[3px]`} style={{ background: p.color, borderColor: 'rgba(255,255,255,.85)' }}>
      <span className="text-[1.4em]">{p.name.charAt(0)}</span>
      {p.avatarUrl && <img src={p.avatarUrl} alt="" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover" onError={e => (e.currentTarget.style.display = 'none')} />}
    </span>
  );
}

/** A victim card: profile picture, big number and name. Easy to read however many players there are. */
function PlayerCard({ p, n, onPick, onRemove, confirming }: { p: sim.HPlayer; n: number; onPick: () => void; onRemove: () => void; confirming: boolean }) {
  const t = n <= 8 ? { box: 'w-32 h-44', av: 'w-20 h-20 text-xl', num: 'text-3xl', name: 'text-sm' }
    : n <= 16 ? { box: 'w-24 h-36', av: 'w-14 h-14 text-base', num: 'text-2xl', name: 'text-xs' }
    : n <= 28 ? { box: 'w-[4.6rem] h-28', av: 'w-11 h-11 text-sm', num: 'text-xl', name: 'text-[10px]' }
    : { box: 'w-16 h-24', av: 'w-9 h-9 text-xs', num: 'text-lg', name: 'text-[9px]' };
  return (
    <div className={`group relative ${t.box} rounded-2xl border-2 bg-gradient-to-b from-white/18 to-black/55 backdrop-blur-sm flex flex-col items-center justify-center gap-1 px-1 shadow-[0_8px_24px_rgba(0,0,0,.5)] hover:scale-105 transition-transform cursor-pointer`} style={{ borderColor: p.color }} onClick={onPick}>
      <span className={`absolute -top-3 start-1/2 -translate-x-1/2 px-3 rounded-full font-black text-white ${t.num} leading-tight shadow-lg`} style={{ background: p.color }}>{p.number}</span>
      <Avatar p={p} size={t.av} />
      <span className={`${t.name} font-black text-white max-w-full truncate leading-tight`}>{p.name}</span>
      {p.shield > 0 && <span className="absolute bottom-1 end-1 text-xs">🛡️</span>}
      <button title="حذف اللاعب" onClick={e => { e.stopPropagation(); onRemove(); }} className={`absolute top-1 end-1 rounded px-1 text-[10px] font-black opacity-0 group-hover:opacity-100 transition ${confirming ? 'bg-red-600 text-white !opacity-100' : 'bg-black/60 text-slate-200'}`}>
        {confirming ? 'تأكيد؟' : '✕'}
      </button>
    </div>
  );
}

export function HunterRouletteView(_props: { question?: unknown; isAnswerRevealed?: boolean }) {
  const { liveComments, tiktokEngine } = useStudioStore();
  const gameRef = useRef(sim.createGame());
  const sceneRef = useRef<HunterScene | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const seen = useRef<Set<string> | null>(null);
  const muted = useRef(false);
  const awarded = useRef(false);
  const prevPhase = useRef<sim.Phase>('INTRO');
  const [, setTick] = useState(0);
  const [isMuted, setMuted] = useState(false);
  const [panel, setPanel] = useState(true);
  const [confirm, setConfirm] = useState<string | null>(null);

  const refresh = useCallback(() => setTick(t => t + 1), []);
  const play = useCallback((s: sim.HSound, vol = 0.7) => {
    if (!muted.current) soundFX.play(SOUNDS[s], vol);
  }, []);
  const apply = useCallback((events: sim.Fx[]) => {
    if (!events.length) return;
    sceneRef.current?.handle(events, gameRef.current);
    events.forEach(e => e.kind === 'sound' && play(e.sound));
  }, [play]);

  const award = useCallback(() => {
    sim.ranking(gameRef.current).slice(0, 3).forEach((p, i) => {
      if (p.isBot) return;
      tiktokEngine.awardPoints({ userId: p.userId, username: p.username, displayName: p.name, avatarUrl: p.avatarUrl, points: sim.POINTS[i] });
    });
  }, [tiktokEngine]);

  useEffect(() => {
    const scene = new HunterScene(stageRef.current!);
    sceneRef.current = scene;
    let frame = 0;
    let last = performance.now();
    let hudAt = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let g = gameRef.current;
      apply(sim.step(g, dt));
      if (prevPhase.current === 'CHARGE' && g.phase === 'SPIN') play('spin');
      prevPhase.current = g.phase;
      if (g.phase === 'WINNER') {
        if (!awarded.current) {
          awarded.current = true;
          award();
        }
        if (g.auto && g.clock > sim.WINNER_SECONDS) {
          gameRef.current = g = sim.createGame('REGISTER');
          awarded.current = false;
          scene.clearEffects();
        }
      }
      scene.update(g, dt, now / 1000);
      // the wheel and the countdowns animate, so refresh quickly while they are on screen
      const fast = g.phase === 'SPIN' || g.phase === 'CHARGE';
      if (now - hudAt > (fast ? 40 : 120)) {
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
  }, [apply, award, refresh, play]);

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
      if (g.phase === 'REGISTER') {
        if (JOIN.includes(text.toLowerCase()) && sim.join(g, { ...c, userId })) play('join', 0.35);
      } else apply(sim.chat(g, userId, text));
    });
    refresh();
  }, [liveComments, apply, play, refresh]);

  useEffect(() => {
    const openedAt = Date.now();
    const done = new Set<string>();
    const onEvent = (e: AEPRealtimeEvent) => {
      if (e.timestamp < openedAt || done.has(e.id)) return;
      done.add(e.id);
      const p = e.payload;
      if (e.type === 'like') sim.like(gameRef.current, p.likeCount || 1);
      if (e.type === 'gift') apply(sim.gift(gameRef.current, String(p.userId), Number(p.totalDiamonds || p.diamondCount || 0)));
    };
    tiktokEngine.onEvent(onEvent);
    return () => tiktokEngine.offEvent(onEvent);
  }, [tiktokEngine, apply]);

  const g = gameRef.current;
  const living = sim.alive(g);
  const hunter = sim.byId(g, g.hunterId);
  const target = g.targetId && g.targetId !== 'self' ? sim.byId(g, g.targetId) : undefined;
  const winner = sim.byId(g, g.winnerId);
  const ranks = g.phase === 'WINNER' ? sim.ranking(g) : [];
  const liveLeft = g.mag.slots.slice(g.mag.idx).filter(Boolean).length;
  const blankLeft = g.mag.slots.length - g.mag.idx - liveLeft;

  const unlock = () => soundFX.play('lock_click', 0.3);
  const openReg = () => { unlock(); sim.openRegistration(g); refresh(); };
  const startNow = () => { unlock(); sim.start(g); refresh(); };
  const reset = () => {
    gameRef.current = sim.createGame('REGISTER');
    awarded.current = false;
    sceneRef.current?.clearEffects();
    refresh();
  };
  const addBots = () => {
    const from = g.players.length;
    for (let i = from; i < Math.min(sim.MAX_PLAYERS, from + 8); i++) sim.join(g, { userId: `bot-${i}`, username: `bot${i}`, displayName: BOTS[i % BOTS.length] }, true);
    refresh();
  };
  const remove = (id: string) => {
    if (confirm !== id) {
      setConfirm(id);
      setTimeout(() => setConfirm(c => (c === id ? null : c)), 3000);
      return;
    }
    setConfirm(null);
    sceneRef.current?.clearEffects();
    sim.removePlayer(g, id);
    refresh();
  };

  const chip = 'h-10 px-2.5 sm:px-3 shrink-0 rounded-xl bg-black/55 border border-white/15 backdrop-blur text-xs font-black text-white flex items-center gap-2 cursor-pointer hover:bg-black/75 transition-colors';
  const topChip = 'px-3 py-1 rounded-full bg-black/55 border border-white/15 backdrop-blur text-xs sm:text-sm font-black text-white';
  const resultText: Record<sim.Outcome, string> = {
    live: `💥 أصابت الرصاصة ${target?.name ?? ''}!`,
    blank: `💨 فارغة! نجا ${target?.name ?? ''} وأخذ درعاً`,
    shield: `🛡️ درع ${target?.name ?? ''} صدّ الرصاصة!`,
    selfLive: `💥 ${hunter?.name ?? ''} أطلق على نفسه وخرج!`,
    selfBlank: `😮‍💨 ${hunter?.name ?? ''} نجا وأخذ درعاً`,
  };
  const showPanel = panel && g.phase !== 'INTRO' && g.phase !== 'WINNER' && g.phase !== 'PICK' && g.phase !== 'SHOT';
  const cinematic = g.phase === 'SHOT' || (g.phase === 'RESULT' && g.clock < 3.4);

  return (
    <div className="relative w-full flex-1 min-h-[max(520px,calc(100dvh-8rem))] rounded-2xl overflow-hidden bg-[#040a08] font-cairo select-none" dir="rtl">
      <div ref={stageRef} className="absolute inset-0" />

      {g.phase === 'SHOT' && g.clock > 2.2 && <div className="absolute inset-0 pointer-events-none animate-pulse" style={{ boxShadow: 'inset 0 0 140px 30px rgba(0,0,0,.8)' }} />}

      {g.phase !== 'INTRO' && (
        <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 pointer-events-none">
          <div className="flex items-center gap-2">
            <span className={topChip}>🎯 روليت الصياد</span>
            {g.round > 0 && g.phase !== 'REGISTER' && <span className={topChip}>الجولة {g.round}</span>}
          </div>
          <span className={topChip}>👥 {living.length}{g.phase !== 'REGISTER' ? ` / ${g.players.length}` : ''}</span>
        </div>
      )}

      {g.phase === 'REGISTER' && (
        <div className="absolute top-14 inset-x-4 flex flex-col items-center gap-2 text-center pointer-events-none">
          <h2 className="px-5 py-1 rounded-2xl bg-black/55 text-2xl sm:text-4xl font-black text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.9)]">
            اكتب <span className="px-3 rounded-xl bg-emerald-500 text-slate-950">العب</span> للتسجيل
          </h2>
          <p className="text-sm sm:text-lg font-black text-amber-300 drop-shadow">
            {g.players.length} / {sim.MAX_PLAYERS} لاعب
            {g.lobbyLeft !== null && ` · تبدأ خلال ${Math.ceil(g.lobbyLeft)} ثانية`}
            {g.players.length < 2 && ' · نحتاج لاعبَين على الأقل'}
          </p>
        </div>
      )}

      {(g.phase === 'CHARGE' || g.phase === 'SPIN') && <Wheel game={g} />}

      {/* victim cards while the hunter chooses */}
      {g.phase === 'PICK' && hunter && (
        <div className="absolute inset-x-3 top-14 bottom-44 overflow-y-auto flex flex-wrap justify-center content-center gap-x-3 gap-y-5 py-3 bg-black/35 rounded-3xl backdrop-blur-[2px]">
          {living.filter(p => p.id !== hunter.id).map(p => (
            <PlayerCard key={p.id} p={p} n={living.length} confirming={confirm === p.id}
              onPick={() => { apply(sim.hostPick(g, p.id)); refresh(); }} onRemove={() => remove(p.id)} />
          ))}
        </div>
      )}

      {/* cinematic bars and the face-off */}
      <div className={`absolute inset-x-0 top-0 bg-black pointer-events-none transition-all duration-700 ${cinematic ? 'h-[11%]' : 'h-0'}`} />
      <div className={`absolute inset-x-0 bottom-0 bg-black pointer-events-none transition-all duration-700 ${cinematic ? 'h-[11%]' : 'h-0'}`} />
      {cinematic && hunter && (
        <div className="absolute inset-x-0 top-[12%] flex items-center justify-center gap-4 pointer-events-none">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-black/65 border border-amber-400/60">
            <Avatar p={hunter} size="w-12 h-12 text-lg" />
            <span className="text-lg font-black text-white max-w-[10ch] truncate">{hunter.name}</span>
          </div>
          <span className="text-3xl">{g.selfShot ? '🔫💭' : '🔫'}</span>
          {!g.selfShot && target && (
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-black/65 border ${g.phase === 'RESULT' && g.outcome === 'live' ? 'border-red-400' : 'border-white/30'}`}>
              <Avatar p={target} size="w-12 h-12 text-lg" />
              <span className="text-lg font-black text-white max-w-[10ch] truncate">{target.name}</span>
              <span className="px-2 rounded-full text-sm font-black text-white" style={{ background: target.color }}>{target.number}</span>
            </div>
          )}
        </div>
      )}

      {/* hunter is choosing */}
      {g.phase === 'PICK' && hunter && (
        <div className="absolute bottom-16 inset-x-0 flex justify-center pointer-events-none">
          <div className="px-5 py-2 rounded-2xl bg-black/70 border-2 border-amber-400/70 backdrop-blur text-center min-w-[260px]">
            <p className="text-amber-300 text-xs font-black">🎯 الصياد</p>
            <p className="text-2xl sm:text-3xl font-black text-white max-w-[14ch] truncate mx-auto">{hunter.name}</p>
            <p className="text-[11px] sm:text-sm font-bold text-slate-200 mt-0.5">اكتب <b className="text-amber-300">رقم الضحية</b> أو اسمها، أو <b className="text-rose-300">«أنا»</b></p>
            <div className="mt-1.5 h-2 rounded-full bg-white/15 overflow-hidden">
              <div className={`h-full ${g.pickLeft < 10 ? 'bg-red-500' : 'bg-amber-400'}`} style={{ width: `${(g.pickLeft / sim.PICK_SECONDS) * 100}%` }} />
            </div>
            <p className="text-[11px] font-black text-slate-300 mt-0.5 tabular-nums">{Math.ceil(g.pickLeft)} ث</p>
          </div>
        </div>
      )}

      {g.phase === 'SHOT' && (
        <div className="absolute inset-x-0 bottom-[13%] flex justify-center pointer-events-none">
          <span className="px-6 py-2 rounded-2xl bg-black/70 border border-white/20 text-lg sm:text-2xl font-black text-white animate-pulse">
            {g.clock < 3 ? (g.selfShot ? 'يوجّه المسدس لنفسه...' : 'حبس الأنفاس...') : '...'}
          </span>
        </div>
      )}
      {g.phase === 'RESULT' && g.outcome && (
        <div className="absolute inset-x-0 bottom-[13%] flex justify-center pointer-events-none">
          <span className={`px-6 py-2 rounded-2xl border text-xl sm:text-3xl font-black text-white animate-in zoom-in-90 duration-300 ${g.outcome === 'live' || g.outcome === 'selfLive' ? 'bg-red-700/80 border-red-300' : 'bg-emerald-700/80 border-emerald-300'}`}>
            {resultText[g.outcome]}
          </span>
        </div>
      )}

      {/* magazine */}
      {['PICK', 'SHOT', 'RESULT', 'CHARGE', 'SPIN'].includes(g.phase) && (
        <div className="absolute bottom-16 start-3 pointer-events-none rounded-2xl bg-black/65 border border-white/15 backdrop-blur px-3 py-2">
          <p className="text-[11px] font-black text-slate-200 mb-1">🔫 المسدس · {liveLeft} حية · {blankLeft} فارغة</p>
          <div className={`flex gap-1.5 ${g.phase === 'SHOT' ? 'animate-pulse' : ''}`}>
            {g.mag.slots.map((_, i) => {
              const used = g.mag.used[i];
              return (
                <span key={i} className={`grid place-items-center w-7 h-7 rounded-full border-2 text-[12px] font-black ${used === undefined ? 'border-white/30 bg-white/10 text-white/60' : used === 'live' || used === 'selfLive' ? 'border-red-300 bg-red-600 text-white' : used === 'shield' ? 'border-sky-300 bg-sky-600 text-white' : 'border-slate-300 bg-slate-500 text-white'}`}>
                  {used === undefined ? '?' : used === 'live' || used === 'selfLive' ? '●' : used === 'shield' ? '🛡' : '○'}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {(g.phase === 'PICK' || g.phase === 'RESULT') && (
        <ul className="absolute bottom-36 start-3 flex flex-col gap-1 pointer-events-none max-w-[44%]">
          {g.feed.slice(0, 3).map(f => (
            <li key={f.id} className="px-3 py-1 rounded-full bg-black/60 text-[11px] sm:text-xs font-bold text-white w-fit">{f.text}</li>
          ))}
        </ul>
      )}

      {g.phase === 'WINNER' && winner && g.clock > 1.2 && (
        <div className="absolute inset-x-0 top-14 flex justify-center p-4 pointer-events-none">
          <div className="w-full max-w-md rounded-3xl bg-[#0b0e1c]/90 border border-amber-400/60 p-4 text-center shadow-[0_0_60px_rgba(250,204,21,0.35)] animate-in zoom-in-90 duration-500">
            <p className="text-amber-300 font-black text-sm">🏆 آخر ناجٍ</p>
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

      {/* host panel: aim for the hunter, remove players who left */}
      {showPanel && (
        <div className="absolute top-14 end-3 w-52 max-h-[52%] overflow-y-auto rounded-2xl bg-black/70 border border-white/15 backdrop-blur p-2 text-white">
          <p className="text-[11px] font-black text-slate-300 px-1 pb-1">اللاعبون ({g.players.length})</p>
          {g.phase === 'PICK' && (
            <button onClick={() => { apply(sim.hostPick(g, 'self')); refresh(); }} className="mb-1.5 w-full rounded-lg bg-rose-600/80 text-[11px] font-black py-1">🔫 الصياد على نفسه</button>
          )}
          <ul className="flex flex-col gap-1">
            {g.players.map(p => (
              <li key={p.id} className={`flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-xs font-bold ${p.alive ? 'bg-white/8' : 'bg-white/[0.03] opacity-50 line-through'}`}>
                <span className="w-5 h-5 rounded-full grid place-items-center text-[10px] font-black shrink-0" style={{ background: p.color }}>{p.number}</span>
                <span className="truncate flex-1">{p.name}{p.shield > 0 && ' 🛡️'}</span>
                {g.phase === 'PICK' && p.alive && p.id !== g.hunterId && (
                  <button title="اختيار كضحية" onClick={() => { apply(sim.hostPick(g, p.id)); refresh(); }} className="px-1 rounded bg-amber-400 text-slate-950 text-[11px] font-black">🎯</button>
                )}
                <button title="حذف اللاعب" onClick={() => remove(p.id)} className={`rounded px-1 text-[11px] font-black ${confirm === p.id ? 'bg-red-600 text-white' : 'bg-white/10 text-slate-300 hover:bg-red-600/70'}`}>
                  {confirm === p.id ? 'تأكيد؟' : <X className="w-3 h-3" />}
                </button>
              </li>
            ))}
          </ul>
          {g.removed.length > 0 && (
            <div className="mt-2 border-t border-white/10 pt-1.5">
              <p className="text-[11px] font-black text-slate-400 px-1">المحذوفون</p>
              {g.removed.map(p => (
                <div key={p.id} className="flex items-center gap-1.5 px-1.5 py-0.5 text-xs font-bold text-slate-300">
                  <span className="truncate flex-1">{p.name}</span>
                  <button title="إعادة اللاعب" onClick={() => { sim.restorePlayer(g, p.id); refresh(); }} className="rounded bg-emerald-600/70 px-1"><Undo2 className="w-3 h-3" /></button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {g.phase === 'INTRO' && <HunterIntro secondsLeft={g.auto ? Math.ceil(Math.max(0, g.introLeft)) : null} onStart={openReg} />}

      <div className="absolute bottom-3 inset-x-3 flex items-center justify-center gap-1.5 sm:gap-2 flex-wrap">
        {g.phase === 'REGISTER' && (
          <>
            <button onClick={startNow} disabled={g.players.length < 2} className={`${chip} !bg-emerald-500 !text-slate-950 disabled:opacity-50`}>
              <Play className="w-4 h-4 fill-current" /> ابدأ الآن
            </button>
            <button onClick={addBots} className={chip}><Users className="w-4 h-4" /> تجربة</button>
            <button onClick={() => { sim.showIntro(g); refresh(); }} className={chip}><BookOpen className="w-4 h-4" /> التعليمات</button>
          </>
        )}
        {g.phase !== 'INTRO' && (
          <>
            <button onClick={() => setPanel(v => !v)} className={chip}><Users className="w-4 h-4" /> اللاعبون</button>
            <button onClick={() => { g.auto = !g.auto; refresh(); }} className={chip} aria-pressed={g.auto}>{g.auto ? '⚡ تلقائي' : '✋ يدوي'}</button>
          </>
        )}
        <button onClick={reset} className={chip} title="لعبة جديدة"><RotateCcw className="w-4 h-4" /></button>
        <button onClick={() => { muted.current = !isMuted; setMuted(!isMuted); }} className={chip} title="الصوت">
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
