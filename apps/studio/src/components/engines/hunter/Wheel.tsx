'use client';

import React from 'react';
import type { Game } from './sim';
import { byId, wheelAngle } from './sim';

const PALETTE = ['#ef4444', '#f59e0b', '#22c55e', '#06b6d4', '#3b82f6', '#a855f7', '#ec4899', '#84cc16'];

function slicePath(i: number, n: number) {
  const a0 = ((i * 360) / n - 90) * (Math.PI / 180);
  const a1 = (((i + 1) * 360) / n - 90) * (Math.PI / 180);
  const R = 190;
  const x0 = 200 + R * Math.cos(a0);
  const y0 = 200 + R * Math.sin(a0);
  const x1 = 200 + R * Math.cos(a1);
  const y1 = 200 + R * Math.sin(a1);
  return `M200 200 L${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1} Z`;
}

export function Wheel({ game }: { game: Game }) {
  const w = game.wheel;
  if (!w) return null;
  const n = w.ids.length;
  const angle = wheelAngle(game);
  const shake = game.phase === 'CHARGE' ? game.charge * 3 : 0;
  const hunter = byId(game, game.hunterId);
  const done = game.phase === 'SPIN' && game.clock >= w.dur - 0.05;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none bg-black/35">
      <div className="relative" style={{ width: 'min(72vh, 86vw, 560px)', aspectRatio: '1' }}>
        {/* pointer */}
        <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-10 w-0 h-0 border-x-[16px] border-x-transparent border-t-[34px] border-t-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.9)]" />
        <svg viewBox="0 0 400 400" className="w-full h-full drop-shadow-[0_0_40px_rgba(16,185,129,0.4)]" style={{ transform: `rotate(${angle}deg) translate(${(Math.random() - 0.5) * shake}px, ${(Math.random() - 0.5) * shake}px)` }}>
          <circle cx="200" cy="200" r="196" fill="#0c1410" stroke="#f5c542" strokeWidth="6" />
          {w.ids.map((id, i) => {
            const p = byId(game, id);
            const mid = ((i + 0.5) * 360) / n;
            const nm = p?.name || '';
            const avail = 138;
            const base = n > 22 ? 13 : n > 12 ? 14 : 17;
            const arc = ((2 * Math.PI * 120) / n) * 0.78;
            const full = n > 30 ? String(p?.number ?? '') : `${p?.number}. ${nm.length > 11 ? nm.slice(0, 10) + '…' : nm}`;
            const fs = Math.max(9, Math.min(base, arc, avail / (full.length * 0.62)));
            const label = full;
            return (
              <g key={id}>
                <path d={slicePath(i, n)} fill={PALETTE[i % PALETTE.length]} stroke="#0c1410" strokeWidth="2" opacity={0.95} />
                <text
                  x="200" y="200" fill="#fff" fontWeight="900"  fontSize={fs}
                  textAnchor="end" direction="ltr" dominantBaseline="middle"
                  transform={`rotate(${mid - 90} 200 200) translate(178 0)`}
                  style={{ paintOrder: 'stroke', stroke: 'rgba(0,0,0,.55)', strokeWidth: 3, fontFamily: 'Cairo, system-ui, sans-serif', direction: 'ltr', unicodeBidi: 'plaintext' }}
                >
                  {label}
                </text>
              </g>
            );
          })}
          <circle cx="200" cy="200" r="34" fill="#0c1410" stroke="#f5c542" strokeWidth="5" />
          <text x="200" y="200" textAnchor="middle" dominantBaseline="central" fontSize="30">🎯</text>
        </svg>
      </div>
      <div className="mt-4 text-center">
        {game.phase === 'CHARGE' && (
          <>
            <p className="text-white font-black text-lg sm:text-2xl drop-shadow">❤️ اشحنوا العجلة باللايكات!</p>
            <div className="mx-auto mt-2 w-64 h-3 rounded-full bg-white/15 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-amber-300 to-rose-500 transition-all" style={{ width: `${Math.max(4, game.charge * 100)}%` }} />
            </div>
          </>
        )}
        {game.phase === 'SPIN' && (
          <p className="text-amber-200 font-black text-xl sm:text-3xl drop-shadow">{done && hunter ? `🎯 الصياد: ${hunter.name}` : '🎡 تدور...'}</p>
        )}
      </div>
    </div>
  );
}
