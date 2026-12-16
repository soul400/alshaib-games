/** Race rules, independent of React and drawing. All timings are in seconds. */

export const MAX_HORSES = 12;
export const TRACK_METERS = 1200;
export const LOBBY_SECONDS = 30;
export const PODIUM_SECONDS = 12;
const COUNTDOWN_SECONDS = 3.2;

export const COLORS = ['#ff4d4f', '#2f80ff', '#22c55e', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#eab308', '#6366f1', '#f97316', '#84cc16', '#06b6d4'];

export type Phase = 'LOBBY' | 'COUNTDOWN' | 'RACING' | 'PODIUM';

export interface Horse {
  id: string; // TikTok user id
  username: string;
  name: string;
  avatarUrl: string;
  number: number;
  color: string;
  x: number; // metres
  speed: number;
  pace: number; // personal cruising speed
  energy: number; // 0..100, filled by likes and cheers
  boost: number; // seconds left
  giftLeft: number; // seconds of gift speed left
  giftMult: number; // speed multiplier from the gift, grows with its value
  sprintUsed: boolean;
  step: number; // gallop animation phase
  finishedAt: number | null;
  isBot: boolean;
}

export interface Viewer {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
}

export interface FeedItem { id: number; text: string }

export interface Race {
  phase: Phase;
  horses: Horse[];
  clock: number; // seconds since the current phase began
  lobbyLeft: number | null; // null until two horses are in
  feed: FeedItem[];
  cheerAt: Map<string, number>;
  leaderId: string | null;
  elapsed: number;
}

export type RaceSound = 'join' | 'tick' | 'start' | 'turbo' | 'overtake' | 'win';

export function createRace(): Race {
  return { phase: 'LOBBY', horses: [], clock: 0, lobbyLeft: null, feed: [], cheerAt: new Map(), leaderId: null, elapsed: 0 };
}

let feedId = 0;
export function announce(race: Race, text: string) {
  race.feed = [{ id: ++feedId, text }, ...race.feed].slice(0, 3);
}

export function join(race: Race, viewer: Viewer, isBot = false): boolean {
  if (race.phase !== 'LOBBY' || race.horses.length >= MAX_HORSES) return false;
  if (!viewer.userId || race.horses.some(h => h.id === viewer.userId)) return false;
  const number = race.horses.length + 1;
  race.horses.push({
    id: viewer.userId,
    username: viewer.username,
    name: viewer.displayName || viewer.username,
    avatarUrl: viewer.avatarUrl,
    number,
    color: COLORS[(number - 1) % COLORS.length],
    x: 0,
    speed: 0,
    pace: 16 + Math.random() * 2,
    energy: 0,
    boost: 0,
    giftLeft: 0,
    giftMult: 1,
    sprintUsed: false,
    step: Math.random() * Math.PI * 2,
    finishedAt: null,
    isBot,
  });
  if (race.horses.length >= 2 && race.lobbyLeft === null) race.lobbyLeft = LOBBY_SECONDS;
  announce(race, `🏇 ${viewer.displayName} دخل بالحصان رقم ${number}`);
  return true;
}

export function start(race: Race): boolean {
  if (race.phase !== 'LOBBY' || race.horses.length < 2) return false;
  race.phase = 'COUNTDOWN';
  race.clock = 0;
  return true;
}

/** Fill a horse's energy bar; a full bar becomes a boost. */
function charge(race: Race, horse: Horse, amount: number): boolean {
  if (race.phase !== 'RACING' || horse.finishedAt !== null) return false;
  horse.energy += amount;
  if (horse.energy < 100) return false;
  horse.energy = 0;
  horse.boost = Math.max(horse.boost, 2.2);
  announce(race, `⚡ طاقة ${horse.name} اكتملت!`);
  return true;
}

/** "اسرع" once per rider; anyone can cheer a horse by typing its number. */
export function chat(race: Race, userId: string, text: string, isSprintWord: boolean): RaceSound | null {
  if (race.phase !== 'RACING') return null;

  const own = race.horses.find(h => h.id === userId);
  if (own && isSprintWord) {
    if (own.sprintUsed || own.finishedAt !== null) return null;
    own.sprintUsed = true;
    own.boost = Math.max(own.boost, 1.8);
    announce(race, `🔥 ${own.name} أطلق السبرنت!`);
    return 'turbo';
  }

  const digits = text.trim().replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  if (!/^\d{1,2}$/.test(digits)) return null;
  const target = race.horses[Number(digits) - 1];
  if (!target) return null;
  // one cheer per viewer every 3 seconds, so spamming does not decide the race
  if (race.elapsed - (race.cheerAt.get(userId) ?? -10) < 3) return null;
  race.cheerAt.set(userId, race.elapsed);
  return charge(race, target, 12) ? 'turbo' : null;
}

export function like(race: Race, userId: string, count: number): RaceSound | null {
  const horse = race.horses.find(h => h.id === userId);
  return horse && charge(race, horse, Math.min(count, 50) * 0.8) ? 'turbo' : null;
}

/** Gift value (coins) → how long and how hard the rider's horse sprints. A rose is a light, one-second push. */
export function giftTier(coins: number): { seconds: number; mult: number } {
  if (coins >= 5000) return { seconds: 6, mult: 3.2 };
  if (coins >= 1000) return { seconds: 4.5, mult: 2.7 };
  if (coins >= 500) return { seconds: 3.5, mult: 2.2 };
  if (coins >= 100) return { seconds: 2.5, mult: 1.8 };
  if (coins >= 10) return { seconds: 1.6, mult: 1.5 };
  return { seconds: 1, mult: 1.25 };
}

/** A gift from a rider boosts their own horse, stronger the more it is worth. Stacking time is capped. */
export function gift(race: Race, userId: string, giftName: string, diamonds: number): RaceSound | null {
  const horse = race.horses.find(h => h.id === userId);
  if (!horse || race.phase !== 'RACING' || horse.finishedAt !== null) return null;
  const { seconds, mult } = giftTier(Math.max(1, diamonds));
  horse.giftLeft = Math.min(8, horse.giftLeft + seconds);
  horse.giftMult = Math.max(horse.giftLeft > seconds ? horse.giftMult : 1, mult);
  horse.boost = Math.max(horse.boost, Math.min(horse.giftLeft, 2.5));
  announce(race, `🎁 ${horse.name} أرسل ${giftName} — ${mult >= 2.2 ? 'دفعة قوية!' : mult >= 1.5 ? 'دفعة!' : 'دفعة خفيفة'}`);
  return 'turbo';
}

export function standings(race: Race): Horse[] {
  return [...race.horses].sort((a, b) => {
    if (a.finishedAt !== null && b.finishedAt !== null) return a.finishedAt - b.finishedAt;
    if (a.finishedAt !== null) return -1;
    if (b.finishedAt !== null) return 1;
    return b.x - a.x;
  });
}

export function step(race: Race, dt: number): RaceSound[] {
  const sounds: RaceSound[] = [];
  race.clock += dt;
  race.elapsed += dt;

  if (race.phase === 'LOBBY' && race.lobbyLeft !== null) {
    race.lobbyLeft -= dt;
    if (race.lobbyLeft <= 0) start(race);
  }

  if (race.phase === 'COUNTDOWN') {
    if (Math.floor(race.clock) !== Math.floor(race.clock - dt) && race.clock < COUNTDOWN_SECONDS) sounds.push('tick');
    if (race.clock >= COUNTDOWN_SECONDS) {
      race.phase = 'RACING';
      race.clock = 0;
      announce(race, '🏁 انطلقوا!');
      sounds.push('start');
    }
  }

  if (race.phase !== 'RACING' && race.phase !== 'PODIUM') return sounds;

  const front = Math.max(0, ...race.horses.map(h => h.x));
  for (const h of race.horses) {
    h.boost = Math.max(0, h.boost - dt);
    h.giftLeft = Math.max(0, h.giftLeft - dt);
    if (h.giftLeft <= 0) h.giftMult = 1;
    else h.boost = Math.max(h.boost, 0.2);
    // trailing horses run a little faster so the finish stays close
    const catchUp = Math.min(2.5, (front - h.x) * 0.045);
    const wobble = Math.sin(race.elapsed * 0.9 + h.number * 2.4) * 1.4 + (Math.random() - 0.5) * 2;
    const target = (h.pace + catchUp + wobble) * Math.max(h.giftMult, h.boost > 0 ? 1.4 : 1) * (h.finishedAt !== null ? 0.45 : 1);
    h.speed += (target - h.speed) * Math.min(1, dt * 3);
    h.x = Math.min(TRACK_METERS + 45, h.x + h.speed * dt);
    h.step += dt * (4 + h.speed * 0.55);
    if (h.finishedAt === null && h.x >= TRACK_METERS) h.finishedAt = race.elapsed - (h.x - TRACK_METERS) / Math.max(1, h.speed);
  }

  if (race.phase === 'RACING') {
    const [leader] = standings(race);
    if (leader.finishedAt !== null) {
      race.phase = 'PODIUM';
      race.clock = 0;
      announce(race, `🏆 ${leader.name} بطل السباق!`);
      sounds.push('win');
    } else if (leader.id !== race.leaderId) {
      if (race.leaderId && race.clock > 4) {
        announce(race, `🔥 ${leader.name} يخطف الصدارة!`);
        sounds.push('overtake');
      }
      race.leaderId = leader.id;
    }
  }
  return sounds;
}
