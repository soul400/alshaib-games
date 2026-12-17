'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Flag, RotateCcw, Send, Volume2, VolumeX } from 'lucide-react';
import type { AEPRealtimeEvent, SoundEffectType, TikTokLiveComment, WhatDoTheySayQuestion } from '@aep/types';
import { soundFX, triggerVisualEffect } from '@aep/audio-visual-fx';
import { useStudioStore } from '../../store/useStudioStore';
import * as sim from './feud/sim';
import { FeudIntro } from './feud/FeudIntro';

interface Props {
  question: WhatDoTheySayQuestion;
  isAnswerRevealed?: boolean;
}

const TEAM = {
  RED: { name: 'الفريق الأحمر', short: 'الأحمر', color: '#ef4444', dark: '#7f1d1d', emoji: '🔴' },
  BLUE: { name: 'الفريق الأزرق', short: 'الأزرق', color: '#3b82f6', dark: '#1e3a8a', emoji: '🔵' },
} as const;

const BOTS = ['سعود', 'محمد', 'أحمد', 'خالد', 'عبدالله', 'فهد', 'سلطان', 'فيصل', 'عمر', 'ياسر', 'تركي', 'ماجد'];

const SOUNDS: Record<string, SoundEffectType> = {
  reveal: 'correct_answer',
  gift: 'winner_announcement',
  strike: 'wrong_answer',
  tick: 'countdown_tick',
  join: 'lock_click',
  auto: 'lock_click',
  roundEnd: 'show_end',
  matchEnd: 'winner_announcement',
};

function Avatar({ m, size = 'w-8 h-8 text-xs' }: { m: { displayName: string; avatarUrl: string; team?: sim.Team }; size?: string }) {
  const c = m.team ? TEAM[m.team].color : '#64748b';
  return (
    <span className={`relative ${size} rounded-full overflow-hidden grid place-items-center font-black text-white shrink-0 border-2`} style={{ background: c, borderColor: 'rgba(255,255,255,.85)' }}>
      <span>{(m.displayName || '?').charAt(0)}</span>
      {m.avatarUrl && <img src={m.avatarUrl} alt="" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover" onError={e => (e.currentTarget.style.display = 'none')} />}
    </span>
  );
}

function TeamPanel({ team, g }: { team: sim.Team; g: sim.Game }) {
  const t = TEAM[team];
  const score = team === 'RED' ? g.red : g.blue;
  const round = team === 'RED' ? g.roundRed : g.roundBlue;
  const members = Object.values(g.members).filter(m => m.team === team);
  const top = [...members].sort((a, b) => b.score - a.score).slice(0, 3);
  const lead = score > (team === 'RED' ? g.blue : g.red);
  return (
    <div className={`relative rounded-2xl px-3 py-2 flex items-center gap-3 border-2 overflow-hidden transition-all ${lead ? 'scale-[1.02]' : ''}`} style={{ background: `linear-gradient(160deg, ${t.dark}, #050b1d 85%)`, borderColor: t.color, boxShadow: lead ? `0 0 30px ${t.color}88` : `0 0 12px ${t.color}33` }}>
      <p key={score} className="text-4xl sm:text-6xl font-black text-white tabular-nums leading-none min-w-[3ch] text-center animate-[feudpop_.5s_ease-out]">{score}</p>
      <div className="min-w-0 flex-1">
        <p className="text-sm sm:text-lg font-black truncate" style={{ color: t.color }}>{t.emoji} {t.name}</p>
        <p className="text-[11px] sm:text-xs font-bold text-slate-300">{members.length} لاعب {round > 0 && <span className="text-emerald-300 font-black">· +{round}</span>}</p>
        <div className="mt-1 flex items-center gap-1 min-h-6">
          {top.map(m => <Avatar key={m.userId} m={m} size="w-6 h-6 text-[10px]" />)}
          {top.length === 0 ? <span className="text-[11px] text-slate-400 font-bold">اكتب «{t.short}» للانضمام</span> : <span className="text-[11px] font-bold text-slate-300 truncate">⭐ {top[0].displayName}</span>}
        </div>
      </div>
    </div>
  );
}

function CardView({ card, host, onClick }: { card: sim.Card; host: boolean; onClick: () => void }) {
  const by = card.by;
  const c = by ? TEAM[by.team].color : '#94a3b8';
  return (
    <button onClick={host ? onClick : undefined} disabled={card.revealed} className="relative h-[3.6rem] sm:h-[4.6rem] w-full [perspective:900px] text-right group" aria-label={`إجابة ${card.rank}`}>
      <div className="absolute inset-0 transition-transform duration-700 ease-out [transform-style:preserve-3d]" style={{ transform: card.revealed ? 'rotateX(180deg)' : 'rotateX(0)' }}>
        {/* hidden face */}
        <div className="absolute inset-0 rounded-2xl grid place-items-center [backface-visibility:hidden] border-2 border-amber-300/60 bg-gradient-to-b from-[#1d4ed8] to-[#1e1b4b] shadow-[inset_0_2px_0_rgba(255,255,255,.25),0_6px_14px_rgba(0,0,0,.45)] group-hover:brightness-110">
          <span className="grid place-items-center w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-gradient-to-b from-amber-200 to-amber-500 text-black text-xl sm:text-2xl font-black shadow-[0_0_14px_rgba(251,191,36,.6)]">{card.rank}</span>
        </div>
        {/* revealed face */}
        <div className="absolute inset-0 rounded-2xl flex items-center gap-2 sm:gap-3 px-2 sm:px-3 [backface-visibility:hidden] border-2" style={{ transform: 'rotateX(180deg)', borderColor: c, background: card.auto ? 'linear-gradient(180deg,#334155,#0f172a)' : `linear-gradient(180deg, ${by ? TEAM[by.team].color : '#475569'}, #0b1220 130%)`, boxShadow: `0 0 18px ${c}66` }}>
          <span className="text-2xl sm:text-3xl shrink-0">{card.emoji}</span>
          <span className="flex-1 min-w-0">
            <span className="block text-white font-black text-base sm:text-xl leading-tight truncate">{card.title}</span>
            {by && <span className="flex items-center gap-1 text-[10px] sm:text-[11px] font-bold text-white/85 truncate"><Avatar m={by} size="w-4 h-4 text-[8px]" />{by.displayName}</span>}
            {card.auto && <span className="block text-[10px] font-bold text-slate-300">لم يُكشف بالشات</span>}
          </span>
          <span className="shrink-0 grid place-items-center min-w-11 sm:min-w-14 h-9 sm:h-11 px-2 rounded-xl bg-black/55 text-amber-300 font-black text-xl sm:text-2xl tabular-nums">{card.points}</span>
        </div>
      </div>
    </button>
  );
}

export function WhatDoTheySayView({ question }: Props) {
  const { liveComments, tiktokEngine, controlState, currentRound, nextQuestion } = useStudioStore();
  const gameRef = useRef(sim.createGame());
  const seen = useRef<Set<string> | null>(null);
  const muted = useRef(false);
  const advancing = useRef(false);
  const nextRef = useRef(nextQuestion);
  nextRef.current = nextQuestion;
  const [, setTick] = useState(0);
  const [isMuted, setMuted] = useState(false);
  const [flash, setFlash] = useState<{ id: number; kind: 'strike' | 'reveal'; text: string; team?: sim.Team } | null>(null);
  const [probe, setProbe] = useState('');
  const flashId = useRef(0);

  const refresh = useCallback(() => setTick(t => t + 1), []);
  const play = useCallback((k: string, vol = 0.6) => {
    if (!muted.current && SOUNDS[k]) soundFX.play(SOUNDS[k], vol);
  }, []);

  const apply = useCallback((events: sim.Fx[]) => {
    for (const e of events) {
      if (e.t === 'reveal') {
        play(e.gift ? 'gift' : 'reveal', 0.8);
        triggerVisualEffect('confetti');
        const id = ++flashId.current;
        setFlash({ id, kind: 'reveal', text: `${e.by.displayName} كشف «${e.card.title}» +${e.points}`, team: e.by.team });
        setTimeout(() => setFlash(f => (f && f.id === id ? null : f)), 3200);
      } else if (e.t === 'strike') {
        play('strike', 0.25);
        const id = ++flashId.current;
        setFlash({ id, kind: 'strike', text: 'X' });
        setTimeout(() => setFlash(f => (f && f.id === id ? null : f)), 700);
      } else if (e.t === 'award') {
        if (e.member.userId !== 'host' && !e.member.userId.startsWith('bot-')) {
          tiktokEngine?.awardPoints({ userId: e.member.userId, username: e.member.username, displayName: e.member.displayName, avatarUrl: e.member.avatarUrl, points: e.points });
        }
      } else if (e.t === 'matchEnd') {
        play('matchEnd', 0.9);
        triggerVisualEffect('confetti');
      } else play(e.t, 0.45);
    }
  }, [play, tiktokEngine]);

  // new question from the show
  useEffect(() => {
    if (!question?.answers?.length) return;
    const g = gameRef.current;
    if (g.qid === question.id) return;
    advancing.current = false;
    const total = currentRound?.questions?.length || 1;
    sim.startQuestion(g, question as unknown as sim.QuestionInput, controlState?.currentQuestionIndex || 0, total);
    refresh();
  }, [question?.id, currentRound?.questions?.length, controlState?.currentQuestionIndex, question, refresh]);

  // main loop
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let hudAt = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const g = gameRef.current;
      if (g.qid) {
        const r = sim.step(g, dt);
        if (r.fx.length) apply(r.fx);
        if (r.autoNext && !advancing.current) {
          advancing.current = true;
          if (g.qIndex >= g.qTotal - 1) apply(sim.finishMatch(g));
          else nextRef.current();
        }
      }
      if (now - hudAt > 100) { hudAt = now; refresh(); }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [apply, refresh]);

  // chat
  useEffect(() => {
    if (seen.current === null) {
      seen.current = new Set(liveComments.map(c => c.id));
      return;
    }
    [...liveComments].reverse().forEach((c: TikTokLiveComment) => {
      if (seen.current!.has(c.id)) return;
      seen.current!.add(c.id);
      const p: sim.Person = { userId: String(c.userId || c.username), username: c.username, displayName: c.displayName || c.username, avatarUrl: c.avatarUrl };
      apply(sim.chat(gameRef.current, p, (c.comment || '').trim()));
    });
    refresh();
  }, [liveComments, apply, refresh]);

  // gifts
  useEffect(() => {
    if (!tiktokEngine) return;
    const openedAt = Date.now();
    const done = new Set<string>();
    const onEvent = (e: AEPRealtimeEvent) => {
      if (e.timestamp < openedAt || done.has(e.id) || e.type !== 'gift') return;
      done.add(e.id);
      const p = e.payload;
      const person: sim.Person = { userId: String(p.userId || p.username), username: p.username, displayName: p.displayName || p.username, avatarUrl: p.avatarUrl };
      apply(sim.gift(gameRef.current, person, Number(p.totalDiamonds || p.diamondCount || 0)));
    };
    tiktokEngine.onEvent(onEvent);
    return () => tiktokEngine.offEvent(onEvent);
  }, [tiktokEngine, apply]);

  const g = gameRef.current;
  const hostPerson = (i: number): sim.Person => ({ userId: `bot-${i}`, username: `bot${i}`, displayName: BOTS[i % BOTS.length], avatarUrl: '' });
  const tryAnswer = () => {
    const text = probe.trim();
    if (!text) return;
    setProbe('');
    apply(sim.chat(g, hostPerson(Math.floor(Math.random() * 40)), text));
    refresh();
  };
  const addBots = () => {
    for (let i = 0; i < 8; i++) apply(sim.chat(g, hostPerson(i + Object.keys(g.members).length), i % 2 ? 'أحمر' : 'ازرق'));
    refresh();
  };
  const resetAll = () => {
    sim.resetScores(g);
    g.phase = 'INTRO';
    g.clock = 0;
    const total = currentRound?.questions?.length || 1;
    if (question?.answers?.length) sim.startQuestion(g, question as unknown as sim.QuestionInput, controlState?.currentQuestionIndex || 0, total);
    refresh();
  };

  const secs = Math.ceil(g.timeLeft);
  const timePct = g.timeTotal ? (g.timeLeft / g.timeTotal) * 100 : 0;
  const urgent = g.phase === 'PLAYING' && g.timeLeft <= 10;
  const roundWinner = g.endWinner;
  const matchWinner = sim.winnerOf(g);
  const ranks = g.phase === 'MATCH_END' ? sim.ranking(g).slice(0, 5) : [];
  const firstHalf = g.cards.slice(0, Math.ceil(g.cards.length / 2));
  const secondHalf = g.cards.slice(Math.ceil(g.cards.length / 2));

  return (
    <div className="relative w-full max-w-[1400px] mx-auto rounded-[2rem] overflow-hidden border border-amber-300/30 shadow-[0_0_60px_rgba(30,64,175,.35)] text-white min-h-[560px]" dir="rtl" style={{ background: 'radial-gradient(ellipse at 50% 0%, #1e3a8a 0%, #0b1030 55%, #050816 100%)' }}>
      <style>{`@keyframes feudpop{0%{transform:scale(1.5);color:#fde047}100%{transform:scale(1)}}@keyframes feudx{0%{transform:scale(.3);opacity:0}25%{transform:scale(1.15);opacity:1}100%{transform:scale(1);opacity:0}}@keyframes feudslide{0%{transform:translateY(24px);opacity:0}15%,85%{transform:translateY(0);opacity:1}100%{transform:translateY(-12px);opacity:0}}`}</style>
      {/* stage lights */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 opacity-40" style={{ background: 'repeating-conic-gradient(from 0deg at 50% -20%, rgba(250,204,21,.35) 0 6deg, transparent 6deg 18deg)' }} />

      <div className="relative p-3 sm:p-5 flex flex-col gap-3">
        {/* header */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/40 text-amber-200 text-xs sm:text-sm font-black">{g.category || 'استطلاع'}</span>
            <span className="px-3 py-1 rounded-full bg-white/10 text-xs sm:text-sm font-bold">سؤال {g.qIndex + 1} من {g.qTotal}</span>
            {g.mult > 1 && <span className="px-3 py-1 rounded-full bg-gradient-to-l from-rose-500 to-orange-500 text-white text-xs sm:text-sm font-black animate-pulse">🔥 جولة مضاعفة ×{g.mult}</span>}
          </div>
          <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-slate-200">
            <span className="hidden sm:inline px-3 py-1 rounded-full bg-white/10">اكتب «أحمر» أو «أزرق» للانضمام</span>
          </div>
        </div>

        {/* question */}
        <div className="relative rounded-3xl border-2 border-amber-300/60 bg-gradient-to-b from-[#0b1b57] to-[#0a1033] px-4 py-3 sm:py-5 text-center shadow-[0_0_34px_rgba(251,191,36,.25)]">
          <h2 className="text-2xl sm:text-4xl font-black leading-snug text-white drop-shadow">{g.title || '...'}</h2>
          <div className="mt-3 flex items-center gap-3">
            <div className="flex-1 h-3 rounded-full bg-black/50 overflow-hidden border border-white/10">
              <div className={`h-full rounded-full transition-[width] duration-200 ${urgent ? 'bg-red-500 animate-pulse' : 'bg-gradient-to-l from-amber-300 to-orange-500'}`} style={{ width: `${g.phase === 'PLAYING' ? timePct : 0}%` }} />
            </div>
            <span className={`min-w-12 text-2xl sm:text-3xl font-black tabular-nums ${urgent ? 'text-red-400' : 'text-amber-300'}`}>{g.phase === 'PLAYING' ? secs : '—'}</span>
          </div>
        </div>

        {/* teams */}
        <div className="grid grid-cols-2 gap-3">
          <TeamPanel team="RED" g={g} />
          <TeamPanel team="BLUE" g={g} />
        </div>

        {/* board */}
        <div className="grid sm:grid-cols-2 gap-2.5 sm:gap-3">
          {[firstHalf, secondHalf].map((col, ci) => (
            <div key={ci} className="flex flex-col gap-2.5 sm:gap-3">
              {col.map(card => <CardView key={card.rank} card={card} host onClick={() => { apply(sim.hostReveal(g, card.rank)); refresh(); }} />)}
            </div>
          ))}
        </div>

        {/* last reveal / round result */}
        <div className="min-h-12 flex items-center justify-center">
          {g.phase === 'ROUND_END' ? (
            <div className="px-6 py-2.5 rounded-2xl bg-black/60 border-2 text-lg sm:text-2xl font-black text-center" style={{ borderColor: roundWinner && roundWinner !== 'TIE' ? TEAM[roundWinner].color : '#fbbf24' }}>
              {roundWinner === 'TIE' ? '🤝 تعادل في هذا السؤال' : roundWinner ? <>🏆 {TEAM[roundWinner].name} يربح السؤال <span className="text-amber-300 tabular-nums">+{roundWinner === 'RED' ? g.roundRed : g.roundBlue}</span></> : 'لم يُجَب على هذا السؤال'}
            </div>
          ) : flash?.kind === 'reveal' ? (
            <div key={flash.id} className="px-5 py-2 rounded-2xl text-base sm:text-xl font-black text-white animate-[feudslide_3.2s_ease-out_forwards]" style={{ background: flash.team ? TEAM[flash.team].color : '#475569', boxShadow: `0 0 24px ${flash.team ? TEAM[flash.team].color : '#475569'}88` }}>✅ {flash.text}</div>
          ) : (
            <span className="text-slate-400 text-sm font-bold">{g.phase === 'PLAYING' ? 'اكتبوا إجاباتكم في الشات 👇' : ''}</span>
          )}
        </div>

        {/* host controls */}
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <button onClick={() => { muted.current = !muted.current; setMuted(muted.current); }} className="grid place-items-center w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20" title="الصوت">{isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}</button>
          <button onClick={() => { g.phase = 'INTRO'; g.clock = 0; refresh(); }} className="inline-flex items-center gap-1 px-3 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black"><BookOpen className="w-4 h-4" /> التعليمات</button>
          <button onClick={() => { apply(sim.hostEnd(g)); refresh(); }} className="inline-flex items-center gap-1 px-3 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black"><Flag className="w-4 h-4" /> إنهاء السؤال</button>
          <button onClick={resetAll} className="inline-flex items-center gap-1 px-3 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black"><RotateCcw className="w-4 h-4" /> تصفير النقاط</button>
          <button onClick={addBots} className="px-3 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black">🤖 لاعبون تجريبيون</button>
          <form onSubmit={e => { e.preventDefault(); tryAnswer(); }} className="flex items-center gap-1">
            <input value={probe} onChange={e => setProbe(e.target.value)} placeholder="جرّب إجابة..." className="h-10 w-36 rounded-xl bg-black/40 border border-white/15 px-3 text-xs font-bold outline-none focus:border-amber-300" />
            <button type="submit" className="grid place-items-center w-10 h-10 rounded-xl bg-amber-400 text-black"><Send className="w-4 h-4" /></button>
          </form>
        </div>
      </div>

      {/* wrong-answer X */}
      {flash?.kind === 'strike' && (
        <div key={flash.id} className="pointer-events-none absolute inset-0 z-20 grid place-items-center">
          <span className="text-[14rem] leading-none font-black text-red-500 drop-shadow-[0_0_40px_rgba(239,68,68,.9)] animate-[feudx_.7s_ease-out_forwards]">✕</span>
        </div>
      )}

      {g.phase === 'INTRO' && <FeudIntro left={sim.INTRO_SECONDS - g.clock} onStart={() => { sim.beginPlay(g); refresh(); }} />}

      {g.phase === 'MATCH_END' && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 p-5 bg-[#050b1d]/95 backdrop-blur-md text-center">
          <p className="text-amber-300 font-black tracking-widest">النتيجة النهائية</p>
          <h2 className="text-4xl sm:text-6xl font-black" style={{ color: matchWinner === 'TIE' ? '#fde047' : TEAM[matchWinner].color }}>{matchWinner === 'TIE' ? '🤝 تعادل!' : `🏆 ${TEAM[matchWinner].name} يفوز!`}</h2>
          <div className="flex items-center gap-6 text-5xl sm:text-7xl font-black tabular-nums">
            <span style={{ color: TEAM.RED.color }}>{g.red}</span><span className="text-white/30 text-3xl">-</span><span style={{ color: TEAM.BLUE.color }}>{g.blue}</span>
          </div>
          {ranks.length > 0 && (
            <div className="w-full max-w-md rounded-2xl bg-white/[.06] border border-white/10 p-3">
              <p className="text-xs font-black text-slate-300 mb-2">⭐ أفضل اللاعبين</p>
              {ranks.map((m, i) => (
                <div key={m.userId} className="flex items-center gap-2 py-1.5">
                  <span className="w-6 font-black text-amber-300">{i + 1}</span>
                  <Avatar m={m} size="w-9 h-9 text-sm" />
                  <span className="flex-1 text-right font-black truncate">{m.displayName}</span>
                  <span className="font-black tabular-nums" style={{ color: TEAM[m.team].color }}>{m.score}</span>
                  {i === 0 && <span className="text-xs font-black text-amber-300">+{sim.MVP_BONUS} 🎖️</span>}
                </div>
              ))}
            </div>
          )}
          <button onClick={resetAll} className="inline-flex items-center gap-2 px-6 py-2.5 rounded-2xl bg-white/10 hover:bg-white/20 font-black"><RotateCcw className="w-4 h-4" /> لعبة جديدة</button>
        </div>
      )}
    </div>
  );
}
