import { GENERIC_FOOD_AVERAGES, LOCAL_AI_FOOD_FALLBACK, RECIPE_AVERAGES } from '../data/foods';
import type { FoodCatalogItem } from '../types/nutriflow';
import { normalizeSearchText } from './calculations';

interface OpenFoodFactsProduct {
  code?: string;
  product_name?: string;
  product_name_pt?: string;
  brands?: string;
  countries?: string;
  countries_tags?: string[];
  categories_tags?: string[];
  quantity?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  lc?: string;
  nutriments?: Record<string, number | string | undefined>;
}

const STOP_WORDS = new Set([
  'de', 'da', 'do', 'das', 'dos', 'com', 'sem', 'e', 'a', 'o', 'as', 'os',
  'ao', 'aos', 'em', 'no', 'na', 'nos', 'nas', 'para', 'por', 'tipo',
  'receita', 'receitas', 'caseira', 'caseiro', 'simples', 'tradicional',
]);

// Vocabulário culinário brasileiro para correção automática de erros de digitação (ex: tirta -> torta)
const CULINARY_DICTIONARY: string[] = [
  'torta', 'frango', 'carne', 'peixe', 'sardinha', 'atum', 'ovo', 'ovos',
  'arroz', 'feijao', 'macarrao', 'macarronada', 'lasanha', 'strogonoff', 'estrogonofe',
  'empada', 'empadao', 'escondidinho', 'panqueca', 'coxinha', 'pastel', 'esfiha',
  'feijoada', 'galinhada', 'carreteiro', 'baiao', 'farofa', 'pure', 'batata',
  'mandioca', 'aipim', 'cuscuz', 'tapioca', 'crepioca', 'omelete', 'pao',
  'queijo', 'presunto', 'mortadela', 'calabresa', 'linguica', 'salsicha', 'bacon',
  'bisteca', 'bife', 'moida', 'desfiado', 'cozido', 'grelhado', 'assado', 'frito',
  'bolo', 'fuba', 'milho', 'cenoura', 'chocolate', 'pudim', 'mingau', 'aveia',
  'canjica', 'vitamina', 'banana', 'maca', 'laranja', 'mamao', 'abacate', 'morango',
  'leite', 'cafe', 'manteiga', 'margarina', 'requeijao', 'iogurte',
  'sopa', 'canja', 'caldo', 'legumes', 'verduras', 'salada', 'tomate', 'cebola',
  'abobora', 'chuchu', 'couve', 'salpicao', 'maionese', 'sanduiche', 'misto',
  'pizza', 'hamburguer', 'biscoito', 'bolacha', 'farinha', 'acucar', 'coco',
  'suco', 'refresco', 'refrigerante', 'guarana', 'cha', 'cappuccino', 'expresso',
  'achocolatado', 'energetico', 'isotonico', 'cerveja', 'vinho', 'agua',
  'limonada', 'maracuja', 'caju', 'acerola', 'goiaba', 'uva', 'melancia',
  'abacaxi', 'detox', 'shake', 'smoothie', 'zero', 'desnatado', 'integral', 'garapa',
];

const SOLID_OVERRIDE_WORDS = [
  'bolo', 'torta', 'pudim', 'doce', 'pao', 'biscoito', 'bolacha', 'sorvete',
  'picole', 'mousse', 'brigadeiro', 'pavê', 'pave', 'barra', 'balinha',
  'bala', 'chiclete', 'pacoca', 'sopa', 'canja', 'risoto', 'feijao', 'arroz',
];

const LIQUID_WORDS = new Set([
  'suco', 'refresco', 'refrigerante', 'coca', 'guarana', 'fanta', 'pepsi',
  'sprite', 'soda', 'cha', 'cafe', 'cappuccino', 'expresso', 'espresso',
  'leite', 'vitamina', 'smoothie', 'shake', 'achocolatado', 'toddynho',
  'nescau', 'energetico', 'isotonico', 'gatorade', 'tonica', 'kombucha',
  'cerveja', 'chopp', 'vinho', 'limonada', 'laranjada', 'garapa',
  'milkshake', 'bebida', 'kefir', 'yakult',
]);

function isLiquidText(normText: string, words: string[]): boolean {
  if (SOLID_OVERRIDE_WORDS.some((sw) => words.includes(sw) || normText.includes(sw))) {
    return false;
  }
  if (
    normText.includes('agua de coco') ||
    normText.includes('agua com gas') ||
    normText.includes('agua tonica') ||
    normText.includes('caldo de cana') ||
    normText.includes('iogurte liquido') ||
    normText.includes('bebida lactea') ||
    normText.includes('leite vegetal') ||
    normText.includes('leite de coco') ||
    normText.includes('leite de soja') ||
    normText.includes('leite de aveia') ||
    normText.includes('leite de amendoas')
  ) {
    return true;
  }
  return words.some((w) => LIQUID_WORDS.has(w));
}

function isProductLiquid(product: OpenFoodFactsProduct, fallbackHint = false): boolean {
  const titleNorm = normalizeSearchText(product.product_name_pt || product.product_name || '');
  const titleWords = titleNorm.split(/[^a-z0-9]+/).filter(Boolean);
  if (SOLID_OVERRIDE_WORDS.some((sw) => titleWords.includes(sw))) {
    return false;
  }
  if (isLiquidText(titleNorm, titleWords)) {
    return true;
  }

  const cats = Array.isArray(product.categories_tags)
    ? product.categories_tags.join(' ').toLowerCase()
    : '';
  if (
    cats.includes('beverage') ||
    cats.includes('beverages') ||
    cats.includes('waters') ||
    cats.includes('juices') ||
    cats.includes('sodas') ||
    cats.includes('coffees') ||
    cats.includes('teas') ||
    cats.includes('milks') ||
    cats.includes('drinks') ||
    cats.includes('bebidas')
  ) {
    return true;
  }

  const qtyField = normalizeSearchText(`${product.quantity || ''} ${product.serving_size || ''}`);
  if (/\b\d+([.,]\d+)?\s*(ml|cl|l)\b/.test(qtyField)) {
    return true;
  }

  return fallbackHint;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }
  return dp[m][n];
}

function correctSingleToken(token: string): string {
  if (token.length < 4 || CULINARY_DICTIONARY.includes(token)) return token;
  let bestWord = token;
  let bestDist = Infinity;
  const maxAllowed = token.length >= 7 ? 2 : 1;

  for (const dictWord of CULINARY_DICTIONARY) {
    if (Math.abs(dictWord.length - token.length) > maxAllowed) continue;
    const dist = levenshtein(token, dictWord);
    if (dist <= maxAllowed && dist < bestDist) {
      bestDist = dist;
      bestWord = dictWord;
    }
  }
  return bestWord;
}

function normalizeAndCorrectQuery(rawQuery: string): {
  correctedNorm: string;
  displayLabel: string;
  wasCorrected: boolean;
  meaningfulWords: string[];
} {
  const rawNorm = normalizeSearchText(rawQuery);
  const rawTokens = rawNorm.split(/[^a-z0-9]+/).filter(Boolean);
  const filteredTokens = rawTokens.filter(
    (t) => t !== 'receita' && t !== 'receitas',
  );
  const workingTokens = filteredTokens.length > 0 ? filteredTokens : rawTokens;

  const correctedTokens = workingTokens.map((t) =>
    STOP_WORDS.has(t) ? t : correctSingleToken(t),
  );

  const correctedNorm = correctedTokens.join(' ').trim();
  const wasCorrected = correctedNorm !== workingTokens.join(' ').trim();
  const meaningfulWords = correctedTokens.filter(
    (w) => w.length >= 2 && !STOP_WORDS.has(w),
  );

  const rawWordsDisplay = correctedTokens.join(' ').trim();
  const displayLabel =
    rawWordsDisplay.charAt(0).toUpperCase() + rawWordsDisplay.slice(1);

  return {
    correctedNorm,
    displayLabel,
    wasCorrected,
    meaningfulWords,
  };
}

function isBrazilProduct(product: OpenFoodFactsProduct): boolean {
  const countriesTags = Array.isArray(product.countries_tags) ? product.countries_tags.join(' ') : '';
  const countriesText = normalizeSearchText(product.countries || countriesTags);
  const lc = normalizeSearchText(product.lc || '');
  const code = String(product.code || '');
  return (
    countriesText.includes('brazil') ||
    countriesText.includes('brasil') ||
    lc === 'pt' ||
    code.startsWith('789') ||
    code.startsWith('790')
  );
}

interface OnlineFoodAverage {
  count: number;
  brCount: number;
  isLiquid: boolean;
  calPer100: number;
  protPer100: number;
  carbPer100: number;
  fatPer100: number;
}

async function fetchOpenFoodFactsAverage(
  searchQuery: string,
  meaningfulWords: string[],
  isLiquidHint: boolean,
): Promise<OnlineFoodAverage | null> {
  const endpoints = [
    `https://br.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(searchQuery)}&search_simple=1&action=process&json=1&page_size=24&fields=code,product_name,product_name_pt,countries,countries_tags,categories_tags,quantity,serving_size,lc,nutriments`,
    `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(searchQuery)}&search_simple=1&action=process&json=1&page_size=24&fields=code,product_name,product_name_pt,countries,countries_tags,categories_tags,quantity,serving_size,lc,nutriments`,
  ];

  const matchedSamples: {
    kcal: number;
    prot: number;
    carb: number;
    fat: number;
    brMatch: boolean;
    liquidMatch: boolean;
    score: number;
  }[] = [];

  for (let idx = 0; idx < endpoints.length; idx++) {
    const isDedicatedBrEndpoint = idx === 0;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(endpoints[idx], { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!res.ok) continue;

      const data = (await res.json()) as { products?: OpenFoodFactsProduct[] };
      const products = Array.isArray(data.products) ? data.products : [];

      for (const p of products) {
        const n = p.nutriments || {};
        const rawKcal = n['energy-kcal_100g'] ?? n['energy-kcal'];
        if (rawKcal === undefined || rawKcal === null || rawKcal === '') continue;
        const kcal = Number(rawKcal);
        if (!Number.isFinite(kcal) || kcal > 900) continue;

        const liquidMatch = isProductLiquid(p, isLiquidHint);
        const minAllowedKcal = liquidMatch ? 0 : 12;
        if (kcal < minAllowedKcal) continue;

        const rawTitle = (p.product_name_pt || p.product_name || '').trim();
        if (!rawTitle) continue;

        const catText = Array.isArray(p.categories_tags) ? p.categories_tags.join(' ') : '';
        const normTitle = normalizeSearchText(rawTitle);
        const normAll = normalizeSearchText(`${rawTitle} ${catText}`);

        if (meaningfulWords.length > 0) {
          const titleHits = meaningfulWords.filter((w) => normTitle.includes(w)).length;
          const allHits = meaningfulWords.filter((w) => normAll.includes(w)).length;

          // Exige que todas as palavras principais batam para 1-2 termos (evita "torta de frango" cair em "peito de frango")
          const minRequired =
            meaningfulWords.length <= 2
              ? meaningfulWords.length
              : Math.ceil(meaningfulWords.length * 0.75);

          if (allHits < minRequired || titleHits === 0) continue;

          const prot = Math.max(0, Number(n.proteins_100g || 0));
          const carb = Math.max(0, Number(n.carbohydrates_100g || 0));
          const fat = Math.max(0, Number(n.fat_100g || 0));
          const brMatch = isDedicatedBrEndpoint || isBrazilProduct(p);

          matchedSamples.push({
            kcal,
            prot,
            carb,
            fat,
            brMatch,
            liquidMatch,
            score: titleHits * 2 + (brMatch ? 1 : 0) + (liquidMatch === isLiquidHint ? 1 : 0),
          });
        }
      }

      if (matchedSamples.length >= 6) break;
    } catch {
      // Continua para o próximo endpoint ou fallback local
    }
  }

  if (matchedSamples.length === 0) return null;

  matchedSamples.sort((a, b) => b.score - a.score);
  let top = matchedSamples.slice(0, 8);

  // Remove outliers extremos se houver pelo menos 4 amostras
  if (top.length >= 4) {
    const sortedByKcal = [...top].sort((a, b) => a.kcal - b.kcal);
    top = sortedByKcal.slice(1, sortedByKcal.length - 1);
  }

  const count = top.length;
  const brCount = top.filter((s) => s.brMatch).length;
  const liquidCount = top.filter((s) => s.liquidMatch).length;
  const avg = (key: 'kcal' | 'prot' | 'carb' | 'fat') =>
    top.reduce((acc, s) => acc + s[key], 0) / count;

  return {
    count,
    brCount,
    isLiquid: isLiquidHint || liquidCount >= Math.ceil(count / 2),
    calPer100: Math.round(avg('kcal')),
    protPer100: Math.round(avg('prot') * 10) / 10,
    carbPer100: Math.round(avg('carb') * 10) / 10,
    fatPer100: Math.round(avg('fat') * 10) / 10,
  };
}

function scoreKeywordMatch(qNorm: string, qWords: string[], list: FoodCatalogItem[]): FoodCatalogItem | null {
  let bestItem: FoodCatalogItem | null = null;
  let bestScore = 0;

  for (const item of list) {
    for (const kw of item.keywords || []) {
      const kwNorm = normalizeSearchText(kw);
      const kwWords = kwNorm.split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
      if (kwWords.length === 0) continue;

      if (qNorm === kwNorm) {
        return item;
      }

      const allKwWordsInQuery = kwWords.every((w) => qWords.includes(w) || qNorm.includes(w));
      if (allKwWordsInQuery) {
        const extraQueryPenalty = Math.abs(qWords.length - kwWords.length) * 0.1;
        const score = kwWords.length * 10 - extraQueryPenalty;
        if (score > bestScore) {
          bestScore = score;
          bestItem = item;
        }
      }
    }
  }

  return bestItem;
}

const INGREDIENT_BASE_MAP: Record<string, { cal: number; prot: number; carb: number; fat: number; weight: number }> = {
  torta: { cal: 270, prot: 5.5, carb: 32.0, fat: 13.0, weight: 1.4 },
  empada: { cal: 310, prot: 6.0, carb: 33.0, fat: 17.0, weight: 1.4 },
  empadao: { cal: 300, prot: 6.0, carb: 32.0, fat: 16.0, weight: 1.4 },
  bolo: { cal: 325, prot: 5.0, carb: 50.0, fat: 11.5, weight: 1.5 },
  panqueca: { cal: 215, prot: 6.5, carb: 28.0, fat: 8.2, weight: 1.3 },
  pastel: { cal: 320, prot: 6.5, carb: 35.0, fat: 17.0, weight: 1.3 },
  sopa: { cal: 52, prot: 2.0, carb: 8.0, fat: 1.2, weight: 1.3 },
  caldo: { cal: 48, prot: 2.0, carb: 7.0, fat: 1.1, weight: 1.3 },
  vitamina: { cal: 65, prot: 2.8, carb: 9.0, fat: 2.0, weight: 1.2 },
  mingau: { cal: 95, prot: 3.2, carb: 15.0, fat: 2.2, weight: 1.2 },
  frango: { cal: 165, prot: 29.0, carb: 0.0, fat: 4.5, weight: 1.0 },
  carne: { cal: 215, prot: 27.0, carb: 0.0, fat: 11.5, weight: 1.0 },
  sardinha: { cal: 195, prot: 24.0, carb: 0.0, fat: 10.5, weight: 1.0 },
  atum: { cal: 145, prot: 26.0, carb: 0.0, fat: 4.0, weight: 1.0 },
  peixe: { cal: 140, prot: 23.0, carb: 0.0, fat: 4.5, weight: 1.0 },
  calabresa: { cal: 310, prot: 15.0, carb: 2.5, fat: 26.0, weight: 0.9 },
  linguica: { cal: 280, prot: 15.0, carb: 2.5, fat: 23.0, weight: 0.9 },
  presunto: { cal: 145, prot: 16.5, carb: 2.0, fat: 7.5, weight: 0.8 },
  queijo: { cal: 320, prot: 22.0, carb: 3.0, fat: 24.5, weight: 0.8 },
  requeijao: { cal: 255, prot: 9.5, carb: 3.5, fat: 22.5, weight: 0.7 },
  ovo: { cal: 145, prot: 12.6, carb: 1.0, fat: 9.8, weight: 0.9 },
  arroz: { cal: 128, prot: 2.5, carb: 28.0, fat: 0.3, weight: 1.0 },
  feijao: { cal: 77, prot: 4.7, carb: 13.8, fat: 0.5, weight: 1.0 },
  macarrao: { cal: 115, prot: 3.8, carb: 22.5, fat: 0.8, weight: 1.0 },
  batata: { cal: 65, prot: 1.2, carb: 14.5, fat: 0.2, weight: 1.0 },
  mandioca: { cal: 125, prot: 0.6, carb: 30.1, fat: 0.3, weight: 1.0 },
  aipim: { cal: 125, prot: 0.6, carb: 30.1, fat: 0.3, weight: 1.0 },
  cuscuz: { cal: 113, prot: 2.2, carb: 25.3, fat: 0.7, weight: 1.0 },
  milho: { cal: 98, prot: 3.2, carb: 21.0, fat: 1.1, weight: 0.8 },
  fuba: { cal: 350, prot: 7.2, carb: 76.0, fat: 1.8, weight: 0.9 },
  aveia: { cal: 394, prot: 13.9, carb: 66.6, fat: 8.5, weight: 0.7 },
  cenoura: { cal: 34, prot: 1.0, carb: 7.7, fat: 0.2, weight: 0.7 },
  abobora: { cal: 36, prot: 1.1, carb: 8.5, fat: 0.1, weight: 0.7 },
  legumes: { cal: 34, prot: 1.0, carb: 7.5, fat: 0.2, weight: 0.8 },
  banana: { cal: 95, prot: 1.2, carb: 24.5, fat: 0.2, weight: 0.9 },
  abacate: { cal: 160, prot: 2.0, carb: 8.5, fat: 14.7, weight: 0.9 },
  mamao: { cal: 43, prot: 0.5, carb: 11.0, fat: 0.1, weight: 0.9 },
  maca: { cal: 56, prot: 0.3, carb: 15.0, fat: 0.1, weight: 0.9 },
  leite: { cal: 60, prot: 3.2, carb: 4.6, fat: 3.2, weight: 1.0 },
  suco: { cal: 46, prot: 0.4, carb: 11.0, fat: 0.1, weight: 1.5 },
  refresco: { cal: 42, prot: 0.1, carb: 10.5, fat: 0.0, weight: 1.4 },
  limonada: { cal: 35, prot: 0.2, carb: 8.5, fat: 0.0, weight: 1.4 },
  refrigerante: { cal: 42, prot: 0.0, carb: 10.6, fat: 0.0, weight: 1.5 },
  guarana: { cal: 40, prot: 0.0, carb: 10.0, fat: 0.0, weight: 1.5 },
  cha: { cal: 15, prot: 0.0, carb: 3.8, fat: 0.0, weight: 1.4 },
  cafe: { cal: 20, prot: 0.5, carb: 3.5, fat: 0.3, weight: 1.2 },
  cappuccino: { cal: 75, prot: 2.5, carb: 10.5, fat: 2.4, weight: 1.4 },
  achocolatado: { cal: 79, prot: 2.3, carb: 13.5, fat: 1.8, weight: 1.4 },
  energetico: { cal: 45, prot: 0.0, carb: 11.0, fat: 0.0, weight: 1.4 },
  isotonico: { cal: 24, prot: 0.0, carb: 6.0, fat: 0.0, weight: 1.4 },
  cerveja: { cal: 43, prot: 0.3, carb: 3.5, fat: 0.0, weight: 1.4 },
  vinho: { cal: 83, prot: 0.1, carb: 2.6, fat: 0.0, weight: 1.4 },
  iogurte: { cal: 66, prot: 2.8, carb: 10.2, fat: 1.5, weight: 1.2 },
  agua: { cal: 10, prot: 0.0, carb: 2.5, fat: 0.0, weight: 1.2 },
  laranja: { cal: 45, prot: 0.9, carb: 11.2, fat: 0.1, weight: 0.9 },
  uva: { cal: 67, prot: 0.6, carb: 17.0, fat: 0.2, weight: 0.9 },
  maracuja: { cal: 68, prot: 2.2, carb: 12.3, fat: 2.1, weight: 0.9 },
  abacaxi: { cal: 48, prot: 0.9, carb: 12.3, fat: 0.1, weight: 0.9 },
  melancia: { cal: 33, prot: 0.9, carb: 8.1, fat: 0.0, weight: 0.9 },
  goiaba: { cal: 54, prot: 1.1, carb: 13.0, fat: 0.4, weight: 0.9 },
  morango: { cal: 32, prot: 0.7, carb: 7.7, fat: 0.3, weight: 0.9 },
  chocolate: { cal: 530, prot: 5.5, carb: 58.0, fat: 30.0, weight: 0.5 },
  coco: { cal: 354, prot: 3.3, carb: 15.2, fat: 33.5, weight: 0.5 },
};

function estimateRecipeFromIngredients(
  words: string[],
  displayLabel: string,
  isLiquid: boolean,
): FoodCatalogItem | null {
  const matched = words.filter((w) => Boolean(INGREDIENT_BASE_MAP[w]));
  if (matched.length === 0) return null;

  let weightSum = 0;
  let calSum = 0;
  let protSum = 0;
  let carbSum = 0;
  let fatSum = 0;

  for (const w of matched) {
    const ing = INGREDIENT_BASE_MAP[w];
    calSum += ing.cal * ing.weight;
    protSum += ing.prot * ing.weight;
    carbSum += ing.carb * ing.weight;
    fatSum += ing.fat * ing.weight;
    weightSum += ing.weight;
  }

  return {
    id: `searched_comp_${Date.now()}`,
    name: isLiquid ? `${displayLabel} (média por 100ml)` : `${displayLabel} (média da receita)`,
    unit: isLiquid ? 'ml' : 'g',
    step: 50,
    quick: isLiquid ? [100, 200, 300, 500] : [80, 120, 150, 200],
    calPer100: Math.round(calSum / weightSum),
    protPer100: Math.round((protSum / weightSum) * 10) / 10,
    carbPer100: Math.round((carbSum / weightSum) * 10) / 10,
    fatPer100: Math.round((fatSum / weightSum) * 10) / 10,
  };
}

export interface FoodSearchResult {
  item: FoodCatalogItem;
  statusMessage: string;
  statusType: 'success' | 'error';
  defaultQuantity: number;
}

export async function searchFoodWithAI(query: string): Promise<FoodSearchResult> {
  const { correctedNorm, displayLabel, wasCorrected, meaningfulWords } =
    normalizeAndCorrectQuery(query);
  const queryIsLiquid = isLiquidText(correctedNorm, meaningfulWords);

  const correctionPrefix = wasCorrected
    ? `Corrigido para "${displayLabel}" · `
    : '';

  // 1. Verifica receitas caseiras conhecidas, líquidos e alimentos simples
  const recipeMatch = scoreKeywordMatch(correctedNorm, meaningfulWords, RECIPE_AVERAGES);
  const genericAvg =
    meaningfulWords.length <= 3
      ? scoreKeywordMatch(correctedNorm, meaningfulWords, GENERIC_FOOD_AVERAGES)
      : null;
  const localFallback = scoreKeywordMatch(correctedNorm, meaningfulWords, LOCAL_AI_FOOD_FALLBACK);

  // 2. Se for um líquido conhecido ou alimento simples de 1 palavra já padronizado, usa média direta com unidade correta
  if (genericAvg && !recipeMatch && (meaningfulWords.length === 1 || genericAvg.unit === 'ml')) {
    const item: FoodCatalogItem = { ...genericAvg, id: `searched_avg_${Date.now()}` };
    const unitLabel = item.unit === 'ml' ? '100ml' : item.unit === 'un' ? 'un.' : '100g';
    const defaultQty = item.unit === 'ml' ? 200 : genericAvg.quick[1] || genericAvg.quick[0] || 100;
    return {
      item,
      defaultQuantity: defaultQty,
      statusType: 'success',
      statusMessage: `${correctionPrefix}Média nutricional salva na lista: ${item.name} (${item.calPer100} kcal/${unitLabel} · P: ${item.protPer100}g · C: ${item.carbPer100}g · G: ${item.fatPer100}g).`,
    };
  }

  // 3. Busca na internet e calcula a média de múltiplos resultados correspondentes
  const onlineAvg = await fetchOpenFoodFactsAverage(
    correctedNorm,
    meaningfulWords,
    queryIsLiquid,
  );

  if (onlineAvg) {
    const resolvedLiquid = onlineAvg.isLiquid || queryIsLiquid;
    const unit = resolvedLiquid ? 'ml' : 'g';
    const unitTag = resolvedLiquid ? '100ml' : '100g';
    const quick = resolvedLiquid ? [100, 200, 300, 500] : [50, 100, 150, 200];
    const defaultQty = resolvedLiquid ? 200 : 100;

    // Se também houver receita caseira correspondente e poucos resultados online, pondera com a média da receita
    if (recipeMatch && onlineAvg.count < 3) {
      const recipeUnit = recipeMatch.unit === 'ml' || resolvedLiquid ? 'ml' : 'g';
      const blended: FoodCatalogItem = {
        id: `searched_blend_${Date.now()}`,
        name: `${displayLabel} (média)`,
        unit: recipeUnit,
        step: 50,
        quick: recipeUnit === 'ml' ? [100, 200, 300, 500] : recipeMatch.quick,
        calPer100: Math.round((onlineAvg.calPer100 + recipeMatch.calPer100) / 2),
        protPer100: Math.round(((onlineAvg.protPer100 + recipeMatch.protPer100) / 2) * 10) / 10,
        carbPer100: Math.round(((onlineAvg.carbPer100 + recipeMatch.carbPer100) / 2) * 10) / 10,
        fatPer100: Math.round(((onlineAvg.fatPer100 + recipeMatch.fatPer100) / 2) * 10) / 10,
      };
      return {
        item: blended,
        defaultQuantity: recipeUnit === 'ml' ? 200 : 100,
        statusType: 'success',
        statusMessage: `${correctionPrefix}Média calculada (internet + receita caseira): ${blended.name} (${blended.calPer100} kcal/${recipeUnit === 'ml' ? '100ml' : '100g'} · P: ${blended.protPer100}g · C: ${blended.carbPer100}g · G: ${blended.fatPer100}g).`,
      };
    }

    const averagedItem: FoodCatalogItem = {
      id: `searched_net_${Date.now()}`,
      name: `${displayLabel} (média)`,
      unit,
      step: 50,
      quick,
      calPer100: onlineAvg.calPer100,
      protPer100: onlineAvg.protPer100,
      carbPer100: onlineAvg.carbPer100,
      fatPer100: onlineAvg.fatPer100,
    };
    return {
      item: averagedItem,
      defaultQuantity: defaultQty,
      statusType: 'success',
      statusMessage: `${correctionPrefix}Média de ${onlineAvg.count} ${onlineAvg.count === 1 ? 'resultado encontrado' : 'resultados encontrados'} na internet: ${averagedItem.name} (${averagedItem.calPer100} kcal/${unitTag} · P: ${averagedItem.protPer100}g · C: ${averagedItem.carbPer100}g · G: ${averagedItem.fatPer100}g).`,
    };
  }

  // 4. Receita caseira brasileira (quando a internet não tem ou está offline)
  if (recipeMatch) {
    const item: FoodCatalogItem = { ...recipeMatch, id: `searched_rec_${Date.now()}` };
    const unitTag = item.unit === 'ml' ? '100ml' : '100g';
    return {
      item,
      defaultQuantity: item.unit === 'ml' ? 200 : recipeMatch.quick[1] || recipeMatch.quick[0] || 100,
      statusType: 'success',
      statusMessage: `${correctionPrefix}Média de receita caseira salva na lista: ${item.name} (${item.calPer100} kcal/${unitTag} · P: ${item.protPer100}g · C: ${item.carbPer100}g · G: ${item.fatPer100}g).`,
    };
  }

  // 5. Fallback local específico
  if (localFallback || genericAvg) {
    const chosen = localFallback || genericAvg!;
    const item: FoodCatalogItem = { ...chosen, id: `searched_local_${Date.now()}` };
    const unitTag = item.unit === 'un' ? 'un.' : item.unit === 'ml' ? '100ml' : '100g';
    return {
      item,
      defaultQuantity: item.unit === 'ml' ? 200 : chosen.quick[0] || 100,
      statusType: 'success',
      statusMessage: `${correctionPrefix}Média salva na lista: ${item.name} (${item.calPer100} kcal por ${unitTag}).`,
    };
  }

  // 6. Composição automática por ingredientes da receita ou bebida
  const composed = estimateRecipeFromIngredients(meaningfulWords, displayLabel, queryIsLiquid);
  if (composed) {
    const unitTag = composed.unit === 'ml' ? '100ml' : '100g';
    return {
      item: composed,
      defaultQuantity: composed.unit === 'ml' ? 200 : 100,
      statusType: 'success',
      statusMessage: `${correctionPrefix}Média calculada pelos ingredientes: ${composed.name} (${composed.calPer100} kcal/${unitTag} · P: ${composed.protPer100}g · C: ${composed.carbPer100}g · G: ${composed.fatPer100}g).`,
    };
  }

  // 7. Último recurso caso não haja nenhum termo reconhecido
  const fallbackCalories = queryIsLiquid ? 45 : 180;
  const fallbackUnit = queryIsLiquid ? 'ml' : 'g';
  const estimated: FoodCatalogItem = {
    id: `searched_est_${Date.now()}`,
    name: `${query.trim()} (média estimada)`,
    unit: fallbackUnit,
    step: 50,
    quick: queryIsLiquid ? [100, 200, 300, 500] : [50, 100, 150, 200],
    calPer100: fallbackCalories,
    protPer100: queryIsLiquid ? 0.5 : 6,
    carbPer100: queryIsLiquid ? 10 : 22,
    fatPer100: queryIsLiquid ? 0.2 : 7,
  };
  return {
    item: estimated,
    defaultQuantity: queryIsLiquid ? 200 : 100,
    statusType: 'error',
    statusMessage: `Não encontramos "${query}" na base online nem como receita conhecida. Aplicada média estimada de ${fallbackCalories} kcal/100${fallbackUnit} — ajuste ou use "+ Alimento manual".`,
  };
}

export async function lookupFoodByBarcode(barcode: string): Promise<FoodSearchResult> {
  const cleanCode = String(barcode || '').replace(/\D/g, '').trim();
  if (cleanCode.length < 8) {
    return {
      item: {
        id: `barcode_invalid_${Date.now()}`,
        name: 'Produto não identificado',
        unit: 'g',
        step: 50,
        quick: [50, 100, 150, 200],
        calPer100: 150,
        protPer100: 5,
        carbPer100: 20,
        fatPer100: 5,
      },
      defaultQuantity: 100,
      statusType: 'error',
      statusMessage: 'Código de barras inválido. Use um código EAN/UPC com pelo menos 8 dígitos.',
    };
  }

  const urls = [
    `https://br.openfoodfacts.org/api/v2/product/${encodeURIComponent(cleanCode)}.json?fields=code,product_name,product_name_pt,categories_tags,quantity,serving_size,nutriments,serving_quantity`,
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(cleanCode)}.json?fields=code,product_name,product_name_pt,categories_tags,quantity,serving_size,nutriments,serving_quantity`,
  ];

  for (const url of urls) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!res.ok) continue;

      const data = (await res.json()) as { status?: number; product?: OpenFoodFactsProduct };
      const p = data?.product;
      if (!p || data.status === 0) continue;

      const n = p.nutriments || {};
      const liquidProduct = isProductLiquid(p, false);
      const rawKcal = n['energy-kcal_100g'];
      let kcal = rawKcal !== undefined && rawKcal !== '' ? Number(rawKcal) : -1;
      let prot = Number(n.proteins_100g || 0);
      let carb = Number(n.carbohydrates_100g || 0);
      let fat = Number(n.fat_100g || 0);

      // Se só vier por porção e houver tamanho de porção, converte para 100g/100ml
      const servingQty = Number(p.serving_quantity || 0);
      if (kcal < 0 && n['energy-kcal_serving'] !== undefined && servingQty > 0) {
        const factor = 100 / servingQty;
        kcal = Number(n['energy-kcal_serving'] || 0) * factor;
        prot = Number(n.proteins_serving || 0) * factor;
        carb = Number(n.carbohydrates_serving || 0) * factor;
        fat = Number(n.fat_serving || 0) * factor;
      } else if (kcal < 0 && n['energy-kcal'] !== undefined) {
        kcal = Number(n['energy-kcal']);
      }

      const minValidKcal = liquidProduct ? 0 : 1;
      if (!Number.isFinite(kcal) || kcal < minValidKcal || kcal > 950) continue;

      const rawName = (p.product_name_pt || p.product_name || `Produto ${cleanCode}`).trim();
      const unit = liquidProduct ? 'ml' : 'g';
      const item: FoodCatalogItem = {
        id: `barcode_${cleanCode}_${Date.now()}`,
        name: rawName,
        unit,
        step: 50,
        quick: liquidProduct ? [100, 200, 300, 500] : [50, 100, 150, 200],
        calPer100: Math.round(kcal),
        protPer100: Math.round(Math.max(0, prot) * 10) / 10,
        carbPer100: Math.round(Math.max(0, carb) * 10) / 10,
        fatPer100: Math.round(Math.max(0, fat) * 10) / 10,
      };

      const defaultQty =
        servingQty >= 10 && servingQty <= 600
          ? Math.round(servingQty)
          : liquidProduct
            ? 200
            : 100;

      return {
        item,
        defaultQuantity: defaultQty,
        statusType: 'success',
        statusMessage: `Código ${cleanCode} encontrado e salvo na lista: ${item.name} (${item.calPer100} kcal/100${unit} · P: ${item.protPer100}g · C: ${item.carbPer100}g · G: ${item.fatPer100}g).`,
      };
    } catch {
      // Tenta próximo endpoint
    }
  }

  return {
    item: {
      id: `barcode_notfound_${cleanCode}_${Date.now()}`,
      name: `Produto ${cleanCode}`,
      unit: 'g',
      step: 50,
      quick: [50, 100, 150, 200],
      calPer100: 150,
      protPer100: 5,
      carbPer100: 20,
      fatPer100: 5,
    },
    defaultQuantity: 100,
    statusType: 'error',
    statusMessage: `Código ${cleanCode} não encontrado na base OpenFoodFacts. Você pode pesquisar pelo nome do alimento ou usar "+ Alimento manual".`,
  };
}
