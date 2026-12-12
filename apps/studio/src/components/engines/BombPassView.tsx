'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { 
  BombPlayer, 
  BombPlayerStatus, 
  BombPassQuestion, 
  BombConfig, 
  BombDifficultyPreset, 
  BombInstance, 
  BombPowerUp, 
  TikTokLiveComment 
} from '@aep/types';
import { 
  parseBombPassCommand, 
  getBombDurationForRound, 
  generateMockBombPlayers, 
  generateBombPassQuestion 
} from '@aep/game-engines';
import { soundFX, triggerVisualEffect } from '@aep/audio-visual-fx';
import { tiktokEngine } from '@aep/tiktok-live';
import { useStudioStore } from '../../store/useStudioStore';
import { BombArena3D, ArenaPlayer } from './BombArena3D';
import { 
  Flame, 
  Shield, 
  RefreshCw, 
  Snowflake, 
  Users, 
  Play, 
  Pause, 
  RotateCcw, 
  Settings, 
  Volume2, 
  VolumeX, 
  Skull, 
  Trophy, 
  Zap, 
  AlertTriangle, 
  CheckCircle2, 
  Sparkles, 
  Radio, 
  UserPlus, 
  ChevronRight, 
  Clock, 
  ArrowRightLeft,
  XCircle,
  HelpCircle
} from 'lucide-react';

interface BombPassViewProps {
  question?: BombPassQuestion;
  onUpdateQuestion?: (updated: BombPassQuestion) => void;
  onGameEnd?: (winner: BombPlayer) => void;
  isHost?: boolean;
}

export const BombPassView: React.FC<BombPassViewProps> = ({
  question: propQuestion,
  onUpdateQuestion,
  onGameEnd,
  isHost = true
}) => {
  // ─────────────────────────────────────────────────────────────
  // 1. GAME STATE INITIALIZATION & DEFENSIVE GUARDS
  // ─────────────────────────────────────────────────────────────
  const initialSession = useMemo(() => {
    const fallback = generateBombPassQuestion();
    if (!propQuestion || propQuestion.engineType !== 'bomb-pass') {
      return fallback;
    }
    return {
      ...fallback,
      ...propQuestion,
      players: Array.isArray(propQuestion.players) ? propQuestion.players : fallback.players || [],
      activeBombs: Array.isArray(propQuestion.activeBombs) ? propQuestion.activeBombs : fallback.activeBombs || [],
      config: propQuestion.config || fallback.config
    };
  }, [propQuestion]);

  const [phase, setPhase] = useState<BombPassQuestion['phase']>(initialSession.phase || 'LOBBY');
  const [currentRound, setCurrentRound] = useState<number>(initialSession.currentRound || 1);
  const [players, setPlayers] = useState<BombPlayer[]>(initialSession.players || []);
  const [activeBombs, setActiveBombs] = useState<BombInstance[]>(initialSession.activeBombs || []);
  const [config, setConfig] = useState<BombConfig>(initialSession.config || generateBombPassQuestion().config);
  const [winner, setWinner] = useState<BombPlayer | undefined>(initialSession.winner);

  // Sync if parent prop updates
  useEffect(() => {
    if (propQuestion && propQuestion.engineType === 'bomb-pass') {
      if (Array.isArray(propQuestion.players)) setPlayers(propQuestion.players);
      if (Array.isArray(propQuestion.activeBombs)) setActiveBombs(propQuestion.activeBombs);
      if (propQuestion.phase) setPhase(propQuestion.phase);
      if (propQuestion.currentRound) setCurrentRound(propQuestion.currentRound);
      if (propQuestion.config) setConfig(propQuestion.config);
      if (propQuestion.winner) setWinner(propQuestion.winner);
    }
  }, [propQuestion]);

  // UI / Animation States
  const [timeRemainingMs, setTimeRemainingMs] = useState<number>(0);
  const [countdownStartSec, setCountdownStartSec] = useState<number>(3);
  const [transferringNotice, setTransferringNotice] = useState<{ from: string; to: string } | null>(null);
  const [lastEliminatedPlayer, setLastEliminatedPlayer] = useState<BombPlayer | null>(null);
  const [fakeSurviveNotice, setFakeSurviveNotice] = useState<BombPlayer | null>(null);
  const [commandFeedback, setCommandFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [showHostPanel, setShowHostPanel] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [transferCount, setTransferCount] = useState(0);

  // Dynamic Profile Number Mapping State & Shuffle Trigger
  const [playerNumberMapping, setPlayerNumberMapping] = useState<Record<string, number>>({});
  const [isNumberShuffling, setIsNumberShuffling] = useState<boolean>(false);

  // Command Cooldown Protection Map (tiktokUserId -> timestamp)
  const lastCommandTimeRef = useRef<Map<string, number>>(new Map());

  // Store live comments subscription
  const { liveComments } = useStudioStore();
  const processedCommentIdsRef = useRef<Set<string>>(new Set());

  // ─────────────────────────────────────────────────────────────
  // 2. HELPER SELECTORS
  // ─────────────────────────────────────────────────────────────
  const alivePlayers = useMemo(() => {
    const list = Array.isArray(players) ? players : [];
    return list.filter(p => p && (p.status === 'ALIVE' || p.status === 'HOLDING_BOMB' || p.status === 'PROTECTED'));
  }, [players]);

  // ─────────────────────────────────────────────────────────────
  // DYNAMIC PROFILE NUMBER SHUFFLE (When <= 4 Alive Players remain)
  // ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (phase !== 'ROUND_ACTIVE') return;
    const alive = players.filter(p => p && (p.status === 'ALIVE' || p.status === 'HOLDING_BOMB' || p.status === 'PROTECTED'));

    // When 4 or fewer players remain (and at least 2): shuffle numbers every 5 seconds!
    if (alive.length <= 4 && alive.length >= 2) {
      const shuffle = () => {
        const count = alive.length;
        const nums = Array.from({ length: count }, (_, i) => i + 1);
        for (let i = nums.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [nums[i], nums[j]] = [nums[j], nums[i]];
        }
        const mapping: Record<string, number> = {};
        alive.forEach((p, idx) => {
          mapping[p.id] = nums[idx];
        });
        setPlayerNumberMapping(mapping);
        setIsNumberShuffling(true);
        if (!isMuted) soundFX.play('slot_tick', 0.4);
        setTimeout(() => setIsNumberShuffling(false), 700);
      };

      shuffle();
      const interval = setInterval(shuffle, 5000);
      return () => clearInterval(interval);
    } else {
      const mapping: Record<string, number> = {};
      alive.forEach((p, idx) => {
        mapping[p.id] = idx + 1;
      });
      setPlayerNumberMapping(mapping);
    }
  }, [phase, players, isMuted, currentRound]);

  const eliminatedPlayers = useMemo(() => {
    const list = Array.isArray(players) ? players : [];
    return list.filter(p => p && p.status === 'ELIMINATED');
  }, [players]);

  const currentBomb = (Array.isArray(activeBombs) && activeBombs[0]) ? activeBombs[0] : null;
  const currentHolder = useMemo(() => {
    if (!currentBomb) return null;
    const list = Array.isArray(players) ? players : [];
    return list.find(p => p && p.id === currentBomb.holderId) || null;
  }, [currentBomb, players]);

  // Sync back to parent if provided
  useEffect(() => {
    if (onUpdateQuestion) {
      onUpdateQuestion({
        ...initialSession,
        phase,
        currentRound,
        players,
        activeBombs,
        config,
        winner
      });
    }
  }, [phase, currentRound, players, activeBombs, config, winner, initialSession, onUpdateQuestion]);

  // Set TikTok engine current engine type to bomb-pass to prevent trivia hijack
  useEffect(() => {
    tiktokEngine.setActiveQuestion('BOMB_PASS_LIVE', [], 0, 'bomb-pass');
  }, []);

  const STREAM_GRACE_PERIOD_SEC = 5;

  // ─────────────────────────────────────────────────────────────
  // 3. SERVER-AUTHORITATIVE TIMER LOOP (Visible Time + Hidden 5s Grace Buffer)
  // ─────────────────────────────────────────────────────────────
  useEffect(() => {
    if (phase !== 'ROUND_ACTIVE' || !currentBomb || isPaused) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const visibleTarget = currentBomb.visibleExpiresAt || currentBomb.expiresAt;
      const visibleRemaining = Math.max(0, visibleTarget - now);
      setTimeRemainingMs(visibleRemaining);

      // Play tick sound effects
      if (!isMuted) {
        if (visibleRemaining > 0) {
          if (visibleRemaining <= 3000) {
            // Play urgent danger alarm
            if (Math.floor(visibleRemaining / 250) % 2 === 0) {
              soundFX.play('bomb_danger_tick', 0.6);
            }
          } else if (visibleRemaining % 1000 < 60) {
            soundFX.play('bomb_tick', 0.4);
          }
        } else if (now < currentBomb.expiresAt) {
          // Inside hidden grace buffer after visible clock hit 0: thrilling rapid danger tick
          if (Math.floor((currentBomb.expiresAt - now) / 200) % 2 === 0) {
            soundFX.play('bomb_danger_tick', 0.7);
          }
        }
      }

      // Detonate Bomb when actual expiresAt (with hidden 5s latency buffer) finishes
      if (now >= currentBomb.expiresAt) {
        clearInterval(interval);
        handleBombExpiration(currentBomb);
      }
    }, 50);

    return () => clearInterval(interval);
  }, [phase, currentBomb, isPaused, isMuted]);

  // ─────────────────────────────────────────────────────────────
  // 4. BOMB EXPIRATION & EXPLOSION HANDLER
  // ─────────────────────────────────────────────────────────────
  const handleBombExpiration = useCallback((bomb: BombInstance) => {
    const holder = players.find(p => p.id === bomb.holderId);
    if (!holder) return;

    // Check if it's a FAKE Bomb
    if (bomb.type === 'FAKE') {
      if (!isMuted) soundFX.play('bomb_fake_click', 0.9);
      setFakeSurviveNotice(holder);
      setPhase('SURVIVAL');

      setTimeout(() => {
        setFakeSurviveNotice(null);
        // Start next bomb in current round with random player
        assignNewBomb(players.filter(p => p.status === 'ALIVE' || p.status === 'HOLDING_BOMB'));
      }, 3000);
      return;
    }

    // REAL BOMB: Check if player has Shield Power-Up
    const shieldIndex = holder.powerUps.findIndex(p => p.type === 'SHIELD' && p.charges > 0);
    if (shieldIndex >= 0) {
      if (!isMuted) soundFX.play('shield_protect', 0.9);
      // Consume shield
      const updatedPowerUps = [...holder.powerUps];
      updatedPowerUps[shieldIndex].charges -= 1;
      if (updatedPowerUps[shieldIndex].charges <= 0) {
        updatedPowerUps.splice(shieldIndex, 1);
      }

      setPlayers(prev => prev.map(p => p.id === holder.id ? {
        ...p,
        status: 'ALIVE',
        powerUps: updatedPowerUps,
        statistics: { ...p.statistics, shieldsUsed: p.statistics.shieldsUsed + 1 }
      } : p));

      setCommandFeedback({ text: `🛡️ انكسر درع حماية اللاعب ${holder.displayName} ونجا من الانفجار!` });

      setTimeout(() => {
        assignNewBomb(players.filter(p => p.status !== 'ELIMINATED'));
      }, 2000);
      return;
    }

    // EXPLOSION & ELIMINATION
    if (!isMuted) soundFX.play('bomb_explosion', 1.0);
    setLastEliminatedPlayer(holder);
    setPhase('EXPLOSION');

    const updatedPlayers = players.map(p => {
      if (p.id === holder.id) {
        return {
          ...p,
          status: 'ELIMINATED' as BombPlayerStatus,
          eliminatedAt: Date.now(),
          statistics: { ...p.statistics, eliminations: p.statistics.eliminations + 1 }
        };
      }
      return p;
    });

    setPlayers(updatedPlayers);
    setActiveBombs([]);

    setTimeout(() => {
      setLastEliminatedPlayer(null);
      checkRoundAndGameOverState(updatedPlayers);
    }, 2800);
  }, [players, isMuted]);

  // ─────────────────────────────────────────────────────────────
  // 5. ROUND ADVANCEMENT & WINNER CHECK
  // ─────────────────────────────────────────────────────────────
  const checkRoundAndGameOverState = useCallback((currentPlayersList: BombPlayer[]) => {
    const remainingAlive = currentPlayersList.filter(p => p.status === 'ALIVE' || p.status === 'HOLDING_BOMB' || p.status === 'PROTECTED');

    // WINNER CONDITION: Only 1 survivor remains!
    if (remainingAlive.length === 1) {
      const soleSurvivor = remainingAlive[0];
      const crownedWinner: BombPlayer = {
        ...soleSurvivor,
        status: 'WINNER',
        statistics: {
          ...soleSurvivor.statistics,
          gamesWon: soleSurvivor.statistics.gamesWon + 1,
          roundsSurvived: currentRound
        }
      };

      setWinner(crownedWinner);
      setPhase('GAME_OVER');
      if (!isMuted) soundFX.play('winner_announcement', 1.0);
      triggerVisualEffect('confetti');
      if (onGameEnd) onGameEnd(crownedWinner);
      return;
    }

    // NO SURVIVORS (Edge case)
    if (remainingAlive.length === 0) {
      setPhase('GAME_OVER');
      return;
    }

    // Continue to next round or next bomb
    setCurrentRound(r => r + 1);
    setPhase('ROUND_TRANSITION');

    setTimeout(() => {
      assignNewBomb(remainingAlive);
    }, 2000);
  }, [currentRound, isMuted, onGameEnd]);

  // ─────────────────────────────────────────────────────────────
  // 6. ATOMIC BOMB ASSIGNMENT (Hidden 5-Second Stream Delay Buffer)
  // ─────────────────────────────────────────────────────────────
  const assignNewBomb = useCallback((eligiblePlayers: BombPlayer[]) => {
    if (eligiblePlayers.length === 0) return;

    // Pick random alive player
    const chosenIndex = Math.floor(Math.random() * eligiblePlayers.length);
    const chosenHolder = eligiblePlayers[chosenIndex];

    const rawDuration = getBombDurationForRound(eligiblePlayers.length, config.difficultyPreset, config);
    const visibleDurationSec = rawDuration;
    // Internal hidden duration has 5 extra seconds for broadcast delay
    const totalDurationSec = visibleDurationSec + STREAM_GRACE_PERIOD_SEC;
    const isFake = Math.random() < config.fakeBombChance;
    const now = Date.now();

    const newBomb: BombInstance = {
      bombId: `bomb-${Date.now()}`,
      holderId: chosenHolder.id,
      startedAt: now,
      holderReceivedAt: now,
      visibleDurationSeconds: visibleDurationSec,
      visibleExpiresAt: now + (visibleDurationSec * 1000),
      expiresAt: now + (totalDurationSec * 1000),
      durationSeconds: totalDurationSec,
      type: isFake ? 'FAKE' : 'REAL',
      isFrozen: false
    };

    // Update players status
    setPlayers(prev => prev.map(p => {
      if (p.id === chosenHolder.id) {
        return {
          ...p,
          status: 'HOLDING_BOMB',
          statistics: { ...p.statistics, bombsReceived: p.statistics.bombsReceived + 1 }
        };
      }
      if (p.status === 'HOLDING_BOMB') {
        return { ...p, status: 'ALIVE' };
      }
      return p;
    }));

    setActiveBombs([newBomb]);
    setTimeRemainingMs(visibleDurationSec * 1000);
    setPhase('ROUND_ACTIVE');
    if (!isMuted) soundFX.play('round_start', 0.7);
  }, [config, isMuted]);

  // ─────────────────────────────────────────────────────────────
  // 7. ATOMIC BOMB TRANSFER EXECUTION (Hidden 5-Second Stream Delay Buffer)
  // ─────────────────────────────────────────────────────────────
  const executeBombTransfer = useCallback((fromPlayer: BombPlayer, toPlayer: BombPlayer) => {
    if (phase !== 'ROUND_ACTIVE' || !currentBomb) return;

    const now = Date.now();
    const visibleTarget = currentBomb.visibleExpiresAt || currentBomb.expiresAt;
    const remainingVisibleSec = Math.max(0, Math.floor((visibleTarget - now) / 1000));
    
    // Give new recipient at least 3-6s visible countdown + the hidden 5s stream grace period
    const newVisibleSec = Math.max(3, Math.min(remainingVisibleSec, config.maxBombTime));
    const totalDurationSec = newVisibleSec + STREAM_GRACE_PERIOD_SEC;

    const updatedBomb: BombInstance = {
      ...currentBomb,
      holderId: toPlayer.id,
      startedAt: now,
      holderReceivedAt: now,
      visibleDurationSeconds: newVisibleSec,
      visibleExpiresAt: now + (newVisibleSec * 1000),
      expiresAt: now + (totalDurationSec * 1000),
      durationSeconds: totalDurationSec,
      isFrozen: false
    };

    setPlayers(prev => prev.map(p => {
      if (p.id === fromPlayer.id) {
        return {
          ...p,
          status: 'ALIVE',
          statistics: { ...p.statistics, bombTransfers: p.statistics.bombTransfers + 1 }
        };
      }
      if (p.id === toPlayer.id) {
        return {
          ...p,
          status: 'HOLDING_BOMB',
          statistics: { ...p.statistics, bombsReceived: p.statistics.bombsReceived + 1 }
        };
      }
      return p;
    }));

    setActiveBombs([updatedBomb]);
    setTimeRemainingMs(newVisibleSec * 1000);

    // Visual & Sound Feedback
    setTransferCount(c => c + 1);
    setTransferringNotice({ from: fromPlayer.displayName, to: toPlayer.displayName });
    if (!isMuted) {
      soundFX.play('bomb_transfer', 0.7);
      setTimeout(() => soundFX.play('bomb_impact', 0.8), 250);
    }

    setTimeout(() => {
      setTransferringNotice(null);
    }, 1800);
  }, [phase, currentBomb, config, isMuted]);

  // ─────────────────────────────────────────────────────────────
  // 8. TIKTOK LIVE COMMENTS & COMMAND PROCESSOR
  // ─────────────────────────────────────────────────────────────
  const handleIncomingComment = useCallback((comment: TikTokLiveComment) => {
    // 1. Check if user is trying to join the Lobby
    if (phase === 'LOBBY') {
      const parsed = parseBombPassCommand(comment.comment, null, players, playerNumberMapping);
      if (parsed.type === 'JOIN_LOBBY') {
        // Prevent duplicate joining by tiktokUserId
        if (players.some(p => p.tiktokUserId === comment.userId)) return;

        const newPlayer: BombPlayer = {
          id: `bp-${Date.now()}-${comment.userId}`,
          playerId: `bp-${Date.now()}-${comment.userId}`,
          tiktokUserId: comment.userId,
          tiktokUsername: comment.username,
          displayName: comment.displayName || comment.username || 'مشارك',
          avatarUrl: comment.avatarUrl || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&q=80',
          status: 'ALIVE',
          joinedAt: Date.now(),
          powerUps: [],
          statistics: {
            gamesPlayed: 1,
            gamesWon: 0,
            roundsSurvived: 0,
            bombTransfers: 0,
            bombsReceived: 0,
            eliminations: 0,
            shieldsUsed: 0,
            swapsUsed: 0,
            freezesUsed: 0
          }
        };

        setPlayers(prev => [...prev, newPlayer]);
        if (!isMuted) soundFX.play('lock_click', 0.5);
        return;
      }
    }

    // 2. Active Game Command Verification
    if (phase !== 'ROUND_ACTIVE' || !currentHolder || !currentBomb) return;

    // Verify commenter is the CURRENT BOMB HOLDER by tiktokUserId!
    if (comment.userId !== currentHolder.tiktokUserId && comment.username !== currentHolder.tiktokUsername) {
      // Ignored: Non-bomb-holder attempted to pass
      return;
    }

    // Rate Limiting Cooldown (1.2s per holder)
    const now = Date.now();
    const lastCmd = lastCommandTimeRef.current.get(comment.userId) || 0;
    if (now - lastCmd < 1000) {
      return; // Anti-spam ignored
    }
    lastCommandTimeRef.current.set(comment.userId, now);

    // Parse the command against all players with dynamic playerNumberMapping
    const parsed = parseBombPassCommand(comment.comment, currentHolder, players, playerNumberMapping);

    // Handle Errors
    if (parsed.error) {
      setCommandFeedback({ text: `❌ ${parsed.error}`, isError: true });
      if (!isMuted) soundFX.play('pin_error', 0.6);
      setTimeout(() => setCommandFeedback(null), 2000);
      return;
    }

    // 3. Command: FREEZE POWER-UP
    if (parsed.type === 'USE_FREEZE') {
      const freezeIndex = currentHolder.powerUps.findIndex(p => p.type === 'FREEZE' && p.charges > 0);
      if (freezeIndex < 0) {
        setCommandFeedback({ text: `❌ ليس لديك قدرة التجميد!`, isError: true });
        return;
      }

      // Apply Freeze (add 3.5s to expiresAt)
      if (!isMuted) soundFX.play('freeze_tick', 0.8);
      const updatedPowerUps = [...currentHolder.powerUps];
      updatedPowerUps[freezeIndex].charges -= 1;
      if (updatedPowerUps[freezeIndex].charges <= 0) updatedPowerUps.splice(freezeIndex, 1);

      setActiveBombs(prev => prev.map(b => ({
        ...b,
        expiresAt: b.expiresAt + 3500
      })));

      setPlayers(prev => prev.map(p => p.id === currentHolder.id ? {
        ...p,
        powerUps: updatedPowerUps,
        statistics: { ...p.statistics, freezesUsed: p.statistics.freezesUsed + 1 }
      } : p));

      setCommandFeedback({ text: `⏱️ قام ${currentHolder.displayName} بتجميد الوقت 3 ثوانٍ!` });
      setTimeout(() => setCommandFeedback(null), 2500);
      return;
    }

    // 4. Command: BOMB TRANSFER or SWAP
    if (parsed.targetPlayer && (parsed.type === 'TRANSFER' || parsed.type === 'USE_SWAP')) {
      executeBombTransfer(currentHolder, parsed.targetPlayer);
      setCommandFeedback({ 
        text: `🧨 مرر ${currentHolder.displayName} القنبلة إلى ${parsed.targetPlayer.displayName}!` 
      });
      setTimeout(() => setCommandFeedback(null), 2000);
    }
  }, [phase, currentHolder, currentBomb, players, isMuted, executeBombTransfer]);

  // Hook into live comments stream from store
  useEffect(() => {
    if (!Array.isArray(liveComments) || liveComments.length === 0) return;

    liveComments.forEach(comment => {
      if (comment && comment.id && !processedCommentIdsRef.current.has(comment.id)) {
        processedCommentIdsRef.current.add(comment.id);
        handleIncomingComment(comment);
      }
    });
  }, [liveComments, handleIncomingComment]);

  // Hook into direct tiktokEngine comments
  useEffect(() => {
    const handleDirectComment = (comment: TikTokLiveComment) => {
      if (!processedCommentIdsRef.current.has(comment.id)) {
        processedCommentIdsRef.current.add(comment.id);
        handleIncomingComment(comment);
      }
    };

    tiktokEngine.onComment(handleDirectComment);
    return () => {
      tiktokEngine.offComment(handleDirectComment);
    };
  }, [handleIncomingComment]);

  // ─────────────────────────────────────────────────────────────
  // 9. HOST ACTIONS & CONTROLS
  // ─────────────────────────────────────────────────────────────
  const handleStartGame = () => {
    if (players.length < 2) {
      // Add mock players automatically if less than 2
      const mocks = generateMockBombPlayers(8);
      setPlayers(mocks);
      startCountdownSequence(mocks);
    } else {
      startCountdownSequence(players);
    }
  };

  const startCountdownSequence = (startingPlayers: BombPlayer[]) => {
    setPhase('STARTING');
    setCountdownStartSec(3);
    if (!isMuted) soundFX.play('countdown_tick', 0.8);

    let sec = 3;
    const countInterval = setInterval(() => {
      sec -= 1;
      setCountdownStartSec(sec);
      if (sec > 0) {
        if (!isMuted) soundFX.play('countdown_tick', 0.8);
      } else {
        clearInterval(countInterval);
        setCurrentRound(1);
        assignNewBomb(startingPlayers);
      }
    }, 1000);
  };

  const handleAddMockPlayers = (count: number = 5) => {
    const newMocks = generateMockBombPlayers(count);
    setPlayers(prev => [...prev, ...newMocks]);
    if (!isMuted) soundFX.play('lock_clack', 0.6);
  };

  const handleForceBombTransfer = (targetPlayer: BombPlayer) => {
    if (!currentHolder) return;
    executeBombTransfer(currentHolder, targetPlayer);
  };

  const handleResetGame = () => {
    setPhase('LOBBY');
    setCurrentRound(1);
    setActiveBombs([]);
    setWinner(undefined);
    setPlayers(prev => prev.map(p => ({ ...p, status: 'ALIVE' })));
  };

  // ─────────────────────────────────────────────────────────────
  // 10. DYNAMIC TYPOGRAPHY HELPER FOR DISPLAY NAMES
  // ─────────────────────────────────────────────────────────────
  const getNameTypographyClass = (name: string, isSpotlight: boolean = false) => {
    const len = name.length;
    if (isSpotlight) {
      if (len <= 8) return 'text-3xl sm:text-4xl font-black';
      if (len <= 15) return 'text-2xl sm:text-3xl font-black';
      return 'text-xl sm:text-2xl font-bold line-clamp-2';
    }
    if (len <= 7) return 'text-sm sm:text-base font-black';
    if (len <= 14) return 'text-xs sm:text-sm font-bold line-clamp-1';
    return 'text-[11px] font-bold line-clamp-2 leading-tight';
  };

  // Format milliseconds to `00:07.4`
  const formattedTime = useMemo(() => {
    const totalSec = Math.floor(timeRemainingMs / 1000);
    const tenths = Math.floor((timeRemainingMs % 1000) / 100);
    const m = Math.floor(totalSec / 60).toString().padStart(2, '0');
    const s = (totalSec % 60).toString().padStart(2, '0');
    return `${m}:${s}.${tenths}`;
  }, [timeRemainingMs]);

  const isDangerTime = timeRemainingMs > 0 && timeRemainingMs <= 3000;

  const arenaPlayers: ArenaPlayer[] = (players || []).filter(Boolean).map(p => {
    const isOut = p.status === 'ELIMINATED';
    const idx = !isOut ? alivePlayers.findIndex(ap => ap.id === p.id) + 1 : 0;
    return {
      id: p.id,
      name: p.displayName,
      avatarUrl: p.avatarUrl,
      number: !isOut ? (playerNumberMapping[p.id] || (idx > 0 ? idx : null)) : null,
      eliminated: isOut,
      shield: Array.isArray(p.powerUps) && p.powerUps.some(x => x.type === 'SHIELD' && x.charges > 0),
    };
  });
  const inRound = phase === 'ROUND_ACTIVE' || phase === 'BOMB_TRANSFERRING' || phase === 'SURVIVAL';
  const panel = 'rounded-2xl bg-black/65 backdrop-blur-md border border-white/15';

  return (
    <div className="relative w-full flex-1 min-h-[480px] bg-[#080a16] text-white overflow-hidden select-none font-cairo" dir="rtl">
      <BombArena3D
        state={{
          phase,
          players: arenaPlayers,
          holderId: inRound || phase === 'STARTING' ? (currentHolder?.id ?? null) : null,
          explodedId: lastEliminatedPlayer?.id ?? null,
          timeLeftMs: timeRemainingMs,
          throwKey: transferCount,
        }}
      />
      {isDangerTime && inRound && <div className="absolute inset-0 pointer-events-none animate-pulse shadow-[inset_0_0_140px_rgba(239,68,68,0.55)]" />}

      {/* counters and host buttons */}
      <div className="absolute top-3 inset-x-3 flex items-start justify-between gap-2 pointer-events-none">
        <div className="flex gap-2 pointer-events-auto">
          <button onClick={() => setIsMuted(!isMuted)} className={`${panel} h-10 w-10 grid place-items-center hover:bg-white/10`} title="الصوت">
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          {isHost && (
            <button onClick={() => setShowHostPanel(!showHostPanel)} className={`${panel} h-10 px-3 flex items-center gap-1.5 text-amber-300 text-xs font-black hover:bg-white/10`}>
              <Settings className="w-4 h-4" /> تحكم
            </button>
          )}
        </div>
        <div className={`${panel} h-10 px-4 flex items-center gap-4 text-sm font-black`}>
          <span className="flex items-center gap-1.5 text-cyan-300"><Users className="w-4 h-4" />{alivePlayers.length} أحياء</span>
          <span className="flex items-center gap-1.5 text-rose-400"><Skull className="w-4 h-4" />{eliminatedPlayers.length}</span>
          <span className="text-slate-300">الجولة {currentRound}</span>
        </div>
      </div>

      {phase === 'LOBBY' && (
        <div className="absolute top-16 inset-x-4 flex flex-col items-center gap-2 text-center pointer-events-none">
          <h2 className="text-2xl sm:text-4xl font-black drop-shadow-[0_3px_12px_rgba(0,0,0,0.9)]">
            اكتب <span className="px-3 rounded-xl bg-amber-400 text-slate-950">العب</span> وادخل المعركة
          </h2>
          <p className={`${panel} px-4 py-1 text-xs sm:text-sm font-bold text-slate-200`}>
            حامل القنبلة يمررها بكتابة رقم لاعب · {(players || []).length} مشارك
          </p>
        </div>
      )}

      {phase === 'STARTING' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span key={countdownStartSec} className="text-[9rem] font-black text-transparent bg-clip-text bg-gradient-to-b from-yellow-200 to-red-500 drop-shadow-[0_0_40px_rgba(239,68,68,0.9)] animate-in zoom-in-50 duration-300">{countdownStartSec}</span>
        </div>
      )}

      {inRound && currentHolder && (
        <div className="absolute bottom-4 inset-x-3 flex flex-col items-center gap-2 pointer-events-none">
          {transferringNotice && (
            <div className={`${panel} px-4 py-1.5 text-sm font-black text-amber-200 animate-in slide-in-from-bottom-2`}>🚀 {transferringNotice.from} ← {transferringNotice.to}</div>
          )}
          {fakeSurviveNotice && (
            <div className="px-5 py-2 rounded-2xl bg-emerald-500/25 border-2 border-emerald-400 text-emerald-200 font-black animate-in zoom-in-95">😏 قنبلة وهمية! نجا {fakeSurviveNotice.displayName}</div>
          )}
          {commandFeedback && !transferringNotice && (
            <div className={`${panel} px-4 py-1 text-xs font-bold ${commandFeedback.isError ? 'text-rose-300' : 'text-cyan-300'}`}>{commandFeedback.text}</div>
          )}
          <div className={`flex items-center gap-4 px-6 py-2 rounded-3xl border-2 ${isDangerTime ? 'bg-red-600/85 border-red-300 animate-pulse' : 'bg-black/70 border-red-500/60'}`}>
            <span className="font-mono font-black text-4xl sm:text-5xl tracking-wider tabular-nums">{formattedTime}</span>
            <span className="text-sm font-black text-slate-200 leading-tight">القنبلة مع<br /><b className="text-yellow-300 text-lg">{currentHolder.displayName}</b></span>
          </div>
        </div>
      )}

      {phase === 'EXPLOSION' && lastEliminatedPlayer && (
        <div className="absolute inset-x-0 bottom-6 flex flex-col items-center gap-1 text-center pointer-events-none animate-in zoom-in-90 duration-200">
          <h2 className="text-4xl sm:text-6xl font-black text-rose-500 drop-shadow-[0_0_35px_rgba(244,63,94,0.9)]">💥 انفجرت!</h2>
          <p className={`${panel} px-5 py-1.5 text-xl font-black text-yellow-300`}>خرج {lastEliminatedPlayer.displayName} · باقي {alivePlayers.length}</p>
        </div>
      )}

      {phase === 'GAME_OVER' && winner && (
        <div className="absolute inset-0 flex items-center justify-center p-4">
          <div className="w-full max-w-md flex flex-col items-center text-center gap-4 p-7 rounded-3xl bg-[#0c0e1f]/90 border-2 border-amber-400 shadow-[0_0_80px_rgba(245,158,11,0.35)] animate-in zoom-in-95">
            <div className="relative w-28 h-28 rounded-full border-4 border-amber-400 overflow-hidden bg-slate-800 grid place-items-center text-4xl font-black">
              {winner.displayName.charAt(0)}
              <img src={winner.avatarUrl} alt="" className="absolute inset-0 w-full h-full object-cover" onError={e => (e.currentTarget.style.display = 'none')} />
            </div>
            <span className="text-3xl absolute -mt-2">👑</span>
            <p className="text-amber-300 text-xs font-black tracking-widest mt-3">آخر الناجين</p>
            <h2 className="text-4xl font-black text-white truncate max-w-full">{winner.displayName}</h2>
            <div className="grid grid-cols-3 gap-2 w-full text-xs font-bold">
              {[['الجولات', winner.statistics.roundsSurvived], ['التمريرات', winner.statistics.bombTransfers], ['الاستلام', winner.statistics.bombsReceived]].map(([k, v]) => (
                <div key={k as string} className="p-2 rounded-xl bg-white/5 border border-white/10"><div className="text-slate-400">{k}</div><div className="text-xl font-black text-amber-300">{v}</div></div>
              ))}
            </div>
            <button onClick={handleResetGame} className="px-8 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-400 text-black font-black hover:scale-105 transition">لعبة جديدة 🔄</button>
          </div>
        </div>
      )}

      {phase === 'LOBBY' && (
        <div className="absolute bottom-4 inset-x-3 flex justify-center gap-2">
          <button onClick={handleStartGame} className="h-12 px-7 rounded-2xl bg-gradient-to-r from-red-600 to-amber-500 text-white font-black text-lg shadow-[0_0_30px_rgba(239,68,68,0.5)] flex items-center gap-2 hover:scale-105 transition">
            <Play className="w-5 h-5 fill-current" /> ابدأ
          </button>
          <button onClick={() => handleAddMockPlayers(5)} className={`${panel} h-12 px-4 text-sm font-black flex items-center gap-2 hover:bg-white/10`}>
            <UserPlus className="w-4 h-4 text-cyan-400" /> تجربة
          </button>
        </div>
      )}

      {/* ── 4. HOST CONTROL DRAWER ── */}
      {showHostPanel && (
        <div className="fixed inset-y-0 right-0 z-50 w-80 sm:w-96 bg-[#0E101D] border-l border-white/15 p-6 shadow-2xl flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-300">
          <div className="space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Settings className="w-5 h-5 text-amber-400" />
                <h3 className="text-base font-black text-white">لوحة تحكم المضيف</h3>
              </div>
              <button
                onClick={() => setShowHostPanel(false)}
                className="text-slate-400 hover:text-white transition"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Actions */}
            <div className="space-y-2">
              <label className="text-xs font-mono text-slate-400 font-bold uppercase">إجراءات الجولة</label>
              <div className="grid grid-cols-2 gap-2">
                {phase === 'LOBBY' ? (
                  <button
                    onClick={handleStartGame}
                    className="col-span-2 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>بدء اللعبة</span>
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => setIsPaused(!isPaused)}
                      className="py-2 rounded-xl bg-white/10 border border-white/15 text-slate-200 font-bold text-xs flex items-center justify-center gap-1"
                    >
                      {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                      <span>{isPaused ? 'استئناف' : 'إيقاف مؤقت'}</span>
                    </button>
                    <button
                      onClick={handleResetGame}
                      className="py-2 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 font-bold text-xs flex items-center justify-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>إعادة ضبط</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Difficulty Preset */}
            <div className="space-y-2">
              <label className="text-xs font-mono text-slate-400 font-bold uppercase">مستوى الصعوبة</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['EASY', 'NORMAL', 'HARD', 'CHAOS'] as BombDifficultyPreset[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => setConfig(prev => ({ ...prev, difficultyPreset: p }))}
                    className={`py-2 rounded-xl text-xs font-mono font-bold border transition ${
                      config.difficultyPreset === p
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {/* Fake Bomb Chance Slider */}
            <div className="space-y-2">
              <div className="flex justify-between text-xs font-mono">
                <span className="text-slate-400 font-bold">نسبة القنبلة الوهمية (Fake Bomb)</span>
                <span className="text-amber-300 font-black">{Math.round(config.fakeBombChance * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="0.30"
                step="0.05"
                value={config.fakeBombChance}
                onChange={(e) => setConfig(prev => ({ ...prev, fakeBombChance: parseFloat(e.target.value) }))}
                className="w-full accent-amber-500"
              />
            </div>

            {/* Mock Players Generator */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <label className="text-xs font-mono text-slate-400 font-bold uppercase">توليد مشاركين تجريبيين</label>
              <div className="flex gap-2">
                <button
                  onClick={() => handleAddMockPlayers(5)}
                  className="flex-1 py-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-bold text-xs hover:bg-cyan-500/25 transition"
                >
                  +5 مشاركين
                </button>
                <button
                  onClick={() => handleAddMockPlayers(10)}
                  className="flex-1 py-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-bold text-xs hover:bg-cyan-500/25 transition"
                >
                  +10 مشاركين
                </button>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-white/10 text-center">
            <p className="text-[11px] font-mono text-slate-500">RecruitOS • Interactive Game Engine v2.5</p>
          </div>
        </div>
      )}

    </div>
  );
};
