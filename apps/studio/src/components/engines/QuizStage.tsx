'use client';

import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, Hand, Lightbulb, Pause, Play, SkipForward, Trophy, Zap } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { LeaderboardOverlay } from '../studio/LeaderboardOverlay';

const DIFF: Record<string, string> = { easy: 'سهل', medium: 'متوسط', hard: 'صعب' };
const MEDALS = ['🥇', '🥈', '🥉'];
const LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و'];
const HEX = '[clip-path:polygon(2.5%_0,97.5%_0,100%_50%,97.5%_100%,2.5%_100%,0_50%)]';

/** Gold-framed hexagon bar, the classic TV quiz look. */
function HexBar({ children, tone = 'blue', className = '' }: { children: React.ReactNode; tone?: 'blue' | 'green' | 'gold' | 'dim'; className?: string }) {
  const fill = {
    blue: 'from-[#13307a] to-[#0a1a4d]',
    green: 'from-[#0f8a4a] to-[#075a30]',
    gold: 'from-[#b88418] to-[#7a5410]',
    dim: 'from-[#141a2e] to-[#0b1022]',
  }[tone];
  const rim = tone === 'green' ? 'from-emerald-200 via-emerald-400 to-emerald-700' : tone === 'dim' ? 'from-slate-500 via-slate-600 to-slate-800' : 'from-amber-100 via-amber-400 to-amber-700';
  return (
    <div className={`${HEX} bg-gradient-to-b ${rim} p-[3px] ${className}`}>
      <div className={`${HEX} bg-gradient-to-b ${fill} h-full w-full flex items-center`}>{children}</div>
    </div>
  );
}

function Timer({ left, limit, danger, running }: { left: number; limit: number; danger: boolean; running: boolean }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const off = c * (1 - Math.max(0, Math.min(1, left / Math.max(1, limit))));
  const col = danger ? '#f43f5e' : '#fbbf24';
  return (
    <div className={`relative w-24 h-24 sm:w-28 sm:h-28 shrink-0 ${danger && running ? 'animate-pulse' : ''}`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0">
        <circle cx="50" cy="50" r={r} fill="#0a1030" stroke="rgba(255,255,255,.12)" strokeWidth="6" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={col} strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={off} transform="rotate(-90 50 50)" style={{ transition: 'stroke-dashoffset 1s linear, stroke .3s', filter: `drop-shadow(0 0 6px ${col})` }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <span className="font-mono text-3xl sm:text-4xl font-black tabular-nums" style={{ color: col, textShadow: `0 0 14px ${col}` }}>{String(left).padStart(2, '0')}</span>
      </div>
    </div>
  );
}

/** One slot per letter so viewers can see how long the answer is. */
function AnswerSlots({ answer, revealed, hintFirst }: { answer: string; revealed: boolean; hintFirst: boolean }) {
  const words = answer.trim().split(/\s+/).filter(Boolean);
  const total = words.join('').length;
  if (!answer.trim() || total > 26) {
    return <p className="text-3xl sm:text-4xl font-black text-center text-white/90">{revealed ? answer : '؟ ؟ ؟'}</p>;
  }
  let n = 0;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
      {words.map((w, wi) => (
        <div key={wi} className="flex gap-1.5" dir="rtl">
          {Array.from(w).map((ch, ci) => {
            const idx = n++;
            const show = revealed || (hintFirst && ci === 0);
            return (
              <motion.span
                key={ci}
                initial={false}
                animate={show ? { rotateX: 0, opacity: 1 } : { rotateX: 0, opacity: 1 }}
                transition={{ delay: revealed ? idx * 0.07 : 0 }}
                className={`grid place-items-center w-9 h-11 sm:w-12 sm:h-14 rounded-xl text-2xl sm:text-3xl font-black border-2 ${show ? (revealed ? 'bg-emerald-500 border-emerald-200 text-white shadow-[0_0_18px_rgba(16,185,129,.6)]' : 'bg-amber-400/90 border-amber-100 text-slate-900') : 'bg-white/[.06] border-white/25 text-transparent'}`}
              >
                {show ? ch : '·'}
              </motion.span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Clean TV culture-quiz stage: one question, one answer area, one timer. */
export function QuizStage() {
  const {
    controlState, currentQuestion, currentRound, autoMode, setAutoMode, leaderboard, correctAnswersThisQuestion,
    startRound, pauseRound, resumeRound, revealAnswer, nextQuestion, toggleOverlay,
  } = useStudioStore();

  const q: any = currentQuestion || {};
  const options: string[] = Array.isArray(q.options) ? q.options : [];
  const answers: string[] = Array.isArray(q.acceptableAnswers) ? q.acceptableAnswers : [];
  const answerText = answers[0] || '';
  const limit = q.timeLimitSeconds || 30;
  const left = controlState.timeRemainingSeconds;
  const started = controlState.isPlaying;
  const revealed = controlState.isAnswerRevealed;
  const danger = started && left <= 5 && left > 0 && !revealed;
  const index = controlState.currentQuestionIndex + 1;
  const total = currentRound?.questions?.length || 0;
  const winners = (correctAnswersThisQuestion || []).slice(0, 3);
  const hintOn = started && !revealed && left > 0 && left <= Math.ceil(limit * 0.4);
  const isCorrectOpt = (o: string) => answers.some(a => a && (a.includes(o) || o.includes(a)));
  const chip = 'h-10 px-3.5 rounded-xl border text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer';

  return (
    <div className="relative w-full flex-1 min-h-[max(600px,calc(100dvh-8rem))] rounded-3xl overflow-hidden border border-amber-300/20 text-white select-none font-cairo" dir="rtl" style={{ background: 'radial-gradient(ellipse at 50% -10%, #1d3a96 0%, #0a1240 45%, #050818 100%)' }}>
      {/* studio light beams */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 opacity-40" style={{ background: 'repeating-conic-gradient(from 0deg at 50% -25%, rgba(251,191,36,.28) 0 5deg, transparent 5deg 15deg)' }} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/60 to-transparent" />

      {/* top strip */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-5 pt-4">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-4 py-1.5 rounded-full bg-amber-400/15 border border-amber-300/50 text-amber-200 text-sm font-black">{q.category || 'ثقافة عامة'}</span>
          {started && <span className="px-3 py-1.5 rounded-full bg-white/10 text-slate-100 text-sm font-bold tabular-nums">السؤال {index}{total ? ` من ${total}` : ''}</span>}
          {started && q.difficulty && <span className="hidden sm:inline px-3 py-1.5 rounded-full bg-white/10 text-slate-200 text-sm font-bold">{DIFF[q.difficulty] || ''}</span>}
        </div>
        {started && <span className="px-4 py-1.5 rounded-full bg-gradient-to-l from-amber-400 to-yellow-300 text-slate-900 text-sm font-black tabular-nums shadow-[0_0_20px_rgba(251,191,36,.4)]">★ {q.points || 100} نقطة</span>}
      </div>

      <div className="relative z-10 flex flex-col items-center gap-5 px-4 sm:px-8 pt-4 pb-40 min-h-[430px] justify-center">
        {!started ? (
          <div className="flex flex-col items-center gap-5 text-center py-10">
            <div className="text-7xl drop-shadow-[0_0_30px_rgba(251,191,36,.6)]">🧠</div>
            <h1 className="text-5xl sm:text-7xl font-black bg-gradient-to-b from-white to-amber-200 bg-clip-text text-transparent">المسابقة الثقافية</h1>
            <p className="text-slate-200 text-base sm:text-xl font-bold max-w-xl leading-relaxed">اقرأ السؤال، واكتب إجابتك في الشات. أسرع إجابة صحيحة تفوز بالنقاط — وتلميح يظهر لك في آخر الوقت.</p>
            <button onClick={startRound} className="h-14 px-10 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-xl font-black flex items-center gap-2 shadow-[0_0_40px_rgba(251,191,36,.45)] hover:scale-105 transition">
              <Play className="w-6 h-6 fill-current" /> ابدأ المسابقة
            </button>
          </div>
        ) : (
          <>
            {q.imageUrl && (
              <motion.div key={`${q.id}-img`} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-2xl p-1.5 bg-gradient-to-b from-amber-200 to-amber-600 shadow-[0_15px_40px_rgba(0,0,0,.6)]">
                <img src={q.imageUrl} alt="" className="max-h-52 sm:max-h-64 rounded-xl object-contain bg-black" draggable={false} />
              </motion.div>
            )}

            {/* question bar + timer */}
            <div className="w-full max-w-5xl flex items-center gap-4">
              <motion.div key={q.id} initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 16 }} className="flex-1 min-w-0">
                <HexBar tone="blue" className="min-h-[7.5rem] sm:min-h-[9rem] drop-shadow-[0_10px_30px_rgba(0,0,0,.55)]">
                  <h2 className="w-full px-10 sm:px-16 py-4 text-center text-2xl sm:text-4xl font-black leading-snug text-white drop-shadow">{q.title}</h2>
                </HexBar>
              </motion.div>
              <Timer left={left} limit={limit} danger={danger} running={controlState.isTimerRunning} />
            </div>

            {/* answer area */}
            {options.length > 0 ? (
              <div className="w-full max-w-5xl grid sm:grid-cols-2 gap-3 sm:gap-4">
                {options.map((o, i) => {
                  const ok = revealed && isCorrectOpt(o);
                  const tone = revealed ? (ok ? 'green' : 'dim') : 'blue';
                  return (
                    <motion.div key={i} initial={{ opacity: 0, x: i % 2 ? -30 : 30 }} animate={{ opacity: revealed && !ok ? 0.5 : 1, x: 0, scale: ok ? 1.03 : 1 }} transition={{ delay: 0.08 * i }}>
                      <HexBar tone={tone} className="h-14 sm:h-[4.4rem]">
                        <span className="mx-3 sm:mx-5 grid place-items-center w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-gradient-to-b from-amber-200 to-amber-500 text-slate-900 text-lg sm:text-xl font-black shrink-0">{LETTERS[i] || i + 1}</span>
                        <span className="flex-1 text-lg sm:text-2xl font-black text-white truncate pe-6">{o}</span>
                        {ok && <span className="pe-6 text-2xl">✅</span>}
                      </HexBar>
                    </motion.div>
                  );
                })}
              </div>
            ) : (
              <div className="w-full max-w-5xl flex flex-col items-center gap-3">
                <AnswerSlots key={q.id} answer={answerText} revealed={revealed} hintFirst={hintOn} />
                <AnimatePresence>
                  {(hintOn || (q.hint && revealed === false && left <= limit / 2)) && q.hint && !revealed && (
                    <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-400/15 border border-amber-300/40 text-amber-100 font-bold text-sm sm:text-base">
                      <Lightbulb className="w-4 h-4" /> {q.hint}
                    </motion.p>
                  )}
                </AnimatePresence>
                {!revealed && <p className="text-slate-300 text-sm sm:text-base font-bold">اكتب إجابتك في الشات 💬</p>}
              </div>
            )}

            {/* winners podium */}
            <div className="min-h-14 flex items-center justify-center">
              <AnimatePresence>
                {winners.length > 0 && (
                  <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-wrap items-center justify-center gap-2.5">
                    {winners.map((w, i) => (
                      <motion.div key={`${w.playerName}-${i}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={`flex items-center gap-2.5 px-4 py-2 rounded-2xl border-2 backdrop-blur ${i === 0 ? 'bg-amber-400/20 border-amber-300 shadow-[0_0_30px_rgba(251,191,36,.45)]' : 'bg-white/10 border-white/25'}`}>
                        <span className="text-2xl">{MEDALS[i] || '🏅'}</span>
                        <span className="font-black text-lg max-w-[12ch] truncate">{w.playerName}</span>
                        <span className="font-black text-emerald-300 tabular-nums">+{w.points}</span>
                      </motion.div>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </>
        )}
      </div>

      {/* host controls */}
      <div className="absolute bottom-0 inset-x-0 z-10">
        <div className="flex flex-wrap items-center justify-center gap-2 px-4 pb-4">
          {started && (
            <button onClick={controlState.isTimerRunning ? pauseRound : resumeRound} className={`${chip} bg-white/5 border-white/15 text-slate-100 hover:bg-white/10`}>
              {controlState.isTimerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {controlState.isTimerRunning ? 'إيقاف' : 'استئناف'}
            </button>
          )}
          {started && <button onClick={revealAnswer} disabled={revealed} className={`${chip} bg-amber-400/15 border-amber-300/40 text-amber-200 hover:bg-amber-400/25 disabled:opacity-40`}><Eye className="w-4 h-4" /> كشف الإجابة</button>}
          {started && <button onClick={nextQuestion} className={`${chip} bg-violet-500/20 border-violet-300/40 text-violet-100 hover:bg-violet-500/30`}><SkipForward className="w-4 h-4" /> السؤال التالي</button>}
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
