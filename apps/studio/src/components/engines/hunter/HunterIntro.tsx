'use client';

import React from 'react';
import { Play } from 'lucide-react';

const STEPS = [
  { icon: '✍️', title: 'سجّل', text: 'اكتب «العب» في الشات لتدخل الغابة' },
  { icon: '🎡', title: 'العجلة تختار الصياد', text: 'تدور العجلة وتختار صياداً عشوائياً، والجمهور يشحنها باللايكات' },
  { icon: '🎯', title: 'الصياد يختار ضحية', text: 'عنده 50 ثانية ليكتب رقم الضحية أو اسمها، أو «أنا» ليجرّب الرصاصة على نفسه' },
  { icon: '🔫', title: 'بندقية بخزنة حقيقية', text: '6 خانات، 4 منها رصاص حي و2 فارغة. تظهر لك الخانات المتبقية لكن لا تعرف ترتيبها' },
  { icon: '🛡️', title: 'النجاة والإحياء', text: 'من ينجو من طلقة فارغة يأخذ درعاً يصدّ رصاصة. ومن ينجو 3 مرات يُحيي لاعباً خرج' },
  { icon: '🎁', title: 'الجمهور يؤثر', text: 'هدية أكبر من 1000 كوينز = درع للاعب · لايكات = شحن العجلة · والأخير الباقي يفوز 🏆' },
];

export function HunterIntro({ secondsLeft, onStart }: { secondsLeft: number | null; onStart: () => void }) {
  return (
    <div className="absolute inset-0 overflow-y-auto bg-[#040a08]/82 backdrop-blur-sm p-4 sm:p-6 flex flex-col items-center">
      <div className="w-full max-w-4xl my-auto">
        <div className="text-center mb-4">
          <div className="text-5xl sm:text-6xl">🎯</div>
          <h1 className="text-3xl sm:text-5xl font-black bg-gradient-to-b from-white to-emerald-300 bg-clip-text text-transparent">روليت الصياد</h1>
          <p className="text-slate-300 font-bold mt-1 text-sm sm:text-base">كيف تلعب؟</p>
        </div>
        <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-2xl bg-white/[0.06] border border-white/12 p-3.5 flex gap-3 items-start">
              <span className="absolute -top-2 start-3 px-2 rounded-full bg-emerald-500 text-slate-950 text-[11px] font-black">{i + 1}</span>
              <span className="text-3xl leading-none mt-1">{s.icon}</span>
              <div>
                <p className="font-black text-white text-base">{s.title}</p>
                <p className="text-slate-300 text-xs sm:text-sm font-semibold leading-relaxed mt-0.5">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-5 flex flex-col items-center gap-2">
          <button onClick={onStart} className="h-14 px-10 rounded-2xl bg-gradient-to-r from-emerald-500 to-lime-400 text-slate-950 text-xl font-black flex items-center gap-2 shadow-[0_0_40px_rgba(16,185,129,.45)] hover:scale-105 transition">
            <Play className="w-6 h-6 fill-current" /> فتح التسجيل
          </button>
          {secondsLeft !== null && <p className="text-slate-400 text-xs font-bold">يفتح التسجيل تلقائياً بعد {secondsLeft} ثانية</p>}
        </div>
      </div>
    </div>
  );
}
