'use client';

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, Hand, Pause, Play, SkipForward, Trophy, Zap } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { LeaderboardOverlay } from '../studio/LeaderboardOverlay';

const DIFF: Record<string, string> = { easy: 'سهل', medium: 'متوسط', hard: 'صعب' };

/** Clean stage shared by the flags game (character) and the capitals game. */
export function GeoQuizStage() {
  const {
    controlState, currentQuestion, autoMode, setAutoMode, leaderboard,
    startRound, pauseRound, resumeRound, revealAnswer, nextQuestion, toggleOverlay,
  } = useStudioStore();

  const q: any = currentQuestion || {};
  const isCapitals = q.engineType === 'capitals';
  const flagUrl: string = (isCapitals ? q.flagUrl : q.imageUrl) || '';
  const country: string = isCapitals ? q.countryName : q.characterName;
  const answerText: string = isCapitals ? (q.capitals || [q.acceptableAnswers?.[0]]).join(' / ') : q.characterName;
  const prompt = isCapitals ? 'ما هي عاصمة هذه الدولة؟' : 'ما هي الدولة صاحبة هذا العلم؟';
  const chipText = isCapitals ? (q.continent || 'عواصم') : (DIFF[q.difficulty] || 'أعلام');
  const limit = q.timeLimitSeconds || 30;
  const left = controlState.timeRemainingSeconds;
  const danger = controlState.isPlaying && left <= 5 && left > 0 && !controlState.isAnswerRevealed;
  const winner = controlState.currentWinner;
  const revealed = controlState.isAnswerRevealed;
  const started = controlState.isPlaying;
  const index = controlState.currentQuestionIndex + 1;

  const chip = 'h-10 px-3.5 rounded-xl border text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer';

  return (
    <div className="relative w-full flex-1 min-h-[max(560px,calc(100dvh-8rem))] rounded-3xl overflow-hidden border border-white/10 bg-[radial-gradient(ellipse_at_50%_20%,#1b2447_0%,#0b1020_55%,#070a14_100%)] text-white select-none font-cairo" dir="rtl">
      <div className="pointer-events-none absolute inset-0 opacity-40 [background-image:radial-gradient(rgba(255,255,255,.08)_1px,transparent_1px)] [background-size:28px_28px]" />

      <div className="relative z-10 flex items-center justify-between gap-3 px-5 pt-4">
        <div className="flex items-center gap-2">
          <span className="px-4 py-1.5 rounded-full bg-sky-400/15 border border-sky-300/40 text-sky-200 text-sm font-black">{chipText}</span>
          <span className="px-3 py-1.5 rounded-full bg-white/10 text-slate-200 text-sm font-bold tabular-nums">سؤال {index}</span>
        </div>
        <span className="px-4 py-1.5 rounded-full bg-amber-400/15 border border-amber-300/40 text-amber-200 text-sm font-black tabular-nums">★ {q.points || 100}</span>
      </div>

      <div className="relative z-10 flex flex-col items-center justify-center gap-3 px-4 py-3 min-h-[420px] pb-28">
        {!started ? (
          <div className="flex flex-col items-center gap-5 text-center">
            <div className="text-6xl">{isCapitals ? '🏛️' : '🏳️'}</div>
            <h1 className="text-4xl sm:text-6xl font-black bg-gradient-to-b from-white to-sky-200 bg-clip-text text-transparent">{isCapitals ? 'تحدي عواصم العالم' : 'أعلام دول العالم'}</h1>
            <p className="text-slate-300 text-base sm:text-lg font-bold">{isCapitals ? 'اكتب اسم العاصمة في الشات' : 'اكتب اسم الدولة في الشات'} — أول من يجيب صح يفوز</p>
            <button onClick={startRound} className="h-14 px-10 rounded-2xl bg-gradient-to-r from-sky-500 to-cyan-400 text-slate-950 text-xl font-black flex items-center gap-2 shadow-[0_0_40px_rgba(14,165,233,.45)] hover:scale-105 transition">
              <Play className="w-6 h-6 fill-current" /> ابدأ اللعبة
            </button>
          </div>
        ) : (
          <>
            <p className="text-slate-200 text-lg sm:text-2xl font-black">{prompt}</p>

            <motion.div
              key={q.id}
              initial={{ scale: 0.7, opacity: 0, rotate: -3 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 180, damping: 15 }}
              className="relative rounded-2xl p-2 bg-gradient-to-b from-white/30 to-white/5 shadow-[0_20px_60px_rgba(0,0,0,.6),0_0_50px_rgba(56,189,248,.25)]"
            >
              <div className="w-[min(56vw,250px)] aspect-[4/3] rounded-xl overflow-hidden bg-slate-900 grid place-items-center">
                {flagUrl && <img src={flagUrl} alt="" className="w-full h-full object-cover" draggable={false} />}
              </div>
            </motion.div>

            {isCapitals && <p className="text-2xl sm:text-3xl font-black text-white drop-shadow">{country}</p>}

            <div className={`min-w-[260px] max-w-[90%] px-8 py-2 rounded-2xl border-2 text-center text-2xl sm:text-3xl font-black transition-colors ${revealed ? (winner ? 'border-amber-300 bg-amber-300/15 text-amber-200' : 'border-sky-300 bg-sky-400/15 text-sky-100') : 'border-dashed border-white/25 bg-white/[0.04] text-white/30'}`}>
              {revealed ? (
                <motion.span initial={{ rotateX: 90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} className="inline-block">{answerText}</motion.span>
              ) : '؟ ؟ ؟'}
            </div>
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
