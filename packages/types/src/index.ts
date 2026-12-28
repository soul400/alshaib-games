export type EngineType =
  | 'quiz'
  | 'alphabet'
  
  
  
  | 'mixed-words'
  
  | 'character'
  | 'what-do-they-say'
  | 'who-am-i'
  | 'hunter-roulette'
  | 'mystery-roulette'
  | 'musical-chairs'
  | 'the-vault'
  | 'bomb-pass'
  | 'arena'
  
  
  | 'capitals'
  
  
  | 'viewer-race';

export type ImageTransformStyle =
  | 'normal'
  | 'cartoon'
  | 'pixel'
  | 'blur'
  | 'sketch'
  | 'mosaic'
  | 'black-shadow'
  | 'half-image'
  | 'comic-style'
  | 'caricature';

export type SoundEffectType =
  | 'round_start'
  | 'countdown_tick'
  | 'time_up'
  | 'correct_answer'
  | 'wrong_answer'
  | 'winner_announcement'
  | 'score_update'
  | 'round_transition'
  | 'reveal_question'
  | 'box_open'
  | 'wheel_spin'
  | 'show_end'
  | 'lock_click'
  | 'lock_clack'
  | 'security_alarm'
  | 'lockdown'
  | 'pin_error'
  | 'vault_open'
  | 'digit_reveal'
  | 'bonus_reveal'
  | 'gear_rotate'
  | 'bomb_tick'
  | 'bomb_danger_tick'
  | 'bomb_transfer'
  | 'bomb_impact'
  | 'bomb_explosion'
  | 'bomb_fake_click'
  | 'shield_protect'
  | 'freeze_tick'
  | 'slot_tick'
  | 'card_flip'
  | 'card_match'
  | 'card_miss'
  | 'round_complete'
  | 'doll_turn'
  | 'danger_reveal'
  | 'elimination_laser'
  | 'race_horn'
  | 'horse_gallop'
  | 'race_turbo'
  | 'overtake_swoosh'
  | 'photo_finish';

export type VisualEffectType =
  | 'confetti'
  | 'fireworks'
  | 'sparkles'
  | 'glow'
  | 'spotlight'
  | 'card_flip_3d'
  | 'winner_card';

export interface BaseQuestion {
  id: string;
  engineType: EngineType;
  title: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  points: number;
  timeLimitSeconds: number;
  acceptableAnswers: string[];
  hint?: string;
  tags?: string[];
}

export interface QuizQuestion extends BaseQuestion {
  engineType: 'quiz';
  options?: string[];
  isMultipleChoice: boolean;
}

export interface AlphabetTile {
  letter: string;
  question: BaseQuestion;
  isAnswered: boolean;
  answeredBy?: string;
}

export interface MixedWordsQuestion extends BaseQuestion {
  engineType: 'mixed-words';
  originalWord: string;
  scrambledLetters: string[];
}

export interface CharacterQuestion extends BaseQuestion {
  engineType: 'character';
  characterName: string;
  imageUrl: string;
  transformStyle: ImageTransformStyle;
}

export interface AlphabetQuestion extends BaseQuestion {
  engineType: 'alphabet';
  letter?: string;
}

export type HunterGamePhase =
  | 'IDLE'                 // Initial state before registration starts
  | 'REGISTERING'          // Comments with 'العب' are registered dynamically
  | 'LOCKED'               // Registration closed & immutable participant list
  | 'SPINNING'             // Wheel animation spinning
  | 'WINNER_REVEALED'      // Selected Shooter revealed (5s banner)
  | 'TARGET_SELECTION'     // Shooter picks target in chat (30s countdown)
  | 'HUNTER_SCENE'         // Shotgun animation (Loaded vs Empty)
  | 'SURVIVED'             // Target survived
  | 'ELIMINATED'           // Target eliminated
  | 'REVIVED'              // Player revived from elimination gate
  | 'GAME_OVER';           // Only 1 survivor left (Winner!)

export interface HunterRouletteParticipant {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  isAlive: boolean;
  registeredAt: number;
}

export interface HunterRouletteQuestion extends BaseQuestion {
  engineType: 'hunter-roulette';
  phase: HunterGamePhase;
  participants: HunterRouletteParticipant[];
  currentShooter?: HunterRouletteParticipant;
  currentTarget?: HunterRouletteParticipant;
  isLoadedShot?: boolean;
  roundNumber: number;
  winner?: HunterRouletteParticipant;
}

export type MysteryRouletteGamePhase =
  | 'IDLE'
  | 'REGISTRATION'
  | 'READY'
  | 'SPINNING'
  | 'HUNTER_SELECTED'
  | 'CARD_SELECTION'
  | 'FLIPPING_CARD'
  | 'REVEALED_VICTIM'
  | 'NEXT_ROUND'
  | 'WINNER';

export interface MysteryRoulettePlayer {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  status: 'ACTIVE' | 'ELIMINATED' | 'HUNTER' | 'WINNER';
  joinedAt: number;
  eliminatedInRound?: number;
}

export interface MysteryRouletteCard {
  id: string;
  cardNumber: number;
  player: MysteryRoulettePlayer;
  isFlipped: boolean;
  isEliminated: boolean;
}

export interface MysteryRouletteQuestion extends BaseQuestion {
  engineType: 'mystery-roulette';
  phase?: MysteryRouletteGamePhase;
  roundNumber?: number;
}

export type VaultGamePhase =
  | 'IDLE'                   // Ready state before registration
  | 'REGISTRATION'           // Accepting "العب" in comments
  | 'REGISTRATION_LOCKED'    // Registration closed
  | 'INTRO'                  // Cinematic brief
  | 'PUZZLE_ACTIVE'          // Active digit puzzle solving
  | 'DIGIT_REVEALED'         // Solver spotlight & lock open
  | 'FINAL_CODE'             // All digits known - sprint for full PIN
  | 'LOCKDOWN'               // Security lockdown on spam
  | 'VAULT_OPENING'          // Cinematic unlock sequence
  | 'WINNER_REVEAL'          // Winner spotlight
  | 'BONUS_VAULT'            // 3 mini-vaults A, B, C choice
  | 'GAME_COMPLETE'          // Summary & replay
  | 'TIMEOUT'
  | 'GAME_PAUSED'
  | 'GAME_CANCELLED';

export type VaultSecurityLevel = 'NORMAL' | 'WARNING' | 'ALERT' | 'CRITICAL' | 'LOCKDOWN';

export interface VaultParticipant {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  registeredAt: number;
  solvedPuzzlesCount: number;
}

export type VaultPuzzleType =
  | 'math'
  | 'sequence'
  | 'pattern'
  | 'visual_count'
  | 'logic'
  | 'clue'
  | 'visual_equation'
  | 'crack_code'
  | 'math_riddle'
  | 'matrix_math';

export interface VaultEquationRow {
  items: string[];
  operators: ('+' | '-' | '×' | '÷')[];
  result: number | string;
}

export interface VaultCrackClue {
  code: string[];
  verdict: string;
  status: 'CORRECT_PLACE' | 'WRONG_PLACE' | 'ALL_WRONG';
}

export interface VaultPuzzle {
  id: string;
  stageNumber: number;
  targetDigitIndex: number;
  type: VaultPuzzleType;
  title: string;
  question: string;
  visualData?: {
    grid?: string[][];
    sequence?: (number | string)[];
    clues?: string[];
    formula?: string;
    symbol?: string;
    equationRows?: VaultEquationRow[];
    crackClues?: VaultCrackClue[];
    matrixNumbers?: { top: number; left: number; right: number; center: number | string };
  };
  correctAnswer: string;
  hints: string[];
  timeLimitSeconds: number;
  solvedBy?: {
    userId: string;
    username: string;
    displayName: string;
    avatarUrl: string;
    timestamp: number;
  };
}

export interface VaultConfig {
  vaultName: string;
  pinLength: number;
  difficulty: 'easy' | 'medium' | 'hard' | 'impossible';
  totalGameDurationSeconds: number;
  puzzleTimeLimitSeconds: number;
  hintsEnabled: boolean;
  bonusVaultEnabled: boolean;
  lockdownDurationSeconds: number;
  maxFailedAttemptsBeforeLockdown: number;
}

export type BonusVaultPrize = 'GRAND_PRIZE' | 'MYSTERY_BOX' | 'EMPTY_VAULT';

export interface VaultQuestion extends BaseQuestion {
  engineType: 'the-vault';
  phase: VaultGamePhase;
  securityLevel: VaultSecurityLevel;
  pinLength: number;
  revealedDigits: (string | null)[];
  currentStageIndex: number;
  puzzles: VaultPuzzle[];
  participants: VaultParticipant[];
  failedPinAttemptsCount: number;
  winner?: {
    participant: VaultParticipant;
    submittedPin: string;
    timestamp: number;
  };
  bonusPrizeChosen?: {
    choice: 'A' | 'B' | 'C';
    prize: BonusVaultPrize;
    prizeLabel: string;
  };
}

// ══════════════════════════════════════════════════════════════
// 🪑 MUSICAL CHAIRS — LIVE INTERACTIVE GAME TYPES
// ══════════════════════════════════════════════════════════════

export type MusicalChairsPlayerStatus = 'ACTIVE' | 'SEATED' | 'ELIMINATED' | 'WINNER';

export type MusicalChairsGamePhase =
  | 'IDLE'
  | 'REGISTRATION'
  | 'READY'
  | 'COUNTDOWN'
  | 'MUSIC_PLAYING'
  | 'MUSIC_STOPPED'
  | 'SEAT_CLAIMING'
  | 'SEATS_LOCKED'
  | 'ELIMINATION'
  | 'NEXT_ROUND'
  | 'FINAL_ROUND'
  | 'WINNER'
  | 'PAUSED';

export interface MusicalChairsPlayer {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  joinedAt: number;
  status: MusicalChairsPlayerStatus;
  currentSeatNumber?: number;
  claimedAt?: number;
  eliminationRound?: number;
  eliminatedAt?: number;
  seatsClaimedCount?: number;
}

export interface MusicalChairsSeat {
  seatId: string;
  seatNumber: number; // 2-digit number (10 to 99)
  status: 'AVAILABLE' | 'CLAIMED' | 'LOCKED';
  playerId?: string;
  player?: MusicalChairsPlayer;
  claimedAt?: number;
}

export interface MusicalChairsClaimLog {
  id: string;
  roundNumber: number;
  playerId: string;
  playerName: string;
  avatarUrl?: string;
  seatNumber: number;
  commentText: string;
  receivedAt: number;
  result: 'CLAIMED' | 'REJECTED_TAKEN' | 'REJECTED_INVALID' | 'REJECTED_ALREADY_SEATED' | 'REJECTED_DURING_MUSIC';
}

export interface MusicalChairsQuestion extends BaseQuestion {
  engineType: 'musical-chairs' | 'the-vault';
  musicDurationSeconds?: number;
  musicTrack?: string;
}

// ══════════════════════════════════════════════════════════════
// 🧨 BOMB PASS — LIVE GAME TYPES
// ══════════════════════════════════════════════════════════════

export type BombPlayerStatus =
  | 'WAITING'
  | 'ALIVE'
  | 'HOLDING_BOMB'
  | 'PROTECTED'
  | 'ELIMINATED'
  | 'WINNER';

export type BombPowerUpType = 'SHIELD' | 'SWAP' | 'FREEZE' | 'DOUBLE_BOMB';

export interface BombPowerUp {
  id: string;
  type: BombPowerUpType;
  name: string;
  icon: string;
  description: string;
  charges: number;
}

export interface BombPlayerStats {
  gamesPlayed: number;
  gamesWon: number;
  roundsSurvived: number;
  bombTransfers: number;
  bombsReceived: number;
  eliminations: number;
  shieldsUsed: number;
  swapsUsed: number;
  freezesUsed: number;
}

export interface BombPlayer {
  id: string;
  playerId: string;
  tiktokUserId: string;
  tiktokUsername: string; // Used internally only, never shown in UI
  displayName: string;    // The ONLY name displayed in UI
  avatarUrl: string;
  status: BombPlayerStatus;
  joinedAt: number;
  eliminatedAt?: number;
  powerUps: BombPowerUp[];
  statistics: BombPlayerStats;
  isDisconnected?: boolean;
}

export type BombPassPhase =
  | 'LOBBY'
  | 'STARTING'
  | 'ROUND_ACTIVE'
  | 'ROUND_TRANSITION'
  | 'BOMB_TRANSFERRING'
  | 'EXPLOSION'
  | 'SURVIVAL'
  | 'GAME_OVER';

export type BombType = 'REAL' | 'FAKE';

export type BombDifficultyPreset = 'EASY' | 'NORMAL' | 'HARD' | 'CHAOS';

export interface BombInstance {
  bombId: string;
  holderId: string;
  startedAt: number;
  expiresAt: number;
  durationSeconds: number;
  visibleDurationSeconds?: number;
  visibleExpiresAt?: number;
  type: BombType;
  isFrozen: boolean;
  frozenAt?: number;
  frozenRemainingMs?: number;
  holderReceivedAt?: number;
}

export interface BombConfig {
  playersLimit: number;
  minBombTime: number;
  maxBombTime: number;
  fakeBombChance: number; // 0.0 to 1.0 (e.g. 0.15 = 15%)
  powerUpsEnabled: boolean;
  chaosEventsEnabled: boolean;
  doubleBombEnabled: boolean;
  difficultyPreset: BombDifficultyPreset;
  disconnectGracePeriodSec: number;
}

export interface BombPassQuestion extends BaseQuestion {
  engineType: 'bomb-pass';
  phase: BombPassPhase;
  currentRound: number;
  players: BombPlayer[];
  activeBombs: BombInstance[];
  config: BombConfig;
  winner?: BombPlayer;
}

export interface ArenaQuestion extends BaseQuestion {
  engineType: 'arena';
}

// ════════════════════════════════════════════════════════════════════
// 🧠 وش يقولون؟ — WHAT DO THEY SAY? INTERFACES
// ════════════════════════════════════════════════════════════════════

export interface WhatDoTheySayRevealer {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  revealedAt: number;
  team?: 'RED' | 'BLUE';
}

export interface WhatDoTheySayAnswer {
  rank: number;              // 1 to 10
  title: string;             // e.g. "الجوال"
  emoji?: string;            // e.g. "📱"
  points: number;            // e.g. 45
  aliases: string[];         // e.g. ["جوال", "تلفون", "الهاتف", "الموبايل", "ايفون"]
  isRevealed: boolean;
  revealedBy?: WhatDoTheySayRevealer;
}

export interface WhoAmIQuestion extends BaseQuestion {
  engineType: 'who-am-i';
  personName: string;
  emoji?: string;
  imageUrl?: string;
  /** Hints from vague to specific; a new one appears every hintIntervalSeconds. */
  hints: string[];
  hintIntervalSeconds: number;
}

export type WhatDoTheySayMode = 'SOLO' | 'TEAM';
export type WhatDoTheySayPhase = 'INTRO' | 'PLAYING' | 'ROUND_SUMMARY' | 'GAME_OVER';

export interface WhatDoTheySayQuestion extends BaseQuestion {
  engineType: 'what-do-they-say';
  totalScore: number;       // Always 200
  answers: WhatDoTheySayAnswer[]; // Exactly 10 answers
  mode?: WhatDoTheySayMode;
  phase?: WhatDoTheySayPhase;
  redTeamScore?: number;
  blueTeamScore?: number;
}

export interface CapitalsQuestion extends BaseQuestion {
  engineType: 'capitals';
  countryName: string;
  flagUrl?: string;
  continent?: string;
  capitals: string[];
  notes?: string;
}

export type AnyQuestion =
  | QuizQuestion
  | AlphabetQuestion
  
  
  
  | MixedWordsQuestion
  
  | CharacterQuestion
  | WhatDoTheySayQuestion
  | WhoAmIQuestion
  | HunterRouletteQuestion
  | MysteryRouletteQuestion
  | VaultQuestion
  | BombPassQuestion
  | ArenaQuestion
  
  
  | CapitalsQuestion
  
  
  | ViewerRaceQuestion;


export interface GameRound {
  id: string;
  title: string;
  engineType: EngineType;
  questionsCount?: number;
  questions: AnyQuestion[];
  alphabetTiles?: AlphabetTile[];
  timeLimitPerQuestionSeconds: number;
  pointsPerQuestion: number;
  backgroundMusic?: string;
  roundOrder: number;
  customConfig?: Record<string, any>;
}

export interface ShowTheme {
  primaryColor: string;
  accentColor: string;
  darkBg: string;
  glassmorphism: boolean;
  fontFamily: string;
  logoUrl?: string;
}

export interface EntertainmentShow {
  id: string;
  title: string;
  description: string;
  coverImageUrl?: string;
  theme: ShowTheme;
  rounds: GameRound[];
  soundtrackUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlayerScore {
  id: string;
  userId?: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  score: number;
  correctAnswersCount: number;
  rank: number;
  badge?: string;
  lastCorrectAnswer?: string;
}

export interface TikTokLiveComment {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  comment: string;
  timestamp: number;
}

export interface WinnerAnnouncement {
  player: PlayerScore;
  questionTitle: string;
  correctAnswer: string;
  pointsEarned: number;
  timestamp: number;
}

export interface HostControlState {
  currentShowId: string | null;
  currentRoundIndex: number;
  currentQuestionIndex: number;
  isPlaying: boolean;
  isTimerRunning: boolean;
  timeRemainingSeconds: number;
  isAnswerRevealed: boolean;
  activeOverlay: 'none' | 'leaderboard' | 'winner' | 'alphabet-grid' | 'show-intro' | 'show-outro';
  backgroundMusicPlaying: boolean;
  volume: number;
  currentWinner: WinnerAnnouncement | null;
}

export interface ImportReport {
  totalRows: number;
  importedCount: number;
  skippedCount: number;
  duplicatesRemoved: number;
  cleanedErrors: string[];
  importTimestamp: string;
}

export interface PlayerAnswer {
  categoryId: string;
  categoryName: string;
  raw: string;
  normalized: string;
  submittedAt: number;
  status: 'pending' | 'valid' | 'duplicate' | 'invalid' | 'unknown';
  score: number;
  duplicateCount?: number;
}

// ══════════════════════════════════════════════════════════════
// 🏇 VIEWER RACE (AL-SHAIB VIEWER RACE GRAND PRIX)
// ══════════════════════════════════════════════════════════════

export type ViewerRacePhase =
  | 'LOBBY'             // مرحلة انتظار وانضمام المشاهدين عبر الشات («العب» أو «1»)
  | 'COUNTDOWN'         // العد التنازلي الدرامي (3, 2, 1, انطلق!)
  | 'RACING'            // السباق نشط والمتسابقون يجرون مع مؤثرات التوربو والعثرات
  | 'FINAL_STRETCH'     // الأمتار الأخيرة، حماس عالي وتركيز الكاميرا على الصدارة
  | 'FINISH'            // وصول أول متسابق لخط النهاية وحسم النتيجة
  | 'WINNER'            // تتويج البطل، زووم سينمائي، واحتفال الكونفيتي ولوحة الصدارة
  | 'COOLDOWN';         // استراحة واستعداد للجولة التالية

export interface ViewerRacer {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  lane: number;
  color: string;
  progress: number;       // 0 to 100 (percentage of track completed)
  distanceMeters: number; // in meters (e.g. 0 to 1000)
  speed: number;          // current instant speed (pixels/meters per sec)
  baseSpeed: number;      // regular cruising speed
  boostTimer: number;     // seconds of active boost remaining
  boostUsed?: boolean;    // true if already used their one-time "اسرع" boost in this race
  likesCount?: number;    // real-time tap/like count contributed by this racer
  stumbleTimer: number;   // seconds of stumble/obstacle remaining
  rank: number;           // current 1-based rank in race
  finishTime?: number;    // timestamp of crossing finish line
  finishedRank?: number;  // final 1st, 2nd, 3rd, etc.
  isBot?: boolean;
  cheerCount: number;     // number of live chat cheers received during race
  joinedAt: number;
}

export interface ViewerRaceConfig {
  trackLengthMeters: number;       // e.g. 500 or 1000 meters
  lobbyDurationSeconds: number;    // e.g. 15 or 20 seconds (or 0 for manual start)
  manualStart?: boolean;           // true if host manually presses start
  countdownDurationSeconds: number;// e.g. 3 or 5 seconds
  maxRacers: number;               // maximum racers per round (default 24 or 32)
  chatBoostEnabled: boolean;       // allow viewers to speed up by cheering
  comebackMechanicEnabled: boolean;// allow trailers to catch up with burst
  soundEnabled: boolean;
  cameraMode: 'smart_cinematic' | 'leader_follow' | 'wide_track' | 'photo_finish';
}

export interface ViewerRaceQuestion extends BaseQuestion {
  engineType: 'viewer-race';
  config: ViewerRaceConfig;
}

// ══════════════════════════════════════════════════════════════
// 📡 AEP TIKTOK LIVE GATEWAY & REAL-TIME EVENT BUS INTERFACES
// ══════════════════════════════════════════════════════════════

export type TikTokConnectionState =
  | 'IDLE'
  | 'RESOLVING_ROOM'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'STREAMING'
  | 'DEGRADED'
  | 'RECONNECTING'
  | 'BACKOFF'
  | 'DISCONNECTING'
  | 'DISCONNECTED'
  | 'FAILED';

export type AEPEventType =
  | 'chat'
  | 'gift'
  | 'like'
  | 'follow'
  | 'share'
  | 'viewer_update'
  | 'room_update'
  | 'connection_state'
  | 'error'
  | 'ping';

export interface AEPRealtimeEvent<T = any> {
  id: string;
  seq: number;
  type: AEPEventType;
  timestamp: number;
  payload: T;
  broadcasterUsername: string;
  roomId?: string;
}

export interface AEPChatPayload {
  userId: string;
  uniqueId: string;
  nickname: string;
  comment: string;
  normalizedComment: string;
  avatarUrl: string;
  isModerator?: boolean;
  isSubscriber?: boolean;
  followRole?: number;
  userBadges?: string[];
  timestamp: number;
}

export interface AEPGiftPayload {
  userId: string;
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
  giftId: number | string;
  giftName: string;
  giftPictureUrl?: string;
  diamondCount: number;
  repeatCount: number;
  comboCount?: number;
  totalDiamonds: number;
  timestamp: number;
}

export interface AEPLikePayload {
  userId: string;
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
  likeCount: number;
  totalLikes: number;
  timestamp: number;
}

export interface AEPFollowPayload {
  userId: string;
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
  timestamp: number;
}

export interface AEPSharePayload {
  userId: string;
  uniqueId: string;
  nickname: string;
  avatarUrl: string;
  timestamp: number;
}

export interface AEPViewerUpdatePayload {
  viewerCount: number;
  timestamp: number;
}

export interface AEPRoomUpdatePayload {
  roomId: string;
  title: string;
  broadcasterUsername: string;
  viewerCount: number;
  totalLikes: number;
  isLive: boolean;
  coverUrl?: string;
  timestamp: number;
}

export interface AEPConnectionStatePayload {
  previousState: TikTokConnectionState;
  currentState: TikTokConnectionState;
  broadcasterUsername: string;
  roomId?: string;
  attempt: number;
  message: string;
  timestamp: number;
}

export interface AEPGatewayHealthMetrics {
  status: TikTokConnectionState;
  broadcasterUsername: string;
  roomId?: string;
  isOnline: boolean;
  uptimeSeconds: number;
  reconnectAttempts: number;
  totalEventsReceived: number;
  totalEventsEmitted: number;
  eventsPerSecond: number;
  activeSubscribers: number;
  lastEventTimestamp: number;
  lastEventAgeMs: number;
  stalenessWarning: boolean;
  bufferSize: number;
  dedupCacheSize: number;
  memoryUsageMb: number;
  startedAt: number;
}




