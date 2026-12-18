import {
  FOOD_CATALOG,
  GENERIC_FOOD_AVERAGES,
  LOCAL_AI_FOOD_FALLBACK,
  RECIPE_AVERAGES,
} from '../data/foods';
import type { FoodCatalogItem, FoodUnit, MealCategory } from '../types/nutriflow';
import { normalizeSearchText } from './calculations';
import { isRunningInCapacitorNative } from './notifications';

export const PUBLISHED_MEAL_ANALYZE_URL =
  'https://nutriflow-3750.ai.studio/api/meals/analyze';

const LEARNED_MEAL_CORRECTIONS_KEY = 'nutriflow_ai_learned_v1';
const MAX_LEARNED_RULES = 80;

export type MealItemConfidence = 'high' | 'medium' | 'low';
export type MealMacroSource = 'learned' | 'custom' | 'taco' | 'ai';

export interface AnalyzedItemBasePerUnit {
  cal: number;
  prot: number;
  carb: number;
  fat: number;
  unit: FoodUnit;
}

export interface AnalyzedMealItem {
  id: string;
  selected: boolean;
  name: string;
  originalAiName: string;
  quantity: number;
  unit: FoodUnit;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  confidence: MealItemConfidence;
  portionNote?: string;
  macroSource: MealMacroSource;
  catalogMatchId?: string;
  per100Base: AnalyzedItemBasePerUnit;
}

export interface MealAnalysisResult {
  items: AnalyzedMealItem[];
  summary?: string;
  clarifyingQuestion?: string;
  source: 'gemini_ai' | 'offline_parser';
  usedRemoteEndpoint?: boolean;
  errorMessage?: string;
}

export interface LearnedMealCorrection {
  triggerNorm: string;
  targetName: string;
  unit: FoodUnit;
  calPer100: number;
  protPer100: number;
  carbPer100: number;
  fatPer100: number;
  updatedAt: number;
}

const LOCAL_EXTRA_FOODS: FoodCatalogItem[] = [
  {
    id: 'local_requeijao',
    name: 'Requeijão cremoso',
    unit: 'g',
    step: 15,
    quick: [15, 20, 30],
    calPer100: 257,
    protPer100: 9.6,
    carbPer100: 2.4,
    fatPer100: 23.4,
    keywords: ['requeijao', 'requeijao cremoso'],
  },
  {
    id: 'local_pao_forma',
    name: 'Pão de forma (fatia)',
    unit: 'un',
    step: 1,
    quick: [1, 2],
    calPer100: 66,
    protPer100: 2.2,
    carbPer100: 12.6,
    fatPer100: 0.8,
    keywords: ['pao de forma', 'fatia de pao'],
  },
  {
    id: 'local_pao_queijo',
    name: 'Pão de queijo (unidade)',
    unit: 'un',
    step: 1,
    quick: [1, 2, 3],
    calPer100: 108,
    protPer100: 2.8,
    carbPer100: 13.5,
    fatPer100: 4.8,
    keywords: ['pao de queijo'],
  },
  {
    id: 'local_presunto',
    name: 'Presunto cozido',
    unit: 'g',
    step: 20,
    quick: [20, 40],
    calPer100: 128,
    protPer100: 16.5,
    carbPer100: 1.5,
    fatPer100: 6.2,
    keywords: ['presunto'],
  },
  {
    id: 'local_azeite',
    name: 'Azeite de oliva',
    unit: 'ml',
    step: 5,
    quick: [5, 10, 15],
    calPer100: 884,
    protPer100: 0,
    carbPer100: 0,
    fatPer100: 100,
    keywords: ['azeite', 'azeite de oliva', 'oleo'],
  },
  {
    id: 'local_whey',
    name: 'Whey Protein (dose 30g)',
    unit: 'g',
    step: 30,
    quick: [30, 60],
    calPer100: 390,
    protPer100: 78,
    carbPer100: 8,
    fatPer100: 5,
    keywords: ['whey', 'whey protein', 'scoop'],
  },
];

const PREP_TOKENS = new Set([
  'frito',
  'frita',
  'grelhado',
  'grelhada',
  'cozido',
  'cozida',
  'assado',
  'assada',
  'cru',
  'crua',
  'integral',
  'desnatado',
  'desnatada',
  'light',
  'zero',
  'mexido',
  'mexidos',
]);

const STOPWORDS = new Set([
  'com',
  'sem',
  'de',
  'da',
  'do',
  'dos',
  'das',
  'em',
  'para',
  'media',
  'medio',
  'unidade',
  'fatia',
  'porcao',
]);

const PROTEIN_KEYWORDS = [
  'frango',
  'carne',
  'bife',
  'patinho',
  'alcatra',
  'file',
  'peixe',
  'tilapia',
  'salmao',
  'atum',
  'sardinha',
  'ovo',
  'ovos',
  'bisteca',
  'porco',
  'suino',
  'peru',
  'presunto',
  'whey',
  'queijo',
  'tofu',
];

function isProteinFoodName(rawName: string): boolean {
  const n = normalizeSearchText(rawName);
  return PROTEIN_KEYWORDS.some((kw) => n.includes(kw));
}

export function getLearnedMealCorrections(): LearnedMealCorrection[] {
  try {
    const raw = localStorage.getItem(LEARNED_MEAL_CORRECTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is LearnedMealCorrection =>
          Boolean(entry) &&
          typeof entry.triggerNorm === 'string' &&
          entry.triggerNorm.trim().length >= 2 &&
          typeof entry.targetName === 'string' &&
          entry.targetName.trim().length >= 2,
      )
      .slice(0, MAX_LEARNED_RULES);
  } catch {
    return [];
  }
}

function writeLearnedMealCorrections(rules: LearnedMealCorrection[]): void {
  try {
    localStorage.setItem(
      LEARNED_MEAL_CORRECTIONS_KEY,
      JSON.stringify(rules.slice(0, MAX_LEARNED_RULES)),
    );
  } catch {
    // Ignore storage quota issues
  }
}

export function saveLearnedMealCorrection(
  originalTrigger: string,
  corrected: Pick<
    AnalyzedMealItem,
    'name' | 'unit' | 'per100Base' | 'quantity' | 'calories' | 'protein' | 'carbs' | 'fat'
  >,
): void {
  const triggerNorm = normalizeSearchText(originalTrigger).replace(/\([^)]*\)/g, '').trim();
  const targetClean = corrected.name.trim().slice(0, 110);
  if (triggerNorm.length < 2 || targetClean.length < 2) return;

  const base = corrected.per100Base;
  const factor = corrected.unit === 'un' ? Math.max(0.25, corrected.quantity) : Math.max(1, corrected.quantity) / 100;
  const calPer100 = Number.isFinite(base?.cal) ? base.cal : Math.round(corrected.calories / factor);
  const protPer100 = Number.isFinite(base?.prot) ? base.prot : Math.round((corrected.protein / factor) * 10) / 10;
  const carbPer100 = Number.isFinite(base?.carb) ? base.carb : Math.round((corrected.carbs / factor) * 10) / 10;
  const fatPer100 = Number.isFinite(base?.fat) ? base.fat : Math.round((corrected.fat / factor) * 10) / 10;

  const nextRule: LearnedMealCorrection = {
    triggerNorm,
    targetName: targetClean,
    unit: corrected.unit,
    calPer100: Math.max(0, Math.round(calPer100)),
    protPer100: Math.max(0, Math.round(protPer100 * 10) / 10),
    carbPer100: Math.max(0, Math.round(carbPer100 * 10) / 10),
    fatPer100: Math.max(0, Math.round(fatPer100 * 10) / 10),
    updatedAt: Date.now(),
  };

  const existing = getLearnedMealCorrections().filter(
    (rule) => rule.triggerNorm !== triggerNorm,
  );
  writeLearnedMealCorrections([nextRule, ...existing]);
}

function cleanCatalogDisplayName(name: string): string {
  return name.replace(/\s*\(média[^)]*\)/gi, '').trim();
}

function computeMacrosFromBase(
  quantity: number,
  base: AnalyzedItemBasePerUnit,
): { calories: number; protein: number; carbs: number; fat: number } {
  const safeQty = Math.max(0.1, Number(quantity) || 0);
  const factor = base.unit === 'un' ? safeQty : safeQty / 100;
  return {
    calories: Math.round(base.cal * factor),
    protein: Math.round(base.prot * factor * 10) / 10,
    carbs: Math.round(base.carb * factor * 10) / 10,
    fat: Math.round(base.fat * factor * 10) / 10,
  };
}

export function recalculateAnalyzedItemQuantity(
  item: AnalyzedMealItem,
  nextQuantity: number,
): AnalyzedMealItem {
  const safeQty = Math.max(0.1, Math.min(3000, Math.round(nextQuantity * 10) / 10));
  const macros = computeMacrosFromBase(safeQty, item.per100Base);
  return {
    ...item,
    quantity: safeQty,
    ...macros,
  };
}

export function applyCatalogItemToAnalyzedItem(
  item: AnalyzedMealItem,
  catalogItem: FoodCatalogItem,
  sourceTag: MealMacroSource = 'taco',
): AnalyzedMealItem {
  const nextBase: AnalyzedItemBasePerUnit = {
    cal: catalogItem.calPer100,
    prot: catalogItem.protPer100,
    carb: catalogItem.carbPer100,
    fat: catalogItem.fatPer100,
    unit: catalogItem.unit,
  };
  let nextQty = item.quantity;
  if (item.unit !== catalogItem.unit) {
    nextQty = catalogItem.unit === 'un' ? 1 : catalogItem.quick?.[1] || 100;
  }
  const macros = computeMacrosFromBase(nextQty, nextBase);
  return {
    ...item,
    name: cleanCatalogDisplayName(catalogItem.name),
    unit: catalogItem.unit,
    quantity: nextQty,
    macroSource: sourceTag,
    catalogMatchId: catalogItem.id,
    per100Base: nextBase,
    ...macros,
  };
}

function getAllCatalogEntries(userCustomFoods: FoodCatalogItem[]): Array<{
  item: FoodCatalogItem;
  origin: 'custom' | 'taco';
}> {
  const entries: Array<{ item: FoodCatalogItem; origin: 'custom' | 'taco' }> = [];
  const seen = new Set<string>();
  const pushAll = (list: FoodCatalogItem[], origin: 'custom' | 'taco') => {
    for (const item of list) {
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      entries.push({ item, origin });
    }
  };
  pushAll(userCustomFoods, 'custom');
  pushAll(FOOD_CATALOG, 'taco');
  pushAll(LOCAL_EXTRA_FOODS, 'taco');
  pushAll(GENERIC_FOOD_AVERAGES, 'taco');
  pushAll(RECIPE_AVERAGES, 'taco');
  pushAll(LOCAL_AI_FOOD_FALLBACK, 'taco');
  return entries;
}

function tokenizeQuery(norm: string): string[] {
  return norm
    .replace(/\([^)]*\)/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function scoreCatalogMatch(
  queryNorm: string,
  queryTokens: string[],
  candidateItem: FoodCatalogItem,
  preferredUnit?: FoodUnit,
): number {
  const names = [
    normalizeSearchText(candidateItem.name),
    ...(candidateItem.keywords || []).map(normalizeSearchText),
  ];

  let best = 0;
  for (const rawCand of names) {
    const cand = rawCand.replace(/\([^)]*\)/g, '').trim();
    if (!cand) continue;

    if (cand === queryNorm) {
      best = Math.max(best, 200);
      continue;
    }

    const candTokens = tokenizeQuery(cand);
    if (candTokens.length === 0) continue;

    let score = 0;
    if (queryNorm.includes(cand) || cand.includes(queryNorm)) {
      const lenRatio =
        Math.min(cand.length, queryNorm.length) / Math.max(1, Math.max(cand.length, queryNorm.length));
      score = Math.max(score, Math.round(90 + lenRatio * 75));
    }

    const matchedFromQuery = queryTokens.filter((t) =>
      candTokens.some((ct) => ct === t || (t.length >= 4 && ct.startsWith(t)) || (ct.length >= 4 && t.startsWith(ct))),
    );
    const matchedFromCand = candTokens.filter((ct) =>
      queryTokens.some((t) => ct === t || (t.length >= 4 && ct.startsWith(t)) || (ct.length >= 4 && t.startsWith(ct))),
    );

    if (matchedFromQuery.length > 0 && matchedFromCand.length > 0) {
      const qCov = matchedFromQuery.length / Math.max(1, queryTokens.length);
      const cCov = matchedFromCand.length / Math.max(1, candTokens.length);
      score = Math.max(score, Math.round(qCov * 65 + cCov * 65));

      for (const prep of PREP_TOKENS) {
        const inQ = queryTokens.includes(prep);
        const inC = candTokens.includes(prep);
        if (inQ && inC) score += 18;
        else if (inQ !== inC) score -= 14;
      }
    }

    if (preferredUnit && candidateItem.unit === preferredUnit && score > 0) {
      score += 12;
    }

    best = Math.max(best, score);
  }
  return best;
}

function findLearnedCorrection(
  queries: string[],
  learned: LearnedMealCorrection[],
): LearnedMealCorrection | null {
  for (const q of queries) {
    const norm = normalizeSearchText(q).replace(/\([^)]*\)/g, '').trim();
    if (!norm) continue;
    const exact = learned.find((rule) => rule.triggerNorm === norm);
    if (exact) return exact;
  }
  for (const q of queries) {
    const norm = normalizeSearchText(q).replace(/\([^)]*\)/g, '').trim();
    if (norm.length < 4) continue;
    const partial = learned.find(
      (rule) =>
        (norm.includes(rule.triggerNorm) && rule.triggerNorm.length >= 5) ||
        (rule.triggerNorm.includes(norm) && norm.length >= 5),
    );
    if (partial) return partial;
  }
  return null;
}

function reconcileAiItemWithCatalog(
  raw: {
    name: string;
    canonicalQuery?: string;
    quantity: number;
    unit: FoodUnit;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    confidence?: MealItemConfidence;
    portionNote?: string;
  },
  idx: number,
  userCustomFoods: FoodCatalogItem[],
  learnedRules: LearnedMealCorrection[],
  hadExplicitQuantityInPrompt: boolean,
): AnalyzedMealItem {
  const aiFactor = raw.unit === 'un' ? Math.max(0.25, raw.quantity) : Math.max(1, raw.quantity) / 100;
  const fallbackBase: AnalyzedItemBasePerUnit = {
    cal: Math.round(raw.calories / aiFactor),
    prot: Math.round((raw.protein / aiFactor) * 10) / 10,
    carb: Math.round((raw.carbs / aiFactor) * 10) / 10,
    fat: Math.round((raw.fat / aiFactor) * 10) / 10,
    unit: raw.unit,
  };

  let confidence: MealItemConfidence = raw.confidence || 'medium';
  if (!hadExplicitQuantityInPrompt && isProteinFoodName(raw.name) && confidence === 'high') {
    confidence = 'medium';
  }

  // 1. Prioridade máxima: regra aprendida com correções anteriores do usuário
  const learnedMatch = findLearnedCorrection(
    [raw.name, raw.canonicalQuery || ''],
    learnedRules,
  );
  if (learnedMatch) {
    const learnedBase: AnalyzedItemBasePerUnit = {
      cal: learnedMatch.calPer100,
      prot: learnedMatch.protPer100,
      carb: learnedMatch.carbPer100,
      fat: learnedMatch.fatPer100,
      unit: learnedMatch.unit,
    };
    let qty = raw.quantity;
    if (raw.unit !== learnedMatch.unit) {
      qty = learnedMatch.unit === 'un' ? 1 : 100;
    }
    const macros = computeMacrosFromBase(qty, learnedBase);
    return {
      id: `ai_srv_${Date.now()}_${idx}`,
      selected: true,
      name: learnedMatch.targetName,
      originalAiName: raw.name,
      quantity: qty,
      unit: learnedMatch.unit,
      ...macros,
      confidence,
      portionNote: raw.portionNote,
      macroSource: 'learned',
      per100Base: learnedBase,
    };
  }

  // 2. Busca correspondência no catálogo do usuário + Tabela TACO / local
  const queryNorm = normalizeSearchText(raw.canonicalQuery || raw.name);
  const queryTokens = tokenizeQuery(queryNorm);
  const fallbackNameTokens = tokenizeQuery(normalizeSearchText(raw.name));
  const pool = getAllCatalogEntries(userCustomFoods);

  let bestEntry: { item: FoodCatalogItem; origin: 'custom' | 'taco'; score: number } | null = null;
  for (const entry of pool) {
    const s1 = scoreCatalogMatch(queryNorm, queryTokens, entry.item, raw.unit);
    const s2 =
      raw.canonicalQuery && raw.canonicalQuery !== raw.name
        ? scoreCatalogMatch(
            normalizeSearchText(raw.name),
            fallbackNameTokens,
            entry.item,
            raw.unit,
          )
        : 0;
    const score = Math.max(s1, s2);
    if (score >= 92 && (!bestEntry || score > bestEntry.score)) {
      bestEntry = { ...entry, score };
    }
  }

  if (bestEntry && bestEntry.item.unit === raw.unit) {
    const tacoBase: AnalyzedItemBasePerUnit = {
      cal: bestEntry.item.calPer100,
      prot: bestEntry.item.protPer100,
      carb: bestEntry.item.carbPer100,
      fat: bestEntry.item.fatPer100,
      unit: bestEntry.item.unit,
    };
    const macros = computeMacrosFromBase(raw.quantity, tacoBase);
    return {
      id: `ai_srv_${Date.now()}_${idx}`,
      selected: true,
      name: raw.name,
      originalAiName: raw.name,
      quantity: raw.quantity,
      unit: raw.unit,
      ...macros,
      confidence,
      portionNote: raw.portionNote,
      macroSource: bestEntry.origin === 'custom' ? 'custom' : 'taco',
      catalogMatchId: bestEntry.item.id,
      per100Base: tacoBase,
    };
  }

  return {
    id: `ai_srv_${Date.now()}_${idx}`,
    selected: true,
    name: raw.name,
    originalAiName: raw.name,
    quantity: raw.quantity,
    unit: raw.unit,
    calories: raw.calories,
    protein: raw.protein,
    carbs: raw.carbs,
    fat: raw.fat,
    confidence,
    portionNote: raw.portionNote,
    macroSource: 'ai',
    catalogMatchId: bestEntry?.item.id,
    per100Base: fallbackBase,
  };
}

function parsePortugueseNumberWords(segment: string): string {
  return segment
    .replace(/\bmeia\b|\bmeio\b/g, '0.5')
    .replace(/\buma\b|\bum\b/g, '1')
    .replace(/\bduas\b|\bdois\b/g, '2')
    .replace(/\btres\b/g, '3')
    .replace(/\bquatro\b/g, '4')
    .replace(/\bcinco\b/g, '5');
}

function findBestLocalCatalogMatch(
  clauseNorm: string,
  catalog: FoodCatalogItem[],
): FoodCatalogItem | null {
  const pool = [...catalog, ...LOCAL_EXTRA_FOODS, ...GENERIC_FOOD_AVERAGES, ...FOOD_CATALOG];
  let bestItem: FoodCatalogItem | null = null;
  let bestScore = 0;

  for (const item of pool) {
    const candidates = [
      normalizeSearchText(item.name),
      ...(item.keywords || []).map(normalizeSearchText),
    ];
    for (const candidate of candidates) {
      if (!candidate) continue;
      const cleanCand = candidate.replace(/\([^)]*\)/g, '').trim();
      if (!cleanCand) continue;
      if (clauseNorm.includes(cleanCand)) {
        const score = cleanCand.length * 3 + 20;
        if (score > bestScore) {
          bestScore = score;
          bestItem = item;
        }
        continue;
      }
      const words = cleanCand
        .split(/\s+/)
        .filter(
          (w) =>
            w.length >= 3 &&
            !['com', 'sem', 'media', 'cozido', 'grelhado', 'unidade'].includes(w),
        );
      if (words.length === 0) continue;
      let matchedChars = 0;
      for (const word of words) {
        if (clauseNorm.includes(word)) {
          matchedChars += word.length;
        }
      }
      if (matchedChars > 0) {
        const coverage = matchedChars / Math.max(1, words.join('').length);
        const score = matchedChars * 2 + (coverage >= 0.7 ? 10 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestItem = item;
        }
      }
    }
  }

  return bestItem;
}

function extractQuantityFromClause(
  clauseNorm: string,
  template: FoodCatalogItem,
): { quantity: number; explicit: boolean } {
  const normalized = parsePortugueseNumberWords(clauseNorm);

  const explicitMass = /(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gramas?|ml|l|litros?)\b/.exec(
    normalized,
  );
  if (explicitMass) {
    const num = Number(explicitMass[1].replace(',', '.'));
    const unitRaw = explicitMass[2];
    if (Number.isFinite(num) && num > 0) {
      if (unitRaw === 'kg' || unitRaw === 'l' || unitRaw.startsWith('litro')) {
        return { quantity: Math.round(num * 1000), explicit: true };
      }
      return { quantity: Math.round(num * 10) / 10, explicit: true };
    }
  }

  const measureMatch =
    /(\d+(?:[.,]\d+)?)\s*(colher(?:es)?(?:\s+de\s+sopa)?|col(?:heres)?|concha(?:s)?|xicara(?:s)?|copo(?:s)?|fatia(?:s)?|pegador(?:es)?|prato(?:s)?|escumadeira(?:s)?|unidade(?:s)?|un|ovos?|paes|pao|bananas?|macas?|laranjas?|dose(?:s)?|scoop(?:s)?)/.exec(
      normalized,
    );
  if (measureMatch) {
    const count = Number(measureMatch[1].replace(',', '.')) || 1;
    const m = measureMatch[2];
    if (template.unit === 'un') {
      return { quantity: Math.max(0.5, Math.round(count * 10) / 10), explicit: true };
    }
    if (m.startsWith('col')) {
      const nameNorm = normalizeSearchText(template.name);
      if (
        nameNorm.includes('manteiga') ||
        nameNorm.includes('requeijao') ||
        nameNorm.includes('azeite')
      ) {
        return { quantity: Math.round(count * 15), explicit: true };
      }
      return { quantity: Math.round(count * 25), explicit: true };
    }
    if (m.startsWith('concha')) return { quantity: Math.round(count * 110), explicit: true };
    if (m.startsWith('copo')) return { quantity: Math.round(count * 200), explicit: true };
    if (m.startsWith('xicara')) return { quantity: Math.round(count * 150), explicit: true };
    if (m.startsWith('fatia')) return { quantity: Math.round(count * 30), explicit: true };
    if (m.startsWith('prato')) return { quantity: Math.round(count * 150), explicit: true };
    if (m.startsWith('escumadeira')) return { quantity: Math.round(count * 80), explicit: true };
    if (m.startsWith('dose') || m.startsWith('scoop')) {
      return { quantity: Math.round(count * 30), explicit: true };
    }
  }

  const leadingNum = /^\s*(\d+(?:[.,]\d+)?)\b/.exec(normalized);
  if (leadingNum) {
    const count = Number(leadingNum[1].replace(',', '.'));
    if (Number.isFinite(count) && count > 0) {
      if (template.unit === 'un') return { quantity: Math.min(20, count), explicit: true };
      if (count <= 10) {
        return {
          quantity: template.unit === 'ml' ? Math.round(count * 200) : Math.round(count * 100),
          explicit: false,
        };
      }
      return { quantity: Math.min(1500, Math.round(count)), explicit: true };
    }
  }

  // Sem quantidade explícita: regra conservadora para proteínas
  if (isProteinFoodName(template.name)) {
    if (template.unit === 'un') return { quantity: 1, explicit: false };
    return { quantity: 80, explicit: false };
  }

  if (template.unit === 'un') return { quantity: template.quick?.[0] || 1, explicit: false };
  if (template.unit === 'ml') return { quantity: template.quick?.[1] || 200, explicit: false };
  return { quantity: template.quick?.[1] || 100, explicit: false };
}

export function parsePortugueseMealTextOffline(
  rawText: string,
  catalog: FoodCatalogItem[],
): AnalyzedMealItem[] {
  const normalizedInput = normalizeSearchText(rawText);
  if (!normalizedInput) return [];

  const learnedRules = getLearnedMealCorrections();
  const clauses = normalizedInput
    .split(
      /(?:,|;|\n|\s+\+\s+|\s+e\s+(?=\d|um|uma|dois|duas|tres|meio|meia|cafe|pao|arroz|feijao|frango|ovo|salada|suco|leite|banana|requeijao|queijo)|\s+com\s+(?=requeijao|manteiga|queijo|ovo|ovos|leite|aveia|salada|feijao))/g,
    )
    .map((c) => c.trim())
    .filter((c) => c.length >= 2);

  const items: AnalyzedMealItem[] = [];
  const usedKeys = new Set<string>();

  clauses.forEach((clause, idx) => {
    const learnedMatch = findLearnedCorrection([clause], learnedRules);
    if (learnedMatch) {
      const dummyTemplate: FoodCatalogItem = {
        id: `learned_${idx}`,
        name: learnedMatch.targetName,
        unit: learnedMatch.unit,
        step: learnedMatch.unit === 'un' ? 1 : 25,
        quick: learnedMatch.unit === 'un' ? [1, 2] : [50, 100, 150],
        calPer100: learnedMatch.calPer100,
        protPer100: learnedMatch.protPer100,
        carbPer100: learnedMatch.carbPer100,
        fatPer100: learnedMatch.fatPer100,
      };
      const { quantity, explicit } = extractQuantityFromClause(clause, dummyTemplate);
      const base: AnalyzedItemBasePerUnit = {
        cal: learnedMatch.calPer100,
        prot: learnedMatch.protPer100,
        carb: learnedMatch.carbPer100,
        fat: learnedMatch.fatPer100,
        unit: learnedMatch.unit,
      };
      const macros = computeMacrosFromBase(quantity, base);
      items.push({
        id: `ai_local_${Date.now()}_${idx}`,
        selected: true,
        name: learnedMatch.targetName,
        originalAiName: clause,
        quantity,
        unit: learnedMatch.unit,
        ...macros,
        confidence: explicit ? 'high' : 'medium',
        macroSource: 'learned',
        per100Base: base,
      });
      return;
    }

    const match = findBestLocalCatalogMatch(clause, catalog);
    if (!match) return;

    const { quantity, explicit } = extractQuantityFromClause(clause, match);
    const dedupeKey = `${match.id}_${quantity}`;
    if (usedKeys.has(dedupeKey)) return;
    usedKeys.add(dedupeKey);

    const base: AnalyzedItemBasePerUnit = {
      cal: match.calPer100,
      prot: match.protPer100,
      carb: match.carbPer100,
      fat: match.fatPer100,
      unit: match.unit,
    };
    const macros = computeMacrosFromBase(quantity, base);

    items.push({
      id: `ai_local_${Date.now()}_${idx}`,
      selected: true,
      name: cleanCatalogDisplayName(match.name),
      originalAiName: match.name,
      quantity,
      unit: match.unit,
      ...macros,
      confidence: explicit ? 'high' : isProteinFoodName(match.name) ? 'low' : 'medium',
      portionNote: explicit ? undefined : 'Estimativa padrão sem peso informado',
      macroSource: 'taco',
      catalogMatchId: match.id,
      per100Base: base,
    });
  });

  return items;
}

export async function compressMealImageFile(file: File): Promise<{
  base64: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  previewDataUrl: string;
}> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível abrir a imagem selecionada.'));
      el.src = objectUrl;
    });

    const maxSide = 1200;
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    if (width > maxSide || height > maxSide) {
      if (width >= height) {
        height = Math.round((height * maxSide) / width);
        width = maxSide;
      } else {
        width = Math.round((width * maxSide) / height);
        height = maxSide;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Contexto gráfico indisponível para processar a foto.');
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const previewDataUrl = canvas.toDataURL('image/jpeg', 0.82);
    const base64 = previewDataUrl.replace(/^data:image\/jpeg;base64,/, '');
    return {
      base64,
      mimeType: 'image/jpeg',
      previewDataUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function analyzeMealInput(params: {
  text?: string;
  imagePayload?: { base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' } | null;
  mealHint: MealCategory;
  catalog: FoodCatalogItem[];
  clarificationAnswer?: string;
}): Promise<MealAnalysisResult> {
  const cleanText = (params.text || '').trim();
  const cleanClarification = (params.clarificationAnswer || '').trim();
  const hasImage = Boolean(params.imagePayload?.base64);

  if (!cleanText && !hasImage) {
    return {
      items: [],
      source: 'offline_parser',
      errorMessage: 'Digite os alimentos ou selecione uma foto da refeição.',
    };
  }

  const isNativeApk = isRunningInCapacitorNative();
  const endpoint = isNativeApk ? PUBLISHED_MEAL_ANALYZE_URL : '/api/meals/analyze';
  const learnedRules = getLearnedMealCorrections();
  const learnedHints = learnedRules
    .slice(0, 8)
    .map((r) => `"${r.triggerNorm}" => "${r.targetName}" (${r.calPer100} kcal/${r.unit === 'un' ? 'un' : `100${r.unit}`})`);

  const combinedText = [cleanText, cleanClarification].filter(Boolean).join('. ');
  const hasExplicitQuantityInPrompt = /(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gramas?|ml|l|un|ovos?|fatias?|colher|concha)/i.test(
    combinedText,
  );

  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 35000);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        text: cleanText || undefined,
        imageBase64: params.imagePayload?.base64,
        mimeType: params.imagePayload?.mimeType,
        mealHint: params.mealHint,
        clarificationAnswer: cleanClarification || undefined,
        learnedHints: learnedHints.length > 0 ? learnedHints : undefined,
      }),
    });
    window.clearTimeout(timeoutId);

    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
      code?: string;
      summary?: string;
      clarifyingQuestion?: string;
      items?: Array<{
        name: string;
        canonicalQuery?: string;
        quantity: number;
        unit: FoodUnit;
        calories: number;
        protein: number;
        carbs: number;
        fat: number;
        confidence?: MealItemConfidence;
        portionNote?: string;
      }>;
    };

    if (!response.ok) {
      if (cleanText && response.status >= 500) {
        const localFallback = parsePortugueseMealTextOffline(cleanText, params.catalog);
        if (localFallback.length > 0) {
          return {
            items: localFallback,
            source: 'offline_parser',
            usedRemoteEndpoint: isNativeApk,
            summary:
              'Analisado localmente pela tabela TACO (servidor de IA temporariamente indisponível). Confira e edite os itens abaixo:',
          };
        }
      }
      return {
        items: [],
        source: 'gemini_ai',
        usedRemoteEndpoint: isNativeApk,
        errorMessage: data.error || 'Não foi possível analisar esta refeição agora.',
      };
    }

    const mapped = (Array.isArray(data.items) ? data.items : []).map((item, idx) =>
      reconcileAiItemWithCatalog(
        item,
        idx,
        params.catalog,
        learnedRules,
        hasExplicitQuantityInPrompt,
      ),
    );

    return {
      items: mapped,
      summary: data.summary,
      clarifyingQuestion: data.clarifyingQuestion,
      source: 'gemini_ai',
      usedRemoteEndpoint: isNativeApk,
    };
  } catch {
    if (cleanText) {
      const offlineItems = parsePortugueseMealTextOffline(cleanText, params.catalog);
      if (offlineItems.length > 0) {
        return {
          items: offlineItems,
          source: 'offline_parser',
          usedRemoteEndpoint: isNativeApk,
          summary:
            'Sem conexão com a internet — itens identificados pelo analisador local e tabela TACO:',
        };
      }
    }
    return {
      items: [],
      source: 'offline_parser',
      usedRemoteEndpoint: isNativeApk,
      errorMessage: hasImage
        ? 'Sem conexão com a internet para enviar a foto à IA. Conecte-se ou descreva os itens em texto.'
        : 'Sem internet e não foi possível interpretar o texto offline. Liste os itens separados por vírgula (ex: "100g frango, 100g arroz").',
    };
  }
}
