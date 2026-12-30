import { MIXED_WORDS_BANK } from './mixed-words-bank';
import { AnyQuestion, BaseQuestion, EngineType, ImportReport } from '@aep/types';
import { 
  normalizeAnswer, 
  generateVaultQuestion, 
  generateBombPassQuestion, 
  generateMusicalChairsQuestion,
  generateViewerRaceQuestion
} from '@aep/game-engines';
import { WORLD_FLAGS_QUESTIONS } from './flags-data';
import { ALPHABET_QUESTION_BANK, AlphabetBankQuestion } from './alphabet-data';
import { WHO_AM_I_BANK } from './who-am-i-data';
import { WHAT_DO_THEY_SAY_BANK as WDTS_BASE, generateWhatDoTheySayQuestion } from './what-do-they-say-data';
import { WHAT_DO_THEY_SAY_MORE } from './what-do-they-say-more';

const WHAT_DO_THEY_SAY_BANK = [...WDTS_BASE, ...WHAT_DO_THEY_SAY_MORE];
import { CAPITALS_DATA, generateCapitalsQuestion, generateCapitalsRoundQuestions, isCapitalAnswerCorrect, normalizeCapitalAnswer } from './capitals-data';

export { 
  generateBombPassQuestion, 
  generateWhatDoTheySayQuestion, 
  generateMusicalChairsQuestion, 
  generateVaultQuestion,
  generateCapitalsQuestion,
  generateCapitalsRoundQuestions,
  generateViewerRaceQuestion,
  isCapitalAnswerCorrect,
  normalizeCapitalAnswer,
};

export { WHO_AM_I_BANK };
export { ALPHABET_QUESTION_BANK, WHAT_DO_THEY_SAY_BANK, CAPITALS_DATA };
export type { AlphabetBankQuestion };

export interface GameEngineSectionInfo {
  id: EngineType;
  title: string;
  titleEn: string;
  description: string;
  icon: string;
  category: string;
  questionsCount: number;
  avgPoints: number;
  recommendedDifficulty: 'easy' | 'medium' | 'hard';
  badgeColor: string;
}

/**
 * Detailed Metadata for the Game Engine Sections
 */
export const GAME_ENGINE_SECTIONS: GameEngineSectionInfo[] = [
  {
    id: 'viewer-race',
    title: 'سباق المشاهدين 🏇',
    titleEn: 'AL-SHAIB Viewer Race Grand Prix',
    description: 'سباق خيول جماهيري ملحمي للبث المباشر يدخل فيه المشاهدون بالتعليقات، مع كاميرا مخرج ذكية، مؤثرات توربو وفيزياء تنافسية!',
    icon: 'Trophy',
    category: 'سباق وأكشن',
    questionsCount: 1,
    avgPoints: 500,
    recommendedDifficulty: 'medium',
    badgeColor: 'from-amber-500 via-orange-600 to-rose-600'
  },
  {
    id: 'capitals',
    title: 'تحدي عواصم العالم 🏛️',
    titleEn: 'World Capitals Challenge',
    description: 'تحدي معرفة عواصم دول العالم الكبرى والعربية مع دعم العواصم المتعددة والتعرف الذكي.',
    icon: 'Landmark',
    category: 'عواصم وجغرافيا',
    questionsCount: CAPITALS_DATA.length,
    avgPoints: 100,
    recommendedDifficulty: 'easy',
    badgeColor: 'from-amber-500 to-yellow-400'
  },
  {
    id: 'quiz',
    title: 'المسابقات الثقافية العامة',
    titleEn: 'Trivia Quiz Engine',
    description: 'أسئلة ثقافية وعلمية متنوعة مع دعم الاختيار من متعدد والإجابات المباشرة السريعة.',
    icon: 'BrainCircuit',
    category: 'ثقافة وعلوم',
    questionsCount: 0,
    avgPoints: 100,
    recommendedDifficulty: 'easy',
    badgeColor: 'from-blue-600 to-cyan-500'
  },
  {
    id: 'character',
    title: 'أعلام دول العالم 🏳️',
    titleEn: 'World Flags Challenge',
    description: 'تعرّف على أعلام جميع دول العالم! اكتب اسم الدولة بالعربي في الشات للفوز بالنقاط.',
    icon: 'Flag',
    category: 'أعلام ودول',
    questionsCount: WORLD_FLAGS_QUESTIONS.length,
    avgPoints: 100,
    recommendedDifficulty: 'medium',
    badgeColor: 'from-indigo-600 to-blue-600'
  },
  {
    id: 'alphabet',
    title: 'شبكة الحروف العربية',
    titleEn: 'Arabic Alphabet Grid',
    description: 'شبكة تفاعلية للحروف العربية (أ - ي) تسمح باختيار أي حرف لفتح سؤال خاص.',
    icon: 'Grid',
    category: 'لغة وحروف',
    questionsCount: 28,
    avgPoints: 150,
    recommendedDifficulty: 'medium',
    badgeColor: 'from-cyan-500 to-teal-400'
  },
  {
    id: 'what-do-they-say',
    title: 'وش يقولون؟ — WHAT DO THEY SAY?',
    titleEn: 'What Do They Say? Social Survey',
    description: 'لعبة اجتماعية جماعية لمعرفة أكثر 10 إجابات شيوعاً بين الناس وتوزيع 200 نقطة لكل سؤال.',
    icon: 'MessageSquareQuestion',
    category: 'ثقافة ومجتمع',
    questionsCount: WHAT_DO_THEY_SAY_BANK.length,
    avgPoints: 200,
    recommendedDifficulty: 'easy',
    badgeColor: 'from-amber-500 via-orange-500 to-rose-500'
  },
  {
    id: 'who-am-i',
    title: 'من أنا؟ 🕵️',
    titleEn: 'Who Am I? Gulf Stars',
    description: 'شخصية خليجية مشهورة تتكشف بتلميح جديد كل 30 ثانية، والمتابعون يخمّنون الاسم في الشات.',
    icon: 'HelpCircle',
    category: 'ثقافة ومجتمع',
    questionsCount: WHO_AM_I_BANK.length,
    avgPoints: 300,
    recommendedDifficulty: 'medium',
    badgeColor: 'from-violet-600 to-fuchsia-500'
  },
  {
    id: 'mixed-words',
    title: 'الكلمات المبعثرة التلقائية',
    titleEn: 'Scrambled Words Engine',
    description: 'تبعثر أوتوماتيكي ذكي لحروف الكلمة لإعادة ترتيبها في الشات المباشر.',
    icon: 'Shuffle',
    category: 'كلمات ولغة',
    questionsCount: 0,
    avgPoints: 120,
    recommendedDifficulty: 'easy',
    badgeColor: 'from-emerald-600 to-teal-500'
  },
  {
    id: 'hunter-roulette',
    title: 'روليت الصياد 🎯',
    titleEn: "Hunter's Roulette Engine",
    description: 'لعبة البقاء والإقصاء للبث المباشر: روليت لاختيار الصياد ثم اختيار ضحية من الشات وإطلاق النار!',
    icon: 'Crosshair',
    category: 'روليت وبقاء',
    questionsCount: 1,
    avgPoints: 0,
    recommendedDifficulty: 'hard',
    badgeColor: 'from-amber-600 to-rose-600'
  },
  {
    id: 'mystery-roulette',
    title: 'الروليت الغامض 🔮',
    titleEn: 'Mystery Roulette Engine',
    description: 'روليت الإقصاء الغامض: اختيار الصياد ثم استهداف بطاقات سوداء وذهبية غامضة بأرقام عشوائية تتغير في كل لفة دون معرفة الهوية!',
    icon: 'HelpCircle',
    category: 'روليت وغموض',
    questionsCount: 1,
    avgPoints: 2000,
    recommendedDifficulty: 'hard',
    badgeColor: 'from-amber-500 via-yellow-400 to-amber-600'
  },
  {
    id: 'musical-chairs',
    title: 'الكراسي الموسيقية 🪑',
    titleEn: 'MUSICAL CHAIRS Live Action',
    description: 'تحدي السرعة والجلوس على الكراسي: استمع للموسيقى، وعند التوقف تسابق لكتابة رقم الكرسي العشوائي في الشات قبل إقصائك!',
    icon: 'Armchair',
    category: 'سرعة وتحدي',
    questionsCount: 1,
    avgPoints: 2000,
    recommendedDifficulty: 'hard',
    badgeColor: 'from-amber-500 to-yellow-400'
  },
  {
    id: 'bomb-pass',
    title: 'القنبلة الموقوتة 🧨',
    titleEn: 'BOMB PASS Live Action',
    description: 'لعبة البقاء والتمرير السريع: تمرير القنبلة الموقوتة بين المشاركين عبر الشات قبل انفجارها وإقصاء الحامل!',
    icon: 'Bomb',
    category: 'أكشن وبقاء',
    questionsCount: 1,
    avgPoints: 1500,
    recommendedDifficulty: 'hard',
    badgeColor: 'from-red-600 to-amber-600'
  },
  {
    id: 'arena',
    title: 'معركة آخر لاعب 👑',
    titleEn: 'LAST PLAYER STANDING Arena',
    description: 'جزيرة عائمة كبيرة: المتابعون يتحكمون بشخصياتهم بالشات ويدفعون بعضهم خارج الجزيرة وسط زلازل وكرات حديدية وانهيارات. آخر لاعب يفوز!',
    icon: 'Swords',
    category: 'أكشن وبقاء',
    questionsCount: 1,
    avgPoints: 500,
    recommendedDifficulty: 'hard',
    badgeColor: 'from-sky-500 to-amber-400'
  },
];

/**
 * Initial Preset Questions Database
 */
export const SAMPLE_QUESTIONS: AnyQuestion[] = [

  ...MIXED_WORDS_BANK,

];

/** Shuffle "من أنا؟" so fields (footballer / singer / actor / athlete) and men / women alternate instead of clustering. */
function orderWhoAmI<T extends { emoji?: string; hints: string[] }>(bank: T[]): T[] {
  const shuffle = <U,>(a: U[]) => [...a].sort(() => Math.random() - 0.5);
  const kindOf = (q: T) => (q.emoji === '⚽' || q.emoji === '🧤' ? 'football' : q.emoji === '🎤' ? 'singer' : q.emoji === '🎭' ? 'actor' : q.emoji === '✍️' ? 'poet' : q.emoji === '🎙️' || q.emoji === '📺' ? 'host' : 'other');
  const isWoman = (q: T) => (q.hints[0] || '').startsWith('امرأة');
  const women = shuffle(bank.filter(isWoman));
  const men = shuffle(bank.filter(q => !isWoman(q)));
  const out: T[] = [];
  let last = '';
  const take = (pool: T[]) => {
    let i = pool.findIndex(q => kindOf(q) !== last);
    if (i < 0) i = 0;
    const [q] = pool.splice(i, 1);
    last = kindOf(q);
    return q;
  };
  // women make up ~1 in 3 questions while they last; the rest of the time men, never the same field twice in a row
  while (women.length || men.length) {
    const useWoman = women.length > 0 && (out.length % 3 === 1 || men.length === 0);
    out.push(take(useWoman ? women : men));
  }
  return out;
}

/** Shuffle the survey questions so the same category never comes twice in a row. */
function orderWdts<T extends { category?: string }>(bank: T[]): T[] {
  const pool = [...bank].sort(() => Math.random() - 0.5);
  const out: T[] = [];
  let last = '';
  while (pool.length) {
    let i = pool.findIndex(q => (q.category || '') !== last);
    if (i < 0) i = 0;
    const [q] = pool.splice(i, 1);
    last = q.category || '';
    out.push(q);
  }
  return out;
}

export function getQuestionsByEngine(engineType: EngineType): AnyQuestion[] {
  if (engineType === 'viewer-race') {
    return [generateViewerRaceQuestion()];
  }
  if (engineType === 'arena') {
    return [{ id: `arena-session-${Date.now()}`, engineType: 'arena', title: '👑 معركة آخر لاعب', category: 'أكشن وبقاء', difficulty: 'hard', points: 500, timeLimitSeconds: 300, acceptableAnswers: [] } as unknown as AnyQuestion];
  }
  if (engineType === 'bomb-pass') {
    return [generateBombPassQuestion() as AnyQuestion];
  }
  if (engineType === 'musical-chairs' || engineType === 'the-vault') {
    return [generateMusicalChairsQuestion() as AnyQuestion];
  }
  if (engineType === 'hunter-roulette') {
    return [
      {
        id: 'hunter-main',
        engineType: 'hunter-roulette',
        title: 'روليت الصياد - لعبة البقاء والإقصاء',
        category: 'روليت وبقاء',
        difficulty: 'hard',
        points: 0,
        timeLimitSeconds: 30,
        acceptableAnswers: [],
        phase: 'IDLE',
        participants: [],
        roundNumber: 1
      } as AnyQuestion
    ];
  }
  if (engineType === 'mystery-roulette') {
    return [
      {
        id: 'mystery-main',
        engineType: 'mystery-roulette',
        title: 'الروليت الغامض - بطاقات الأرقام وإقصاء الهوية',
        category: 'روليت وغموض',
        difficulty: 'hard',
        points: 2000,
        timeLimitSeconds: 30,
        acceptableAnswers: [],
        phase: 'IDLE',
        roundNumber: 1
      } as AnyQuestion
    ];
  }
  if (engineType === 'character') {
    return WORLD_FLAGS_QUESTIONS as AnyQuestion[];
  }
  if (engineType === 'alphabet') {
    const allAlphabetQs: AnyQuestion[] = [];
    Object.entries(ALPHABET_QUESTION_BANK).forEach(([letter, list]) => {
      list.forEach(q => {
        allAlphabetQs.push({
          id: `alph-${q.id}`,
          engineType: 'alphabet',
          letter: q.letter,
          title: q.title,
          category: 'حروف',
          difficulty: 'medium',
          points: q.points || 100,
          timeLimitSeconds: 30,
          acceptableAnswers: q.acceptableAnswers
        } as any);
      });
    });
    return allAlphabetQs;
  }
  if (engineType === 'who-am-i') {
    return orderWhoAmI(WHO_AM_I_BANK) as AnyQuestion[];
  }
  if (engineType === 'what-do-they-say') {
    return orderWdts(WHAT_DO_THEY_SAY_BANK) as AnyQuestion[];
  }
  if (engineType === 'capitals') {
    return generateCapitalsRoundQuestions(CAPITALS_DATA.length);
  }
  if (engineType === 'quiz') {
    const quizQs: AnyQuestion[] = [];
    Object.values(ALPHABET_QUESTION_BANK).forEach(list => {
      list.forEach(q => {
        quizQs.push({
          id: `quiz-${q.id}`,
          engineType: 'quiz',
          title: q.title,
          category: 'ثقافة عامة',
          difficulty: 'medium',
          points: q.points || 100,
          timeLimitSeconds: 30,
          acceptableAnswers: q.acceptableAnswers
        } as any);
      });
    });
    return quizQs;
  }
  const filtered = SAMPLE_QUESTIONS.filter(q => q.engineType === engineType);
  return filtered.length > 0 ? filtered : getQuestionsByEngine('capitals');
}

/**
 * Smart Importer: Imports Excel/CSV/JSON raw text or array
 */
export function importContentFromRawData(rawData: string | any[], format: 'csv' | 'json' | 'excel'): { questions: AnyQuestion[]; report: ImportReport } {
  const errors: string[] = [];
  let parsedItems: any[] = [];
  let duplicatesRemoved = 0;

  try {
    if (typeof rawData === 'string') {
      if (format === 'json') {
        parsedItems = JSON.parse(rawData);
      } else {
        const lines = rawData.split(/\r?\n/).filter(line => line.trim());
        if (lines.length > 0) {
          const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
          for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split(',').map(c => c.trim());
            const obj: any = {};
            headers.forEach((h, idx) => {
              obj[h] = cols[idx] || '';
            });
            parsedItems.push(obj);
          }
        }
      }
    } else if (Array.isArray(rawData)) {
      parsedItems = rawData;
    }
  } catch (err: any) {
    errors.push(`خطأ في صيغة الملف: ${err.message}`);
  }

  const validQuestions: AnyQuestion[] = [];
  const seenTitles = new Set<string>();

  parsedItems.forEach((item, index) => {
    const rawTitle = item.title || item.question || item.السؤال || '';
    const titleStr = String(rawTitle).trim();
    if (!titleStr) {
      errors.push(`الصف ${index + 1}: تم تجاهله لعدم وجود نص السؤال`);
      return;
    }

    // Ignore questions containing visual phrases unsuitable for text broadcast
    const FORBIDDEN_PHRASES = ['كما في الصورة', 'بالشكل التالي', 'في الصورة', 'الصورة التالية'];
    if (FORBIDDEN_PHRASES.some(phrase => titleStr.includes(phrase))) {
      errors.push(`الصف ${index + 1}: تم استبعاده لتضمنه عبارة غير مناسبة للبث (مثل "في الصورة" أو "بالشكل التالي")`);
      return;
    }

    const normTitle = normalizeAnswer(titleStr);
    if (seenTitles.has(normTitle)) {
      duplicatesRemoved++;
      return;
    }
    seenTitles.add(normTitle);

    const answersRaw = item.answers || item.acceptableAnswers || item.الإجابة || item.answer || '';
    const acceptableAnswers: string[] = Array.isArray(answersRaw) 
      ? answersRaw 
      : String(answersRaw).split(';').map(a => a.trim()).filter(Boolean);

    if (acceptableAnswers.length === 0) {
      errors.push(`الصف ${index + 1}: تم استبعاده لعدم توفر إجابة صحيحة`);
      return;
    }

    const q: AnyQuestion = {
      id: `imported-${Date.now()}-${index}`,
      engineType: (item.engineType || item.type || 'quiz') as EngineType,
      title,
      category: item.category || item.التصنيف || 'عام',
      difficulty: item.difficulty || 'medium',
      points: Number(item.points) || 100,
      timeLimitSeconds: Number(item.timeLimitSeconds) || 25,
      acceptableAnswers,
      imageUrl: item.imageUrl || item.image || item.الصورة,
      videoUrl: item.videoUrl || item.video || item.الفيديو,
      audioUrl: item.audioUrl || item.audio || item.الصوت
    } as BaseQuestion as AnyQuestion;

    validQuestions.push(q);
  });

  const report: ImportReport = {
    totalRows: parsedItems.length,
    importedCount: validQuestions.length,
    skippedCount: parsedItems.length - validQuestions.length,
    duplicatesRemoved,
    cleanedErrors: errors,
    importTimestamp: new Date().toISOString()
  };

  return { questions: validQuestions, report };
}

/**
 * AI Question Generator Simulator
 */
export function generateAIQuestions(topic: string, count: number = 3): AnyQuestion[] {
  const generated: AnyQuestion[] = [];
  
  for (let i = 1; i <= count; i++) {
    generated.push({
      id: `ai-gen-${Date.now()}-${i}`,
      engineType: 'quiz',
      title: `سؤال عن ${topic}: ما هي الفكرة المحورية؟ (${i})`,
      category: topic,
      difficulty: i % 2 === 0 ? 'hard' : 'medium',
      points: 150,
      timeLimitSeconds: 20,
      acceptableAnswers: ['الإجابة الصحيحة', 'الصح'],
      isMultipleChoice: true,
      options: ['الإجابة الصحيحة', 'خيار 2', 'خيار 3', 'خيار 4']
    } as BaseQuestion as AnyQuestion);
  }

  return generated;
}
