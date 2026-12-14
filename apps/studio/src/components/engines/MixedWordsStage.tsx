'use client';

import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, Hand, Pause, Play, SkipForward, Trophy, Zap } from 'lucide-react';
import type { MixedWordsQuestion } from '@aep/types';
import { useStudioStore } from '../../store/useStudioStore';
import { LeaderboardOverlay } from '../studio/LeaderboardOverlay';

/** Deterministic shuffle so a word always shows the same scramble, never the word itself. */
function scrambleOf(word: string, seedText: string): string[] {
  const letters = Array.from(word);
  let seed = Array.from(seedText).reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const next = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let attempt = 0; attempt < 20; attempt++) {
    for (let i = letters.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [letters[i], letters[j]] = [letters[j], letters[i]];
    }
    if (letters.join('') !== word) break;
  }
  return letters;
}

const TILE_HUES = ['from-emerald-400 to-teal-600', 'from-sky-400 to-blue-600', 'from-amber-300 to-orange-500', 'from-fuchsia-400 to-purple-600', 'from-rose-400 to-red-600', 'from-lime-300 to-green-600'];

export function MixedWordsStage() {
  const {
    show, controlState, currentQuestion, autoMode, setAutoMode, leaderboard,
    startRound, pauseRound, resumeRound, revealAnswer, nextQuestion, toggleOverlay,
  } = useStudioStore();

  const q = currentQuestion as unknown as MixedWordsQuestion;
  const word = (q?.originalWord || q?.acceptableAnswers?.[0] || '').trim();
  const letters = useMemo(
    () => (q?.scrambledLetters?.length ? q.scrambledLetters : scrambleOf(word, q?.id || word)),
    [q?.id, q?.scrambledLetters, word],
  );
  const round = show.rounds[controlState.currentRoundIndex];
  const index = controlState.currentQuestionIndex + 1;
  const limit = q?.timeLimitSeconds || 30;
  const left = controlState.timeRemainingSeconds;
  const danger = controlState.isPlaying && left <= 5 && left > 0 && !controlState.isAnswerRevealed;
  const winner = controlState.currentWinner;
  const revealed = controlState.isAnswerRevealed;
  const started = controlState.isPlaying;

  const chip = 'h-10 px-3.5 rounded-xl border text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer';

  return (
    <div className="relative w-full flex-1 min-h-[max(560px,calc(100dvh-8rem))] rounded-3xl overflow-hidden border border-white/10 bg-[radial-gradient(ellipse_at_50%_20%,#17284a_0%,#0b1020_55%,#070a14_100%)] text-white select-none font-cairo" dir="rtl">
      <div className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(rgba(255,255,255,.08)_1px,transparent_1px)] [background-size:28px_28px]" />

      {/* top line: category, progress, points */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-5 pt-4">
        <div className="flex items-center gap-2">
          <span className="px-4 py-1.5 rounded-full bg-emerald-400/15 border border-emerald-300/40 text-emerald-200 text-sm font-black">{q?.category || 'كلمات'}</span>
          <span className="px-3 py-1.5 rounded-full bg-white/10 text-slate-200 text-sm font-bold tabular-nums">كلمة {index}</span>
        </div>
        <span className="px-4 py-1.5 rounded-full bg-amber-400/15 border border-amber-300/40 text-amber-200 text-sm font-black tabular-nums">★ {q?.points || 120}</span>
      </div>

      {/* stage */}
      <div className="relative z-10 flex flex-col items-center justify-center gap-4 px-4 py-4 min-h-[420px] pb-32">
        {!started ? (
          <div className="flex flex-col items-center gap-5 text-center">
            <div className="text-6xl">🔤</div>
            <h1 className="text-4xl sm:text-6xl font-black bg-gradient-to-b from-white to-emerald-200 bg-clip-text text-transparent">الحروف المبعثرة</h1>
            <p className="text-slate-300 text-base sm:text-lg font-bold">رتّب الحروف واكتب الكلمة في الشات — أول من يكتبها صح يفوز</p>
            <button onClick={startRound} className="h-14 px-10 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 text-slate-950 text-xl font-black flex items-center gap-2 shadow-[0_0_40px_rgba(16,185,129,.45)] hover:scale-105 transition">
              <Play className="w-6 h-6 fill-current" /> ابدأ اللعبة
            </button>
          </div>
        ) : (
          <>
            <p className="text-slate-300 text-sm sm:text-lg font-bold">رتّب الحروف واكتب الكلمة في الشات</p>

            <div key={q?.id} className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 max-w-4xl" dir="rtl">
              {letters.map((ch, i) => (
                <motion.div
                  key={`${q?.id}-${i}`}
                  initial={{ y: -80, opacity: 0, rotate: (i % 2 ? 1 : -1) * 25, scale: 0.6 }}
                  animate={{ y: [0, -6, 0], opacity: 1, rotate: 0, scale: 1 }}
                  transition={{ y: { repeat: Infinity, duration: 2.6 + (i % 3) * 0.4, delay: 0.9 + i * 0.12 }, default: { type: 'spring', stiffness: 220, damping: 16, delay: i * 0.09 } }}
                  className={`relative grid place-items-center w-16 h-20 sm:w-20 sm:h-24 rounded-2xl bg-gradient-to-b ${TILE_HUES[i % TILE_HUES.length]} text-white text-4xl sm:text-5xl font-black shadow-[0_14px_30px_rgba(0,0,0,.55),inset_0_2px_0_rgba(255,255,255,.45),inset_0_-6px_0_rgba(0,0,0,.18)]`}
                >
                  <span className="drop-shadow-[0_3px_6px_rgba(0,0,0,.45)]">{ch}</span>
                </motion.div>
              ))}
            </div>

            <div className="text-slate-400 text-2xl leading-none">↓</div>

            <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3" dir="rtl">
              {Array.from(word).map((ch, i) => (
                <div key={`${q?.id}-s${i}`} className={`grid place-items-center w-11 h-14 sm:w-14 sm:h-[4.5rem] rounded-xl border-2 text-3xl sm:text-5xl font-black transition-colors ${revealed ? (winner ? 'border-amber-300 bg-amber-300/15 text-amber-200' : 'border-emerald-300 bg-emerald-400/15 text-emerald-200') : 'border-dashed border-white/25 bg-white/[0.04] text-transparent'}`}>
                  {revealed ? (
                    <motion.span initial={{ rotateX: 90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} transition={{ delay: i * 0.12 }}>{ch}</motion.span>
                  ) : '·'}
                </div>
              ))}
            </div>
            <p className="text-slate-400 text-xs sm:text-sm font-bold">{Array.from(word).length} حروف</p>
          </>
        )}

        <AnimatePresence>
          {started && winner && (
            <motion.div
              initial={{ y: 40, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
              className="flex items-center gap-4 px-5 py-3 rounded-3xl bg-gradient-to-r from-amber-400/25 to-yellow-300/10 border-2 border-amber-300 shadow-[0_0_50px_rgba(251,191,36,.4)] backdrop-blur"
            >
              <div className="relative w-14 h-14 rounded-full overflow-hidden border-2 border-amber-300 bg-slate-800 grid place-items-center text-2xl font-black">
                {winner.player.displayName.charAt(0)}
                {winner.player.avatarUrl && <img src={winner.player.avatarUrl} alt="" className="absolute inset-0 w-full h-full object-cover" onError={e => (e.currentTarget.style.display = 'none')} />}
              </div>
              <div className="leading-tight">
                <p className="text-amber-200 text-xs font-black">🏆 أول من أجاب صح</p>
                <p className="text-2xl font-black max-w-[16ch] truncate">{winner.player.displayName}</p>
              </div>
              <span className="text-2xl font-black text-emerald-300 tabular-nums">+{winner.pointsEarned}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* timer bar and host controls */}
      <div className="absolute bottom-0 inset-x-0 z-10">
        {started && (
          <div className="mx-5 mb-3 flex items-center gap-3">
            <span className={`font-mono text-2xl font-black tabular-nums w-12 text-center ${danger ? 'text-red-400 animate-pulse' : 'text-white'}`}>{String(left).padStart(2, '0')}</span>
            <div className="flex-1 h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div className={`h-full rounded-full transition-[width] duration-1000 ease-linear ${danger ? 'bg-red-500' : 'bg-gradient-to-l from-emerald-400 to-cyan-400'}`} style={{ width: `${Math.max(0, Math.min(100, (left / limit) * 100))}%` }} />
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2 px-4 pb-4">
          {started && (
            <button onClick={controlState.isTimerRunning ? pauseRound : resumeRound} className={`${chip} bg-white/5 border-white/15 text-slate-100 hover:bg-white/10`}>
              {controlState.isTimerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {controlState.isTimerRunning ? 'إيقاف' : 'استئناف'}
            </button>
          )}
          {started && <button onClick={revealAnswer} disabled={revealed} className={`${chip} bg-cyan-400/15 border-cyan-300/40 text-cyan-200 hover:bg-cyan-400/25 disabled:opacity-40`}><Eye className="w-4 h-4" /> اكشف</button>}
          {started && <button onClick={nextQuestion} className={`${chip} bg-violet-500/20 border-violet-300/40 text-violet-100 hover:bg-violet-500/30`}><SkipForward className="w-4 h-4" /> التالي</button>}
          <button onClick={() => toggleOverlay('leaderboard')} className={`${chip} bg-white/5 border-white/15 text-slate-100 hover:bg-white/10`}><Trophy className="w-4 h-4 text-amber-300" /> الصدارة</button>
          <button onClick={() => setAutoMode(!autoMode)} className={`${chip} ${autoMode ? 'bg-emerald-500/20 border-emerald-300/40 text-emerald-200' : 'bg-rose-500/20 border-rose-300/40 text-rose-200'}`} aria-pressed={autoMode}>
            {autoMode ? <Zap className="w-4 h-4" /> : <Hand className="w-4 h-4" />} {autoMode ? 'تلقائي' : 'يدوي'}
          </button>
        </div>
      </div>

      {controlState.activeOverlay === 'leaderboard' && <LeaderboardOverlay leaderboard={leaderboard || []} onClose={() => toggleOverlay('none')} />}
    </div>
  );
}
