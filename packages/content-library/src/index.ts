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
import { WHAT_DO_THEY_SAY_BANK, generateWhatDoTheySayQuestion } from './what-do-they-say-data';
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
    questionsCount: 195,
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
    id: 'the-vault',
    title: 'الخزنة — THE VAULT 🔐',
    titleEn: 'THE VAULT Puzzle Challenge',
    description: 'تحدي فتح الخزنة عبر حل الألغاز واكتشاف الأرقام ثم إدخال الرمز النهائي.',
    icon: 'LockKeyhole',
    category: 'ألغاز وتحدي',
    questionsCount: 1,
    avgPoints: 1000,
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
];

/**
 * Initial Preset Questions Database
 */
export const SAMPLE_QUESTIONS: AnyQuestion[] = [

  // ═══════════════════════════════════════════
  // 5. الكلمات المبعثرة التلقائية (mixed-words)
  // ═══════════════════════════════════════════
  {
    id: 'mix-q1',
    engineType: 'mixed-words',
    title: 'رتب الحروف التالية لمعرفة اسم العاصمة: [ ض • ا • ل • ي • ر • ا ]',
    category: 'كلمات ولغة',
    difficulty: 'easy',
    points: 120,
    timeLimitSeconds: 30,
    acceptableAnswers: ['الرياض', 'رياض'],
    originalWord: 'الرياض',
    scrambledLetters: ['ض', 'ا', 'ل', 'ي', 'ر', 'ا']
  },
  {
    id: 'mix-q2',
    engineType: 'mixed-words',
    title: 'رتب الحروف التالية لمعرفة اسم الدولة: [ د • ي • س • ة • و • ا • ع • ل ]',
    category: 'كلمات ولغة',
    difficulty: 'easy',
    points: 120,
    timeLimitSeconds: 30,
    acceptableAnswers: ['السعودية', 'سعودية', 'المملكة العربية السعودية'],
    originalWord: 'السعودية',
    scrambledLetters: ['د', 'ي', 'س', 'ة', 'و', 'ا', 'ع', 'ل']
  },
  {
    id: 'mix-q3',
    engineType: 'mixed-words',
    title: 'رتب الحروف التالية لمعرفة اسم العاصمة: [ هـ • ا • ق • ة • ر • ل • ا ]',
    category: 'كلمات ولغة',
    difficulty: 'medium',
    points: 120,
    timeLimitSeconds: 30,
    acceptableAnswers: ['القاهرة', 'قاهرة'],
    originalWord: 'القاهرة',
    scrambledLetters: ['هـ', 'ا', 'ق', 'ة', 'ر', 'ل', 'ا']
  },
  {
    id: 'mix-q4',
    engineType: 'mixed-words',
    title: 'رتب الحروف التالية لمعرفة اسم البحر: [ ح • م • أ • ر • ل • ا ]',
    category: 'كلمات ولغة',
    difficulty: 'medium',
    points: 120,
    timeLimitSeconds: 30,
    acceptableAnswers: ['الأحمر', 'الاحمر', 'بحر الأحمر', 'البحر الاحمر', 'البحر الأحمر'],
    originalWord: 'البحر الأحمر',
    scrambledLetters: ['ح', 'م', 'أ', 'ر', 'ل', 'ا']
  },
  {
    id: 'mix-q5',
    engineType: 'mixed-words',
    title: 'رتب الحروف التالية لمعرفة اسم كوكب في المجموعة الشمسية: [ ت • ر • م • ي • ش • ا • ل ]',
    category: 'علوم وفضاء',
    difficulty: 'medium',
    points: 150,
    timeLimitSeconds: 30,
    acceptableAnswers: ['المشتري', 'المشتري'],
    originalWord: 'المشتري',
    scrambledLetters: ['ت', 'ر', 'م', 'ي', 'ش', 'ا', 'ل']
  },
  {
    id: 'mix-q6',
    engineType: 'mixed-words',
    title: 'رتب الحروف التالية لمعرفة اسم أسرع حيوان بري: [ ف • د • هـ • ل • ا ]',
    category: 'حيوانات وطبيعة',
    difficulty: 'easy',
    points: 120,
    timeLimitSeconds: 30,
    acceptableAnswers: ['الفهد', 'فهد'],
    originalWord: 'الفهد',
    scrambledLetters: ['ف', 'د', 'هـ', 'ل', 'ا']
  },
];

export function getQuestionsByEngine(engineType: EngineType): AnyQuestion[] {
  if (engineType === 'viewer-race') {
    return [generateViewerRaceQuestion()];
  }
  if (engineType === 'bomb-pass') {
    return [generateBombPassQuestion() as AnyQuestion];
  }
  if (engineType === 'musical-chairs') {
    return [generateMusicalChairsQuestion() as AnyQuestion];
  }
  if (engineType === 'the-vault') {
    return [generateVaultQuestion() as AnyQuestion];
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
  if (engineType === 'what-do-they-say') {
    return [...WHAT_DO_THEY_SAY_BANK].reverse() as AnyQuestion[];
  }
  if (engineType === 'capitals') {
    return generateCapitalsRoundQuestions(30);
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
