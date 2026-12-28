'use client';

import React from 'react';
import { Play } from 'lucide-react';

const STEPS = [
  { icon: '✍️', title: 'سجّل', text: 'اكتب «العب» في الشات لتظهر شخصيتك على الجزيرة برقمك ولونك' },
  { icon: '🎮', title: 'تحكّم بشخصيتك', text: 'اكتب: يمين · يسار · أمام · خلف · وسط · قفز · ضرب' },
  { icon: '📍', title: 'وينك؟', text: 'اكتب «وين» ويظهر لك عمود ضوء وسهم ذهبي فوق شخصيتك' },
  { icon: '🌋', title: 'أحداث الجزيرة', text: 'زلزال، كرة حديدية، قنبلة تنتقل بالضرب، وحواف تنهار — اقفز أو ابتعد' },
  { icon: '👊', title: 'اضرب المنافسين', text: 'اضرب لتدفع من حولك خارج الجزيرة، ومن يسقط يخرج من الجولة' },
  { icon: '🎁', title: 'الهدايا', text: '🌹 ورد = درع · 100 كوينز أو أكثر = إحياء فوري · 1000+ = صاعقة على لاعب' },
];

export function ArenaIntro({ secondsLeft, onStart }: { secondsLeft: number | null; onStart: () => void }) {
  return (
    <div className="absolute inset-0 overflow-y-auto bg-[#0a1630]/80 backdrop-blur-sm p-4 sm:p-6 flex flex-col items-center z-30">
      <div className="w-full max-w-4xl my-auto">
        <div className="text-center mb-4">
          <div className="text-5xl sm:text-6xl">👑</div>
          <h1 className="text-3xl sm:text-5xl font-black bg-gradient-to-b from-white to-amber-300 bg-clip-text text-transparent">معركة آخر لاعب</h1>
          <p className="text-slate-200 font-bold mt-1 text-sm sm:text-base">آخر من يبقى على الجزيرة يفوز</p>
        </div>
        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-2xl bg-white/[0.08] border border-white/15 p-3.5 flex gap-3 items-start">
              <span className="absolute -top-2 start-3 px-2 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black">{i + 1}</span>
              <span className="text-3xl leading-none mt-1">{s.icon}</span>
              <div>
                <p className="font-black text-white text-base">{s.title}</p>
                <p className="text-slate-200 text-xs sm:text-sm font-semibold leading-relaxed mt-0.5">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-5 flex flex-col items-center gap-2">
          <button onClick={onStart} className="h-14 px-10 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 text-xl font-black flex items-center gap-2 shadow-[0_0_40px_rgba(251,191,36,.45)] hover:scale-105 transition">
            <Play className="w-6 h-6 fill-current" /> فتح التسجيل
          </button>
          {secondsLeft !== null && <p className="text-slate-300 text-xs font-bold">يفتح التسجيل تلقائياً بعد {secondsLeft} ثانية</p>}
        </div>
      </div>
    </div>
  );
}
