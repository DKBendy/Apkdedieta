import { FOOD_CATALOG, GENERIC_FOOD_AVERAGES } from '../data/foods';
import type { FoodCatalogItem, FoodUnit, MealCategory } from '../types/nutriflow';
import { normalizeSearchText } from './calculations';
import { isRunningInCapacitorNative } from './notifications';

export interface AnalyzedMealItem {
  id: string;
  selected: boolean;
  name: string;
  quantity: number;
  unit: FoodUnit;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface MealAnalysisResult {
  items: AnalyzedMealItem[];
  summary?: string;
  source: 'gemini_ai' | 'offline_parser';
  errorMessage?: string;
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
    keywords: ['azeite', 'azeite de oliva'],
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
    const candidates = [normalizeSearchText(item.name), ...(item.keywords || []).map(normalizeSearchText)];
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
        .filter((w) => w.length >= 3 && !['com', 'sem', 'media', 'cozido', 'grelhado', 'unidade'].includes(w));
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
): number {
  const normalized = parsePortugueseNumberWords(clauseNorm);

  const explicitMass = /(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gramas?|ml|l|litros?)\b/.exec(normalized);
  if (explicitMass) {
    const num = Number(explicitMass[1].replace(',', '.'));
    const unitRaw = explicitMass[2];
    if (Number.isFinite(num) && num > 0) {
      if (unitRaw === 'kg' || unitRaw === 'l' || unitRaw.startsWith('litro')) {
        return Math.round(num * 1000);
      }
      return Math.round(num * 10) / 10;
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
      return Math.max(0.5, Math.round(count * 10) / 10);
    }
    if (m.startsWith('col')) {
      const nameNorm = normalizeSearchText(template.name);
      if (nameNorm.includes('manteiga') || nameNorm.includes('requeijao') || nameNorm.includes('azeite')) {
        return Math.round(count * 15);
      }
      return Math.round(count * 25);
    }
    if (m.startsWith('concha')) return Math.round(count * 110);
    if (m.startsWith('copo')) return Math.round(count * 200);
    if (m.startsWith('xicara')) return Math.round(count * 150);
    if (m.startsWith('fatia')) return Math.round(count * 30);
    if (m.startsWith('prato')) return Math.round(count * 150);
    if (m.startsWith('escumadeira')) return Math.round(count * 80);
    if (m.startsWith('dose') || m.startsWith('scoop')) return Math.round(count * 30);
  }

  const leadingNum = /^\s*(\d+(?:[.,]\d+)?)\b/.exec(normalized);
  if (leadingNum) {
    const count = Number(leadingNum[1].replace(',', '.'));
    if (Number.isFinite(count) && count > 0) {
      if (template.unit === 'un') return Math.min(20, count);
      if (count <= 10) {
        return template.unit === 'ml' ? Math.round(count * 200) : Math.round(count * 100);
      }
      return Math.min(1500, Math.round(count));
    }
  }

  if (template.unit === 'un') return template.quick?.[0] || 1;
  if (template.unit === 'ml') return template.quick?.[1] || 200;
  return template.quick?.[1] || 100;
}

export function parsePortugueseMealTextOffline(
  rawText: string,
  catalog: FoodCatalogItem[],
): AnalyzedMealItem[] {
  const normalizedInput = normalizeSearchText(rawText);
  if (!normalizedInput) return [];

  const clauses = normalizedInput
    .split(/(?:,|;|\n|\s+\+\s+|\s+e\s+(?=\d|um|uma|dois|duas|tres|meio|meia|cafe|pao|arroz|feijao|frango|ovo|salada|suco|leite|banana|requeijao|queijo)|\s+com\s+(?=requeijao|manteiga|queijo|ovo|ovos|leite|aveia|salada|feijao))/g)
    .map((c) => c.trim())
    .filter((c) => c.length >= 2);

  const items: AnalyzedMealItem[] = [];
  const usedKeys = new Set<string>();

  clauses.forEach((clause, idx) => {
    const match = findBestLocalCatalogMatch(clause, catalog);
    if (!match) return;

    const quantity = extractQuantityFromClause(clause, match);
    const factor = match.unit === 'un' ? quantity : quantity / 100;
    const dedupeKey = `${match.id}_${quantity}`;
    if (usedKeys.has(dedupeKey)) return;
    usedKeys.add(dedupeKey);

    items.push({
      id: `ai_local_${Date.now()}_${idx}`,
      selected: true,
      name: match.name.replace(/\s*\(média[^)]*\)/gi, '').trim(),
      quantity,
      unit: match.unit,
      calories: Math.round(match.calPer100 * factor),
      protein: Math.round(match.protPer100 * factor * 10) / 10,
      carbs: Math.round(match.carbPer100 * factor * 10) / 10,
      fat: Math.round(match.fatPer100 * factor * 10) / 10,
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
}): Promise<MealAnalysisResult> {
  const cleanText = (params.text || '').trim();
  const hasImage = Boolean(params.imagePayload?.base64);

  if (!cleanText && !hasImage) {
    return {
      items: [],
      source: 'offline_parser',
      errorMessage: 'Digite os alimentos ou selecione uma foto da refeição.',
    };
  }

  // No APK Android nativo (WebView offline local), não existe servidor Node em https://localhost
  if (isRunningInCapacitorNative()) {
    if (cleanText) {
      const localItems = parsePortugueseMealTextOffline(cleanText, params.catalog);
      if (localItems.length > 0) {
        return {
          items: localItems,
          source: 'offline_parser',
          summary: `${localItems.length} ${localItems.length === 1 ? 'alimento identificado' : 'alimentos identificados'} pelo analisador local do dispositivo.`,
        };
      }
      return {
        items: [],
        source: 'offline_parser',
        errorMessage:
          'No APK offline, use nomes simples separados por vírgula (ex: "2 ovos cozidos, 1 pão francês, 150g frango").',
      };
    }

    return {
      items: [],
      source: 'offline_parser',
      errorMessage:
        'A análise de fotos da refeição por IA funciona na versão Web online do NutriFlow. No APK instalado, descreva sua refeição em texto logo acima!',
    };
  }

  try {
    const response = await fetch('/api/meals/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleanText || undefined,
        imageBase64: params.imagePayload?.base64,
        mimeType: params.imagePayload?.mimeType,
        mealHint: params.mealHint,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
      code?: string;
      summary?: string;
      items?: Array<{
        name: string;
        quantity: number;
        unit: FoodUnit;
        calories: number;
        protein: number;
        carbs: number;
        fat: number;
      }>;
    };

    if (!response.ok) {
      // Se faltou API key ou endpoint indisponível mas há texto, ainda podemos ajudar se for erro de rede;
      // se for erro HTTP explícito do servidor, informamos claramente e oferecemos o parser offline apenas se for indisponibilidade.
      if (cleanText && response.status >= 500) {
        const localFallback = parsePortugueseMealTextOffline(cleanText, params.catalog);
        if (localFallback.length > 0) {
          return {
            items: localFallback,
            source: 'offline_parser',
            summary:
              'Analisado localmente pelo catálogo TACO (serviço de IA indisponível no momento). Revise os itens abaixo:',
          };
        }
      }
      return {
        items: [],
        source: 'gemini_ai',
        errorMessage: data.error || 'Não foi possível analisar esta refeição agora.',
      };
    }

    const mapped: AnalyzedMealItem[] = (Array.isArray(data.items) ? data.items : []).map(
      (item, idx) => ({
        id: `ai_srv_${Date.now()}_${idx}`,
        selected: true,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        calories: item.calories,
        protein: item.protein,
        carbs: item.carbs,
        fat: item.fat,
      }),
    );

    return {
      items: mapped,
      summary: data.summary,
      source: 'gemini_ai',
    };
  } catch {
    if (cleanText) {
      const offlineItems = parsePortugueseMealTextOffline(cleanText, params.catalog);
      if (offlineItems.length > 0) {
        return {
          items: offlineItems,
          source: 'offline_parser',
          summary: 'Sem conexão com a internet — itens identificados pelo analisador local:',
        };
      }
    }
    return {
      items: [],
      source: 'offline_parser',
      errorMessage: hasImage
        ? 'Sem conexão com a internet para analisar fotos. Tente descrever o prato em texto.'
        : 'Não foi possível interpretar o texto offline. Tente listar os itens separados por vírgula (ex: "150g frango, 100g arroz").',
    };
  }
}
