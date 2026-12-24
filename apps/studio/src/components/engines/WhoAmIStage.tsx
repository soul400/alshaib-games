'use client';

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, Hand, Pause, Play, SkipForward, Trophy, Zap } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { LeaderboardOverlay } from '../studio/LeaderboardOverlay';

/** "Who am I?" — a mystery silhouette plus one new hint every N seconds. */
export function WhoAmIStage() {
  const {
    controlState, currentQuestion, currentRound, autoMode, setAutoMode, leaderboard,
    startRound, pauseRound, resumeRound, revealAnswer, nextQuestion, toggleOverlay,
  } = useStudioStore();

  const q: any = currentQuestion || {};
  const hints: string[] = Array.isArray(q.hints) ? q.hints : [];
  const every = q.hintIntervalSeconds || 30;
  const limit = q.timeLimitSeconds || hints.length * every;
  const left = controlState.timeRemainingSeconds;
  const started = controlState.isPlaying;
  const revealed = controlState.isAnswerRevealed;
  const winner = controlState.currentWinner;
  const elapsed = Math.max(0, limit - left);
  const shown = !started ? 0 : revealed ? hints.length : Math.min(hints.length, Math.floor(elapsed / every) + 1);
  const nextIn = shown >= hints.length ? 0 : every - (elapsed % every);
  const total = currentRound?.questions?.length || 0;
  const index = controlState.currentQuestionIndex + 1;
  const chip = 'h-10 px-3.5 rounded-xl border text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer';

  return (
    <div className="relative w-full flex-1 min-h-[max(600px,calc(100dvh-8rem))] rounded-3xl overflow-hidden border border-fuchsia-300/20 text-white select-none font-cairo" dir="rtl" style={{ background: 'radial-gradient(ellipse at 50% -10%, #4c1d95 0%, #1a0b3d 50%, #07030f 100%)' }}>
      <div className="pointer-events-none absolute inset-0 opacity-30" style={{ background: 'repeating-conic-gradient(from 0deg at 50% 38%, rgba(217,70,239,.25) 0 4deg, transparent 4deg 12deg)' }} />

      <div className="relative z-10 flex items-center justify-between gap-3 px-5 pt-4">
        <div className="flex items-center gap-2">
          <span className="px-4 py-1.5 rounded-full bg-fuchsia-400/15 border border-fuchsia-300/50 text-fuchsia-100 text-sm font-black">🕵️ من أنا؟</span>
          {started && <span className="px-3 py-1.5 rounded-full bg-white/10 text-sm font-bold tabular-nums">الشخصية {index}{total ? ` من ${total}` : ''}</span>}
        </div>
        {started && <span className="px-4 py-1.5 rounded-full bg-gradient-to-l from-amber-400 to-yellow-300 text-slate-900 text-sm font-black tabular-nums">★ {q.points || 300} نقطة</span>}
      </div>

      {!started ? (
        <div className="relative z-10 flex flex-col items-center gap-5 text-center px-6 py-16">
          <div className="text-8xl drop-shadow-[0_0_30px_rgba(217,70,239,.6)]">🕵️</div>
          <h1 className="text-5xl sm:text-7xl font-black bg-gradient-to-b from-white to-fuchsia-200 bg-clip-text text-transparent">من أنا؟</h1>
          <p className="text-slate-200 text-base sm:text-xl font-bold max-w-xl leading-relaxed">شخصية خليجية مشهورة تتكشف بتلميح جديد كل {every} ثانية. اكتب اسمها في الشات — أول إجابة صحيحة تفوز، وكل تلميح أسهل من اللي قبله.</p>
          <button onClick={startRound} className="h-14 px-10 rounded-2xl bg-gradient-to-r from-fuchsia-500 to-violet-500 text-white text-xl font-black flex items-center gap-2 shadow-[0_0_40px_rgba(217,70,239,.45)] hover:scale-105 transition cursor-pointer">
            <Play className="w-6 h-6 fill-current" /> ابدأ اللعبة
          </button>
        </div>
      ) : (
        <div className="relative z-10 grid lg:grid-cols-[18rem_1fr] gap-5 px-4 sm:px-8 pt-5 pb-28 items-start">
          {/* mystery card */}
          <div className="flex flex-col items-center gap-3">
            <motion.div key={q.id} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative w-56 h-64 sm:w-64 sm:h-72 rounded-3xl p-1.5 bg-gradient-to-b from-fuchsia-200 via-fuchsia-500 to-violet-800 shadow-[0_0_50px_rgba(217,70,239,.45)]">
              <div className="relative w-full h-full rounded-[1.25rem] overflow-hidden bg-gradient-to-b from-[#2a1260] to-[#0d0620] grid place-items-center">
                {q.imageUrl ? (
                  <img src={q.imageUrl} alt="" draggable={false} className="w-full h-full object-cover transition-all duration-1000" style={{ filter: revealed ? 'none' : `blur(${Math.max(6, 28 - shown * 4)}px) brightness(.55)` }} />
                ) : (
                  <svg viewBox="0 0 100 120" className="w-40 h-48 opacity-80" style={{ filter: revealed ? 'none' : 'drop-shadow(0 0 14px rgba(217,70,239,.7))' }}>
                    <circle cx="50" cy="38" r="22" fill={revealed ? '#c4b5fd' : '#07030f'} />
                    <path d="M8 118c0-30 18-46 42-46s42 16 42 46z" fill={revealed ? '#a78bfa' : '#07030f'} />
                  </svg>
                )}
                {!revealed && <span className="absolute text-7xl font-black text-fuchsia-200/90 drop-shadow-[0_0_20px_rgba(217,70,239,.9)] animate-pulse">؟</span>}
                {revealed && q.emoji && <span className="absolute bottom-3 end-3 text-4xl">{q.emoji}</span>}
              </div>
            </motion.div>

            <div className={`min-w-[15rem] max-w-full px-6 py-2.5 rounded-2xl border-2 text-center text-2xl font-black ${revealed ? (winner ? 'border-amber-300 bg-amber-300/15 text-amber-200' : 'border-sky-300 bg-sky-400/15 text-sky-100') : 'border-dashed border-white/25 bg-white/[0.04] text-white/30'}`}>
              {revealed ? q.personName : '؟ ؟ ؟'}
            </div>

            {!revealed && (
              <div className="flex items-center gap-2 text-sm font-bold text-slate-200">
                <span className="px-3 py-1 rounded-full bg-white/10 tabular-nums">⏱ {String(Math.max(0, left)).padStart(2, '0')}</span>
                {nextIn > 0 && <span className="px-3 py-1 rounded-full bg-fuchsia-500/20 border border-fuchsia-300/30 tabular-nums">تلميح جديد بعد {nextIn}ث</span>}
              </div>
            )}
          </div>

          {/* hints */}
          <div className="flex flex-col gap-2.5 min-w-0">
            <AnimatePresence initial={false}>
              {hints.slice(0, shown).map((h, i) => {
                const latest = i === shown - 1 && !revealed;
                return (
                  <motion.div key={`${q.id}-${i}`} initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 18 }}
                    className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 ${latest ? 'bg-gradient-to-l from-fuchsia-600/50 to-violet-700/50 border-fuchsia-300 shadow-[0_0_28px_rgba(217,70,239,.4)]' : 'bg-white/[0.06] border-white/12'}`}>
                    <span className={`grid place-items-center w-9 h-9 rounded-full font-black shrink-0 ${latest ? 'bg-amber-300 text-slate-900' : 'bg-white/15 text-white/80'}`}>{i + 1}</span>
                    <span className={`font-black leading-snug ${latest ? 'text-2xl sm:text-3xl text-white' : 'text-lg sm:text-xl text-slate-200'}`}>{h}</span>
                  </motion.div>
                );
              })}
            </AnimatePresence>
            {Array.from({ length: Math.max(0, hints.length - shown) }).map((_, i) => (
              <div key={i} className="rounded-2xl border-2 border-dashed border-white/10 px-4 py-3 flex items-center gap-3 text-white/20 font-black">
                <span className="grid place-items-center w-9 h-9 rounded-full bg-white/5">{shown + i + 1}</span>
                <span>🔒</span>
              </div>
            ))}

            <AnimatePresence>
              {winner && (
                <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-2 flex items-center gap-3 self-start px-5 py-3 rounded-2xl border-2 border-amber-300 bg-amber-400/20 shadow-[0_0_30px_rgba(251,191,36,.4)]">
                  <span className="text-3xl">🏆</span>
                  <div>
                    <p className="text-xs font-bold text-amber-100">أول من عرفها</p>
                    <p className="text-xl font-black max-w-[16ch] truncate">{winner.player.displayName}</p>
                  </div>
                  <span className="text-2xl font-black text-emerald-300 tabular-nums">+{winner.pointsEarned}</span>
                </motion.div>
              )}
            </AnimatePresence>
            {!revealed && <p className="text-slate-300 text-sm font-bold mt-1">اكتب اسم الشخصية في الشات 💬</p>}
          </div>
        </div>
      )}

      <div className="absolute bottom-0 inset-x-0 z-10 flex flex-wrap items-center justify-center gap-2 px-4 pb-4">
        {started && (
          <button onClick={controlState.isTimerRunning ? pauseRound : resumeRound} className={`${chip} bg-white/5 border-white/15 hover:bg-white/10`}>
            {controlState.isTimerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />} {controlState.isTimerRunning ? 'إيقاف' : 'استئناف'}
          </button>
        )}
        {started && <button onClick={revealAnswer} disabled={revealed} className={`${chip} bg-amber-400/15 border-amber-300/40 text-amber-200 hover:bg-amber-400/25 disabled:opacity-40`}><Eye className="w-4 h-4" /> كشف الإجابة</button>}
        {started && <button onClick={nextQuestion} className={`${chip} bg-violet-500/20 border-violet-300/40 text-violet-100 hover:bg-violet-500/30`}><SkipForward className="w-4 h-4" /> الشخصية التالية</button>}
        <button onClick={() => toggleOverlay('leaderboard')} className={`${chip} bg-white/5 border-white/15 hover:bg-white/10`}><Trophy className="w-4 h-4 text-amber-300" /> الصدارة</button>
        <button onClick={() => setAutoMode(!autoMode)} className={`${chip} ${autoMode ? 'bg-emerald-500/20 border-emerald-300/40 text-emerald-200' : 'bg-rose-500/20 border-rose-300/40 text-rose-200'}`}>
          {autoMode ? <Zap className="w-4 h-4" /> : <Hand className="w-4 h-4" />} {autoMode ? 'تلقائي' : 'يدوي'}
        </button>
      </div>

      {controlState.activeOverlay === 'leaderboard' && <LeaderboardOverlay leaderboard={leaderboard || []} onClose={() => toggleOverlay('none')} />}
    </div>
  );
}
