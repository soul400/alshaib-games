import { 
  ViewerRaceConfig, 
  ViewerRaceQuestion 
} from '@aep/types';
import { convertArabicIndicDigits } from './index';

export const DEFAULT_RACE_CONFIG: ViewerRaceConfig = {
  trackLengthMeters: 600,
  lobbyDurationSeconds: 0, // Manual start mode by default
  manualStart: true,
  countdownDurationSeconds: 3,
  maxRacers: 24,
  chatBoostEnabled: true,
  comebackMechanicEnabled: true,
  soundEnabled: true,
  cameraMode: 'smart_cinematic'
};


/**
 * Checks whether a chat comment represents an entry to the race.
 * Accepts: "العب", "1", "شارك", "سباق", "ادخل", "يلا", "join", "play", "race", "حياك"
 */
export function isRaceJoinComment(commentText: string): boolean {
  if (!commentText || typeof commentText !== 'string') return false;

  const clean = convertArabicIndicDigits(commentText.trim())
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\w\s\u0600-\u06FF]/gi, '');

  if (/^(العب|1|شارك|سباق|ادخل|يلا|انا|سجل|تم|join|play|race|go)$/.test(clean)) {
    return true;
  }

  // Also match comments starting with explicit entry words
  if (/^(العب|شارك|ادخل|سجلني)\b/.test(clean)) {
    return true;
  }

  return false;
}

/**
 * Checks whether a chat comment is a live cheer/boost for racers.
 * Viewers typing: "اسرع", "سبرنت", "شد", "دوس", "turbo", "boost", "شعللها"
 */
export function isRaceBoostComment(commentText: string): boolean {
  if (!commentText || typeof commentText !== 'string') return false;

  const clean = convertArabicIndicDigits(commentText.trim())
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\w\s\u0600-\u06FF]/gi, '');

  return /^(اسرع|سبرنت|شد|دوس|توربو|بوست|شعللها|turbo|boost|faster|speed)$/.test(clean);
}

/**
 * Creates default Viewer Race question metadata
 */
export function generateViewerRaceQuestion(): ViewerRaceQuestion {
  return {
    id: `race-q-${Date.now()}`,
    engineType: 'viewer-race',
    title: 'سباق المشاهدين الكبير — AL-SHAIB Viewer Race',
    category: 'سباق وتحدي جماهيري',
    difficulty: 'medium',
    points: 500,
    timeLimitSeconds: 20,
    acceptableAnswers: ['العب', '1', 'شارك', 'سباق'],
    config: { ...DEFAULT_RACE_CONFIG }
  };
}
