'use client';

import React from 'react';
import { Play } from 'lucide-react';

const STEPS: { icon: string; title: string; text: string }[] = [
  { icon: '🙋', title: 'اختر فريقك', text: 'اكتب «أحمر» أو «أزرق» في الشات للانضمام. وإن لم تكتب نضعك في الفريق الأقل عدداً.' },
  { icon: '❓', title: 'سؤال استطلاعي', text: 'نسأل 100 شخص عن سؤال، وأمامكم أشهر 8 إجابات مخفية على اللوح.' },
  { icon: '💬', title: 'اكتب إجابتك', text: 'أول من يكتب إجابة صحيحة تنقلب بطاقتها وتذهب نقاطها لفريقه. الإجابة الأشهر تعطي نقاطاً أكثر.' },
  { icon: '🔤', title: 'الكلمات القريبة تُحسب', text: 'قهوة = كوفي = coffee. لا يهم الإملاء ولا اللهجة، فقط أجب بكلمة أو كلمتين.' },
  { icon: '✋', title: 'فرصة عادلة', text: 'كل متابع يكشف إجابتين كحد أقصى في السؤال الواحد، ليشارك الجميع.' },
  { icon: '🎁', title: 'هدية أكبر من 1000 كوينز', text: 'تكشف أعلى إجابة لم تُكشف وتعطي نقاطها لفريقك.' },
  { icon: '🔥', title: 'الجولة الأخيرة ×2', text: 'نقاط مضاعفة في آخر سؤال. الفريق الأعلى يفوز وأفضل لاعب ينال مكافأة.' },
];

export function FeudIntro({ left, onStart }: { left: number; onStart: () => void }) {
  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center p-4 sm:p-8 bg-[#050b1d]/95 backdrop-blur-md overflow-y-auto" dir="rtl">
      <div className="text-center mb-4">
        <p className="text-amber-300 font-black tracking-widest text-xs sm:text-sm">أشهر الإجابات عند الناس</p>
        <h2 className="text-4xl sm:text-6xl font-black text-white mt-1 drop-shadow-[0_0_24px_rgba(251,191,36,.6)]">وش يقولون؟</h2>
        <div className="mt-3 flex items-center justify-center gap-3">
          <span className="px-5 py-1.5 rounded-xl bg-red-500 text-white font-black text-lg">🔴 الفريق الأحمر</span>
          <span className="text-white/60 font-black text-xl">VS</span>
          <span className="px-5 py-1.5 rounded-xl bg-blue-500 text-white font-black text-lg">🔵 الفريق الأزرق</span>
        </div>
      </div>
      <ol className="grid sm:grid-cols-2 gap-2.5 w-full max-w-4xl">
        {STEPS.map((s, i) => (
          <li key={i} className="flex gap-3 items-start rounded-2xl bg-white/[.06] border border-white/10 p-3">
            <span className="grid place-items-center w-11 h-11 shrink-0 rounded-xl bg-amber-400/15 text-2xl">{s.icon}</span>
            <div>
              <p className="font-black text-white text-sm sm:text-base"><span className="text-amber-300">{i + 1}.</span> {s.title}</p>
              <p className="text-slate-300 text-xs sm:text-sm leading-relaxed mt-0.5">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <button onClick={onStart} className="mt-5 inline-flex items-center gap-2 px-8 py-3 rounded-2xl bg-gradient-to-l from-amber-400 to-orange-500 text-black font-black text-lg shadow-[0_0_30px_rgba(251,191,36,.45)] hover:scale-105 transition">
        <Play className="w-5 h-5 fill-black" /> ابدأ اللعب الآن
        <span className="text-xs font-bold opacity-70 tabular-nums">({Math.max(0, Math.ceil(left))})</span>
      </button>
    </div>
  );
}
