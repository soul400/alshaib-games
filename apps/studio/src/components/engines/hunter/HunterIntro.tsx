'use client';

import React from 'react';
import { Play } from 'lucide-react';

const STEPS = [
  { icon: '✍️', title: 'سجّل', text: 'اكتب «العب» في الشات لتنضم للمنافسة' },
  { icon: '🎡', title: 'العجلة تختار الصياد', text: 'تدور العجلة وتختار صياداً عشوائياً من المشاركين' },
  { icon: '🎯', title: 'الصياد يختار ضحية', text: 'عنده 35 ثانية ليكتب رقم الضحية في الشات، وإن انتهى الوقت يُختار له ضحية تلقائياً' },
  { icon: '🔫', title: 'بندقية بـ 6 خانات', text: 'الخانات فيها رصاص حي وأخرى فارغة، والصياد لا يعرف الترتيب. الحي يُقصي الضحية والفارغ ينجّيها' },
  { icon: '🛡️', title: 'درع الهدية', text: 'هدية بـ 500 كوينز أو أكثر تمنحك درعاً يصدّ رصاصة واحدة' },
  { icon: '❤️', title: 'العودة للمنافسة', text: 'المقصي الذي يرسل هدية بأكثر من 100 كوينز يرجع فوراً. وأحياناً تُفتح بوابة إحياء لمدة دقيقة. والأخير الباقي يفوز 🏆' },
];

export function HunterIntro({ onStart }: { onStart: () => void }) {
  return (
    <div className="absolute inset-0 z-30 overflow-y-auto bg-[#0E0F20]/95 backdrop-blur-sm p-4 sm:p-6 flex flex-col items-center rounded-3xl">
      <div className="w-full max-w-4xl my-auto">
        <div className="text-center mb-5">
          <div className="text-5xl sm:text-6xl">🎯</div>
          <h1 className="text-3xl sm:text-5xl font-black text-white">روليت الصياد</h1>
          <p className="text-amber-300 font-black mt-1 text-sm sm:text-base">كيف تلعب؟</p>
        </div>
        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-2xl bg-white/[0.06] border border-white/10 p-4 flex gap-3 items-start">
              <span className="absolute -top-2 start-3 px-2 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black">{i + 1}</span>
              <span className="text-3xl leading-none mt-1">{s.icon}</span>
              <div>
                <p className="font-black text-white text-base">{s.title}</p>
                <p className="text-slate-300 text-xs sm:text-sm font-semibold leading-relaxed mt-0.5">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex justify-center">
          <button onClick={onStart} className="h-14 px-10 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-xl font-black flex items-center gap-2 shadow-[0_0_40px_rgba(245,158,11,.45)] hover:scale-105 transition cursor-pointer">
            <Play className="w-6 h-6 fill-current" /> فتح التسجيل
          </button>
        </div>
      </div>
    </div>
  );
}
