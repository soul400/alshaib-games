'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { HunterRouletteQuestion, HunterRouletteParticipant, HunterGamePhase } from '@aep/types';
import { useStudioStore } from '../../store/useStudioStore';
import { soundFX, triggerVisualEffect } from '@aep/audio-visual-fx';
import { HunterArena3D } from './HunterArena3D';
import { 
  Crosshair, Users, Play, Lock, RefreshCw, Trophy, Skull, ShieldCheck, 
  Clock, Flame, Sparkles, AlertTriangle, Target, Crown, Volume2, CheckCircle, UserPlus, Plus,
  Activity, BarChart3
} from 'lucide-react';

interface Props {
  question: HunterRouletteQuestion;
  isAnswerRevealed?: boolean;
}

// Preset color palette for Fortune Wheel Slices
const SLICE_COLORS = [
  '#7C3AED', '#F59E0B', '#00D9FF', '#EF4444', '#10B981', '#EC4899', 
  '#6366F1', '#D97706', '#0284C7', '#DC2626', '#059669', '#DB2777'
];

export function HunterRouletteView({ question }: Props) {
  const { liveComments, tiktokEngine } = useStudioStore();

  const [phase, setPhase] = useState<HunterGamePhase>('IDLE');
  const [participants, setParticipants] = useState<HunterRouletteParticipant[]>([]);
  const [currentShooter, setCurrentShooter] = useState<HunterRouletteParticipant | null>(null);
  const [currentTarget, setCurrentTarget] = useState<HunterRouletteParticipant | null>(null);
  const [isLoadedShot, setIsLoadedShot] = useState<boolean | null>(null);
  const [roundNumber, setRoundNumber] = useState<number>(1);
  const [winner, setWinner] = useState<HunterRouletteParticipant | null>(null);

  // Wheel Physics & Animation States
  const [wheelRotation, setWheelRotation] = useState<number>(0);
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [selectedShooterTarget, setSelectedShooterTarget] = useState<HunterRouletteParticipant | null>(null);

  // 🎯 Realistic 6-Chamber Revolver Cylinder State
  const [cylinderChamber, setCylinderChamber] = useState<number>(0);
  const [consecutiveBlanks, setConsecutiveBlanks] = useState<number>(0);

  // 🔓 Rare Revive Gate State (بوابة الإحياء النادرة)
  const [isReviveGateOpen, setIsReviveGateOpen] = useState<boolean>(false);
  const [reviveCountUsed, setReviveCountUsed] = useState<number>(0);
  const [revivedPlayer, setRevivedPlayer] = useState<HunterRouletteParticipant | null>(null);

  // 🎡 Fair Wheel Distribution & Anti-Repetition Tracking
  const lastSelectedShooterIdRef = useRef<string | null>(null);
  const consecutiveShooterCountRef = useRef<number>(0);
  const shooterPickHistoryRef = useRef<Map<string, number>>(new Map());

  const registeredUserIds = useRef<Set<string>>(new Set());
  const shotExecutedThisRound = useRef<boolean>(false);
  const targetSelectionStartedAtRef = useRef<number>(0);

  // Helper to normalize Arabic digits
  const normalizeArabicDigits = (str: string) => {
    return str.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString());
  };

  // Helper to process incoming comments for "العب" registration
  const processRegistrationComment = useCallback((c: any) => {
    if (!c) return;
    const rawText = (c.comment || c.commentText || '').trim().toLowerCase();
    
    // Arabic Normalization: (أ/إ/آ -> ا, ة -> ه, ى -> ي)
    const normText = rawText.replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
    
    const isMatch = normText.includes('العب') || normText.includes('لعب') || normText.includes('play') || normText.includes('شارك');

    if (isMatch) {
      const uid = String(c.userId || c.username || `user-${Date.now()}`).toLowerCase();
      if (!registeredUserIds.current.has(uid)) {
        registeredUserIds.current.add(uid);
        const newP: HunterRouletteParticipant = {
          id: `p-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          userId: uid,
          username: c.username || `@user_${Math.floor(Math.random() * 900 + 100)}`,
          displayName: c.displayName || c.authorName || c.username || 'متسابق تيك توك',
          avatarUrl: c.avatarUrl || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&q=80',
          isAlive: true,
          registeredAt: Date.now()
        };
        setParticipants(prev => [...prev, newP]);
        soundFX.play('score_update');
      }
    }
  }, []);

  // 1. Comment Listener for Registration ('العب')
  useEffect(() => {
    if (phase !== 'REGISTERING') return;

    // Scan existing store comments
    liveComments.forEach(c => processRegistrationComment(c));

    // Direct subscription to TikTok live engine comments
    if (tiktokEngine) {
      const handleEngineComment = (c: any) => {
        processRegistrationComment(c);
      };
      tiktokEngine.onComment(handleEngineComment);
      return () => {
        tiktokEngine.offComment(handleEngineComment);
      };
    }
  }, [phase, liveComments, tiktokEngine, processRegistrationComment]);

  // Manual Test Helpers: Add Mock Participants with 1-click
  const handleAddMockParticipant = (count: number = 1) => {
    const arabNames = ['أحمد', 'محمد', 'سارَة', 'خالد', 'عبدالله', 'فهد', 'عمر', 'ريم', 'ياسر', 'منيرة', 'سعود', 'نورة', 'علي', 'حسين', 'سلطان'];
    
    for (let i = 0; i < count; i++) {
      const randIdx = Math.floor(Math.random() * arabNames.length);
      const name = arabNames[randIdx];
      const num = Math.floor(Math.random() * 9000 + 1000);
      const uid = `mock-${Date.now()}-${i}-${num}`;
      
      if (!registeredUserIds.current.has(uid)) {
        registeredUserIds.current.add(uid);
        const newP: HunterRouletteParticipant = {
          id: `p-${Date.now()}-${i}`,
          userId: uid,
          username: `@${name.toLowerCase()}_${num}`,
          displayName: `${name} ${num.toString().substring(0, 2)}`,
          avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${uid}`,
          isAlive: true,
          registeredAt: Date.now()
        };
        setParticipants(prev => [...prev, newP]);
      }
    }
    soundFX.play('score_update');
  };

  // 2. Start Registration
  const handleStartRegistration = () => {
    setPhase('REGISTERING');
    soundFX.play('round_start');
  };

  // 3. Lock Registration & Move to Wheel Phase
  const handleLockRegistration = () => {
    if (participants.length < 2) {
      alert('يجب انضمام متسابقين على الأقل للبدء! اضغط "+ إضافة مشاركين تجريبيين" أو اكتب "العب" في الشات.');
      return;
    }
    shotExecutedThisRound.current = false;
    setPhase('LOCKED');
    soundFX.play('box_open');
  };

  // 4. Spin Fortune Wheel with Canvas Physics & Sound Callbacks
  const handleWheelSpinComplete = useCallback((selectedWinner: HunterRouletteParticipant) => {
    setIsSpinning(false);
    setCurrentShooter(selectedWinner);
    setPhase('WINNER_REVEALED');
    soundFX.play('winner_announcement');
    triggerVisualEffect('confetti');

    // 🔓 Check Ultra-Rare Revive Gate Condition:
    // Max 1 revive per game, requires >4 players alive, and only 15% chance
    const currentEliminated = participants.filter(p => !p.isAlive);
    const alivePlayers = participants.filter(p => p.isAlive);
    const canTriggerRevive = currentEliminated.length > 0 && alivePlayers.length > 4 && reviveCountUsed < 1;
    const willTriggerRevive = canTriggerRevive && Math.random() < 0.15; // 15% ultra-rare chance

    setIsReviveGateOpen(willTriggerRevive);

    // Auto-transition to Target Selection after 4 seconds reveal banner
    setTimeout(() => {
      setPhase('TARGET_SELECTION');
      if (willTriggerRevive) {
        soundFX.play('winner_card');
      }
    }, 4000);
  }, [participants, reviveCountUsed]);

  const handleSpinRoulette = () => {
    const alivePlayers = participants.filter(p => p.isAlive);
    if (alivePlayers.length <= 1) {
      if (alivePlayers.length === 1) {
        setWinner(alivePlayers[0]);
        setPhase('GAME_OVER');
      }
      return;
    }

    if (isSpinning) return;

    // Rule 1: Strictly prevent consecutive repetition (if >1 player alive, never choose the same person back-to-back)
    let candidates = alivePlayers;
    if (alivePlayers.length > 1 && lastSelectedShooterIdRef.current) {
      const withoutLast = alivePlayers.filter(p => p.id !== lastSelectedShooterIdRef.current);
      if (withoutLast.length > 0) {
        candidates = withoutLast;
      }
    }

    // Rule 2: Fair Opportunity Distribution - Prioritize participants who haven't been picked yet
    // Count picks for each candidate
    const pickCounts = candidates.map(p => shooterPickHistoryRef.current.get(p.id) || 0);
    const minPicks = Math.min(...pickCounts);
    
    // Weighted selection: players with minimum picks get 4x the chance of players picked frequently
    const weightedPool: HunterRouletteParticipant[] = [];
    candidates.forEach(p => {
      const picks = shooterPickHistoryRef.current.get(p.id) || 0;
      const weight = picks === minPicks ? 4 : Math.max(1, 4 - (picks - minPicks));
      for (let w = 0; w < weight; w++) {
        weightedPool.push(p);
      }
    });

    // Pick random winner from the balanced weighted pool
    const selectedWinner = weightedPool[Math.floor(Math.random() * weightedPool.length)];

    // Update history
    const currentPicks = shooterPickHistoryRef.current.get(selectedWinner.id) || 0;
    shooterPickHistoryRef.current.set(selectedWinner.id, currentPicks + 1);
    lastSelectedShooterIdRef.current = selectedWinner.id;

    setSelectedShooterTarget(selectedWinner);
    setIsSpinning(true);
    setPhase('SPINNING');
    shotExecutedThisRound.current = false;
    soundFX.play('wheel_spin');
  };

  // 5. 100% Manual Target Selection (User chooses directly by clicking victim card or chat)
  const handleManualTargetSelect = useCallback((target: HunterRouletteParticipant) => {
    if (shotExecutedThisRound.current) return;
    shotExecutedThisRound.current = true;
    executeShotSequence(target);
  }, []);

  // 6. Revive Eliminated Player Action (إعادة لاعب إلى المنافسة)
  const handleRevivePlayer = useCallback((targetToRevive: HunterRouletteParticipant) => {
    if (shotExecutedThisRound.current) return;
    shotExecutedThisRound.current = true;
    setIsReviveGateOpen(false);
    setReviveCountUsed(r => r + 1);
    setRevivedPlayer(targetToRevive);
    setPhase('REVIVED');

    soundFX.play('winner_announcement');
    triggerVisualEffect('confetti');

    // Revive in participants array
    setParticipants(prev => {
      return prev.map(p => {
        if (p.id === targetToRevive.id) {
          return { ...p, isAlive: true };
        }
        return p;
      });
    });

    // Transition to next round after 4.5 seconds celebration
    setTimeout(() => {
      setRoundNumber(r => r + 1);
      shotExecutedThisRound.current = false;
      setRevivedPlayer(null);
      setPhase('LOCKED');
    }, 4500);
  }, []);

  // 7. Comment Listener for Target Selection & Revive (الصياد يكتب رقم الضحية أو أمر الإحياء في الشات)
  useEffect(() => {
    if (phase !== 'TARGET_SELECTION' || !currentShooter) return;

    // Record the exact time we entered TARGET_SELECTION to ignore all historical comments
    targetSelectionStartedAtRef.current = Date.now();

    const handleTargetComment = (c: any) => {
      if (!c) return;
      if (shotExecutedThisRound.current) return;

      // 🛡️ Strict filter: Ignore any comment from before this target selection started
      if (c.timestamp && c.timestamp < targetSelectionStartedAtRef.current - 500) {
        return;
      }

      const raw = (c.comment || c.commentText || c.text || '').trim();
      if (!raw) return;

      const norm = normalizeArabicDigits(raw.toLowerCase())
        .replace(/[أإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .trim();

      // 🎯 SENDER CHECK:
      // If shooter is a real participant (not mock), ONLY their comments can choose the target!
      const isRealShooter = currentShooter && !currentShooter.userId.startsWith('mock-');
      const commentUid = String(c.userId || c.username || '').toLowerCase().replace('@', '');
      const shooterUid = String(currentShooter.userId || currentShooter.username || '').toLowerCase().replace('@', '');
      const shooterUsername = String(currentShooter.username || '').toLowerCase().replace('@', '');

      const isFromHunter = isRealShooter && (
        commentUid === shooterUid || 
        commentUid === shooterUsername ||
        (c.username && c.username.toLowerCase().replace('@', '') === shooterUsername)
      );

      // If it's a real shooter and the comment is from someone else, ignore it completely
      if (isRealShooter && !isFromHunter) {
        return;
      }

      const availableTargets = participants.filter(p => p.isAlive && p.id !== currentShooter.id);
      const eliminatedList = participants.filter(p => !p.isAlive);

      // 1. Check Revive Command if Revive Gate is Open
      if (isReviveGateOpen && eliminatedList.length > 0) {
        const isReviveKw = norm.includes('احياء') || norm.includes('اعادة') || norm.includes('انقاذ') || norm.includes('ارجاع') || norm.includes('revive') || norm.includes('قلب');

        if (isReviveKw) {
          const numMatch = norm.match(/\d+/);
          if (numMatch) {
            const idx = parseInt(numMatch[0], 10) - 1;
            if (idx >= 0 && idx < eliminatedList.length) {
              handleRevivePlayer(eliminatedList[idx]);
              return;
            }
          }

          const targetElim = eliminatedList.find(p => 
            norm.includes(p.displayName.toLowerCase()) || 
            norm.includes(p.username.toLowerCase().replace('@', ''))
          );
          if (targetElim) {
            handleRevivePlayer(targetElim);
            return;
          }

          // Fallback: If written "احياء" without number, revive the first eliminated
          if (eliminatedList.length > 0) {
            handleRevivePlayer(eliminatedList[0]);
            return;
          }
        }
      }

      // 2. Check Hunt / Target Selection by Number (e.g. "3", "صيد 3", "#3", "الضحية 3")
      // Standalone single number or prefixed with target keywords
      const standaloneNumMatch = norm.match(/^(?:صيد|هدف|ضحية|اختار|رقم)?\s*#?(\d+)$/);
      if (standaloneNumMatch) {
        const targetIdx = parseInt(standaloneNumMatch[1], 10) - 1;
        if (targetIdx >= 0 && targetIdx < availableTargets.length) {
          handleManualTargetSelect(availableTargets[targetIdx]);
          return;
        }
      }

      // Match by exact name or username
      const targetByName = availableTargets.find(p => {
        const pName = p.displayName.toLowerCase();
        const pUser = p.username.toLowerCase().replace('@', '');
        return norm === pName || norm === pUser || norm === `@${pUser}`;
      });
      if (targetByName) {
        handleManualTargetSelect(targetByName);
        return;
      }
    };

    // ⚡ ONLY listen to incoming live stream comments via event emitter.
    // NEVER replay the old liveComments buffer from the past!
    if (tiktokEngine) {
      tiktokEngine.onComment(handleTargetComment);
      return () => {
        tiktokEngine.offComment(handleTargetComment);
      };
    }
  }, [phase, currentShooter, participants, isReviveGateOpen, tiktokEngine, handleManualTargetSelect, handleRevivePlayer]);

  // Optional Random Quick Pick Button for Host
  const handleRandomQuickPick = () => {
    if (!currentShooter || phase !== 'TARGET_SELECTION') return;
    if (shotExecutedThisRound.current) return;
    const aliveTargets = participants.filter(p => p.isAlive && p.id !== currentShooter.id);
    if (aliveTargets.length > 0) {
      const randomTarget = aliveTargets[Math.floor(Math.random() * aliveTargets.length)];
      handleManualTargetSelect(randomTarget);
    }
  };

  // 6. Realistic High-Stakes Weapon Execution
  const executeShotSequence = (target: HunterRouletteParticipant) => {
    setCurrentTarget(target);
    setPhase('HUNTER_SCENE');

    // 🎯 High-Stakes Lethal Gun Logic:
    // Blanks are rare to keep game fast-paced and thrilling:
    // 1st shot has 82% chance of bullet, and if there was ever a blank, next is 100% bullet (NO consecutive blanks allowed!)
    let isLoaded = true;
    if (consecutiveBlanks >= 1) {
      isLoaded = true; // Guaranteed live bullet immediately after any blank
    } else {
      // 82% lethal bullet chance, only 18% rare escape
      isLoaded = Math.random() < 0.82;
    }

    if (isLoaded) {
      setConsecutiveBlanks(0);
    } else {
      setConsecutiveBlanks(1);
    }
    setCylinderChamber(c => (c + 1) % 6);
    setIsLoadedShot(isLoaded);

    setTimeout(() => {
      if (isLoaded) {
        soundFX.play('wrong_answer'); // Gunshot BOOM
        triggerVisualEffect('fireworks');
        setPhase('ELIMINATED');
        
        // Eliminate ONLY the exact target by ID
        setParticipants(prev => {
          return prev.map(p => {
            if (p.id === target.id) {
              return { ...p, isAlive: false };
            }
            return p;
          });
        });
      } else {
        soundFX.play('correct_answer'); // Blank Click sound
        setPhase('SURVIVED');
      }

      // After 4 seconds, check if game should continue or end
      setTimeout(() => {
        setParticipants(currentList => {
          const alive = currentList.filter(p => p.isAlive);
          if (alive.length <= 1) {
            if (alive.length === 1) {
              setWinner(alive[0]);
              setPhase('GAME_OVER');
              soundFX.play('show_end');
              triggerVisualEffect('confetti');
            }
          } else {
            // Continue to next round
            setRoundNumber(r => r + 1);
            shotExecutedThisRound.current = false;
            setPhase('LOCKED');
          }
          return currentList;
        });
      }, 4000);

    }, 3000);
  };

  const aliveParticipants = participants.filter(p => p.isAlive);
  const totalCount = participants.length;
  const aliveCount = aliveParticipants.length;
  const eliminatedCount = totalCount - aliveCount;

  const panel = 'rounded-2xl bg-black/65 backdrop-blur-md border border-white/15';
  const [spinStartedAt, setSpinStartedAt] = useState(0);
  const SPIN_SECONDS = 5;

  useEffect(() => {
    if (phase !== 'SPINNING' || !selectedShooterTarget) return;
    setSpinStartedAt(Date.now());
    const timer = setTimeout(() => handleWheelSpinComplete(selectedShooterTarget), SPIN_SECONDS * 1000 + 300);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, selectedShooterTarget]);

  // everyone still standing, plus the player who has just been shot so the fall can be seen
  const targetNumbers = new Map<string, number>();
  aliveParticipants.filter(p => p.id !== currentShooter?.id).forEach((p, i) => targetNumbers.set(p.id, i + 1));
  const arenaPlayers = participants
    .filter(p => p.isAlive || (phase === 'ELIMINATED' && p.id === currentTarget?.id))
    .map(p => ({
      id: p.id,
      name: p.displayName,
      avatarUrl: p.avatarUrl,
      number: phase === 'TARGET_SELECTION' ? (targetNumbers.get(p.id) ?? null) : null,
      dead: !p.isAlive,
    }));
  const eliminatedList = participants.filter(p => !p.isAlive);
  const duel = phase === 'HUNTER_SCENE' || phase === 'SURVIVED' || phase === 'ELIMINATED';

  return (
    <div className="relative w-full flex-1 min-h-[480px] bg-[#07060f] text-white overflow-hidden select-none font-cairo" dir="rtl">
      <HunterArena3D
        state={{
          phase,
          players: arenaPlayers,
          shooterId: currentShooter && phase !== 'IDLE' && phase !== 'REGISTERING' && phase !== 'LOCKED' && phase !== 'SPINNING' ? currentShooter.id : null,
          targetId: duel ? (currentTarget?.id ?? null) : null,
          spinTargetId: selectedShooterTarget?.id ?? null,
          spinStartedAt,
          spinSeconds: SPIN_SECONDS,
          loaded: isLoadedShot,
        }}
      />
      {phase === 'ELIMINATED' && <div className="absolute inset-0 pointer-events-none animate-shockwave-flash" />}

      {/* counters */}
      <div className="absolute top-3 inset-x-3 flex items-start justify-between pointer-events-none">
        <div />
        <div className={`${panel} h-10 px-4 flex items-center gap-4 text-sm font-black`}>
          <span className="flex items-center gap-1.5 text-emerald-300"><Users className="w-4 h-4" />{aliveCount} صامد</span>
          <span className="flex items-center gap-1.5 text-rose-400"><Skull className="w-4 h-4" />{eliminatedCount}</span>
          <span className="text-slate-300">الجولة {roundNumber}</span>
        </div>
      </div>

      {(phase === 'IDLE' || phase === 'REGISTERING') && (
        <div className="absolute top-16 inset-x-4 flex flex-col items-center gap-2 text-center pointer-events-none">
          <h2 className="text-2xl sm:text-4xl font-black drop-shadow-[0_3px_12px_rgba(0,0,0,0.9)]">
            {phase === 'IDLE' ? 'روليت الصياد 🎯' : <>اكتب <span className="px-3 rounded-xl bg-amber-400 text-slate-950">العب</span> وادخل اللعبة</>}
          </h2>
          <p className={`${panel} px-4 py-1 text-xs sm:text-sm font-bold text-slate-200`}>
            الكشاف يختار صياداً، والصياد يكتب رقم ضحيته · {participants.length} مشارك
          </p>
        </div>
      )}

      {phase === 'SPINNING' && (
        <div className="absolute top-16 inset-x-0 flex justify-center pointer-events-none">
          <span className={`${panel} px-5 py-2 text-xl font-black text-amber-300 animate-pulse`}>🔦 الكشاف يختار الصياد...</span>
        </div>
      )}

      {phase === 'WINNER_REVEALED' && currentShooter && (
        <div className="absolute top-16 inset-x-0 flex flex-col items-center gap-1 pointer-events-none animate-in zoom-in-90">
          <p className="text-amber-300 font-black text-sm tracking-widest">الصياد</p>
          <h2 className="text-4xl sm:text-6xl font-black text-white drop-shadow-[0_0_30px_rgba(245,158,11,0.9)]">👑 {currentShooter.displayName}</h2>
        </div>
      )}

      {phase === 'TARGET_SELECTION' && currentShooter && (
        <div className="absolute top-16 inset-x-3 flex flex-col items-center gap-2 text-center pointer-events-none">
          <p className={`${panel} px-4 py-1.5 text-sm sm:text-lg font-black`}>
            <span className="text-amber-300">{currentShooter.displayName}</span> اكتب رقم ضحيتك في الشات 🎯
          </p>
          {isReviveGateOpen && (
            <p className="px-4 py-1.5 rounded-2xl bg-emerald-500/25 border-2 border-emerald-400 text-emerald-200 text-sm font-black animate-pulse">
              🔓 بوابة الإحياء مفتوحة · اكتب «احياء {eliminatedList.length > 1 ? '[رقم]' : '1'}» لإعادة: {eliminatedList.slice(0, 4).map((p, i) => `${i + 1}-${p.displayName}`).join(' · ')}
            </p>
          )}
        </div>
      )}

      {duel && currentTarget && (
        <div className="absolute inset-x-0 top-16 flex flex-col items-center gap-1 text-center pointer-events-none animate-in zoom-in-90 duration-200">
          {phase === 'HUNTER_SCENE' && <h2 className="text-3xl sm:text-5xl font-black text-rose-400 animate-pulse drop-shadow-[0_0_30px_rgba(244,63,94,0.9)]">🎯 سحب الزناد...</h2>}
          {phase === 'ELIMINATED' && <h2 className="text-4xl sm:text-6xl font-black text-rose-500 drop-shadow-[0_0_35px_rgba(244,63,94,0.9)]">💥 خرج {currentTarget.displayName}!</h2>}
          {phase === 'SURVIVED' && <h2 className="text-4xl sm:text-6xl font-black text-emerald-400 drop-shadow-[0_0_35px_rgba(16,185,129,0.9)]">🛡️ نجا {currentTarget.displayName}! الرصاصة فارغة</h2>}
        </div>
      )}

      {phase === 'REVIVED' && revivedPlayer && (
        <div className="absolute inset-x-0 top-20 flex flex-col items-center gap-1 text-center pointer-events-none animate-in zoom-in-90">
          <p className="px-5 py-1 rounded-full bg-emerald-500/25 border border-emerald-400 text-emerald-200 font-black text-sm">✨ حدث نادر · عودة إلى الحياة</p>
          <h2 className="text-3xl sm:text-5xl font-black text-white drop-shadow-[0_0_30px_rgba(16,185,129,0.9)]">❤️ عاد {revivedPlayer.displayName}</h2>
        </div>
      )}

      {phase === 'GAME_OVER' && winner && (
        <div className="absolute inset-0 flex items-center justify-center p-4">
          <div className="w-full max-w-md flex flex-col items-center text-center gap-3 p-7 rounded-3xl bg-[#0c0a1c]/90 border-2 border-amber-400 shadow-[0_0_80px_rgba(245,158,11,0.35)] animate-in zoom-in-95">
            <div className="relative w-28 h-28 rounded-full border-4 border-amber-400 overflow-hidden bg-slate-800 grid place-items-center text-4xl font-black">
              {winner.displayName.charAt(0)}
              <img src={winner.avatarUrl} alt="" className="absolute inset-0 w-full h-full object-cover" onError={e => (e.currentTarget.style.display = 'none')} />
            </div>
            <p className="text-amber-300 text-xs font-black tracking-widest">👑 آخر الصامدين</p>
            <h2 className="text-4xl font-black truncate max-w-full">{winner.displayName}</h2>
            <p className="text-sm font-bold text-slate-300">{totalCount} مشارك · {roundNumber} جولات</p>
            <button
              onClick={() => {
                setPhase('IDLE'); setParticipants([]); registeredUserIds.current.clear(); shotExecutedThisRound.current = false;
                setRoundNumber(1); setWinner(null); setCurrentShooter(null); setCurrentTarget(null); setIsLoadedShot(null);
                setWheelRotation(0); setReviveCountUsed(0); setRevivedPlayer(null);
                lastSelectedShooterIdRef.current = null; consecutiveShooterCountRef.current = 0; shooterPickHistoryRef.current.clear();
              }}
              className="mt-2 px-8 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-black hover:scale-105 transition"
            >
              لعبة جديدة 🔄
            </button>
          </div>
        </div>
      )}

      {/* host controls */}
      <div className="absolute bottom-3 inset-x-3 flex flex-col items-center gap-2">
        {phase === 'TARGET_SELECTION' && (
          <div className="flex gap-1.5 max-w-full overflow-x-auto pb-1">
            {aliveParticipants.filter(p => p.id !== currentShooter?.id).map((p, i) => (
              <button key={p.id} onClick={() => handleManualTargetSelect(p)} className={`${panel} shrink-0 h-9 px-3 text-xs font-black flex items-center gap-1.5 hover:border-amber-400`}>
                <span className="text-amber-300 font-mono">{i + 1}</span>{p.displayName}
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-2 flex-wrap justify-center">
          {phase === 'IDLE' && <button onClick={handleStartRegistration} className="h-12 px-7 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-black text-lg hover:scale-105 transition">بدء التسجيل</button>}
          {phase === 'REGISTERING' && (
            <>
              <button onClick={handleLockRegistration} className="h-12 px-6 rounded-2xl bg-gradient-to-r from-rose-600 to-amber-500 text-white font-black text-lg flex items-center gap-2 hover:scale-105 transition"><Lock className="w-5 h-5" /> أغلق وابدأ</button>
              <button onClick={() => handleAddMockParticipant(1)} className={`${panel} h-12 px-4 text-sm font-black hover:bg-white/10`}>+1</button>
              <button onClick={() => handleAddMockParticipant(10)} className={`${panel} h-12 px-4 text-sm font-black hover:bg-white/10`}>+10 تجربة</button>
            </>
          )}
          {phase === 'LOCKED' && <button onClick={handleSpinRoulette} className="h-12 px-8 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white font-black text-lg flex items-center gap-2 hover:scale-105 transition"><RefreshCw className="w-5 h-5" /> اختر الصياد 🔦</button>}
          {phase === 'TARGET_SELECTION' && <button onClick={handleRandomQuickPick} className={`${panel} h-10 px-4 text-sm font-black text-amber-300 hover:bg-white/10`}>🎲 ضحية عشوائية</button>}
        </div>
      </div>
    </div>
  );
}
