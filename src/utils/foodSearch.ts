import { GENERIC_FOOD_AVERAGES, LOCAL_AI_FOOD_FALLBACK } from '../data/foods';
import type { FoodCatalogItem } from '../types/nutriflow';
import { normalizeSearchText } from './calculations';

interface OpenFoodFactsProduct {
  code?: string;
  product_name?: string;
  product_name_pt?: string;
  brands?: string;
  countries?: string;
  countries_tags?: string[];
  lc?: string;
  nutriments?: Record<string, number | string | undefined>;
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

function stripBrandFromProductName(productName: string, brands?: string): string {
  let clean = productName.trim();
  if (brands) {
    const brandList = brands
      .split(',')
      .map((b) => b.trim())
      .filter((b) => b.length >= 2);
    for (const brand of brandList) {
      const escaped = brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      clean = clean
        .replace(new RegExp(`^${escaped}\\s*[-–:|]\\s*`, 'i'), '')
        .replace(new RegExp(`\\s*[-–(|]\\s*${escaped}\\)?$`, 'i'), '')
        .trim();
    }
  }
  return clean || productName.trim();
}

async function fetchOpenFoodFactsBRFirst(
  query: string,
  qWords: string[],
): Promise<{ sourceLabel: string; item: FoodCatalogItem } | null> {
  const endpoints = [
    `https://br.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=12&fields=code,product_name,product_name_pt,brands,countries,countries_tags,lc,nutriments`,
    `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=15&fields=code,product_name,product_name_pt,brands,countries,countries_tags,lc,nutriments`,
  ];

  for (let idx = 0; idx < endpoints.length; idx++) {
    const isDedicatedBrEndpoint = idx === 0;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(endpoints[idx], { signal: controller.signal });
      clearTimeout(timeoutId);
      if (!res.ok) continue;

      const data = (await res.json()) as { products?: OpenFoodFactsProduct[] };
      const products = Array.isArray(data.products) ? data.products : [];

      const candidates = products
        .map((p) => {
          const n = p.nutriments || {};
          const kcal = Number(n['energy-kcal_100g'] || n['energy-kcal'] || 0);
          const rawName = `${p.product_name_pt || p.product_name || ''} ${p.brands || ''}`;
          const normName = normalizeSearchText(rawName);
          const matchesQuery = qWords.length === 0 || qWords.some((w) => normName.includes(w));
          const brMatch = isDedicatedBrEndpoint || isBrazilProduct(p);
          return { p, n, kcal, matchesQuery, brMatch };
        })
        .filter((item) => item.kcal > 0 && item.kcal <= 900 && (item.p.product_name_pt || item.p.product_name) && item.matchesQuery);

      const chosen = candidates.find((c) => c.brMatch) || (isDedicatedBrEndpoint ? null : candidates[0]);
      if (chosen) {
        const { p, n, kcal, brMatch } = chosen;
        const kcal100 = Math.round(kcal);
        const prot100 = Math.round(Number(n.proteins_100g || 0) * 10) / 10;
        const carb100 = Math.round(Number(n.carbohydrates_100g || 0) * 10) / 10;
        const fat100 = Math.round(Number(n.fat_100g || 0) * 10) / 10;
        const rawProdName = (p.product_name_pt || p.product_name || '').trim();
        const cleanName = stripBrandFromProductName(rawProdName, p.brands);

        return {
          sourceLabel: brMatch ? 'Base Brasil' : 'Base Nutricional',
          item: {
            id: `searched_${Date.now()}`,
            name: cleanName,
            unit: 'g',
            step: 50,
            quick: [50, 100, 150, 200],
            calPer100: kcal100,
            protPer100: prot100,
            carbPer100: carb100,
            fatPer100: fat100,
          },
        };
      }
    } catch {
      // Fall through
    }
  }
  return null;
}

function findGenericAverageMatch(qNorm: string): FoodCatalogItem | null {
  return (
    GENERIC_FOOD_AVERAGES.find((item) =>
      item.keywords?.some((kw) => qNorm.includes(normalizeSearchText(kw))),
    ) ||
    LOCAL_AI_FOOD_FALLBACK.find((item) =>
      item.keywords?.some((kw) => qNorm.includes(normalizeSearchText(kw))),
    ) ||
    null
  );
}

export interface FoodSearchResult {
  item: FoodCatalogItem;
  statusMessage: string;
  statusType: 'success' | 'error';
  defaultQuantity: number;
}

export async function searchFoodWithAI(query: string): Promise<FoodSearchResult> {
  const qNorm = normalizeSearchText(query);
  const qWords = qNorm.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
  const genericWords = [
    'de', 'da', 'do', 'das', 'dos', 'com', 'sem', 'peito', 'frango', 'carne',
    'arroz', 'feijao', 'ovo', 'pao', 'leite', 'batata', 'peixe', 'file',
    'cozido', 'grelhado', 'moida', 'desfiado', 'natural', 'integral',
  ];
  const hasSpecificTerms = qWords.some((w) => !genericWords.includes(w)) && qWords.length >= 2;

  const genericAvg = findGenericAverageMatch(qNorm);
  if (genericAvg && !hasSpecificTerms) {
    const item: FoodCatalogItem = { ...genericAvg, id: `searched_avg_${Date.now()}` };
    return {
      item,
      defaultQuantity: genericAvg.quick[1] || genericAvg.quick[0] || 100,
      statusType: 'success',
      statusMessage: `Adicionado à lista: ${item.name} (${item.calPer100} kcal · P: ${item.protPer100}g · C: ${item.carbPer100}g · G: ${item.fatPer100}g).`,
    };
  }

  const webResult = await fetchOpenFoodFactsBRFirst(query, qWords);
  if (webResult && webResult.item) {
    return {
      item: webResult.item,
      defaultQuantity: 100,
      statusType: 'success',
      statusMessage: `${webResult.sourceLabel} (salvo na lista): ${webResult.item.name} (${webResult.item.calPer100} kcal/100g · P: ${webResult.item.protPer100}g · C: ${webResult.item.carbPer100}g · G: ${webResult.item.fatPer100}g).`,
    };
  }

  if (genericAvg) {
    const item: FoodCatalogItem = { ...genericAvg, id: `searched_local_${Date.now()}` };
    return {
      item,
      defaultQuantity: genericAvg.quick[0] || 100,
      statusType: 'success',
      statusMessage: `Adicionado à lista: ${item.name} (${item.calPer100} kcal por ${item.unit === 'un' ? 'un.' : '100g'}).`,
    };
  }

  const estimated: FoodCatalogItem = {
    id: `searched_est_${Date.now()}`,
    name: `${query.trim()} (média estimada)`,
    unit: 'g',
    step: 50,
    quick: [50, 100, 150, 200],
    calPer100: 180,
    protPer100: 6,
    carbPer100: 22,
    fatPer100: 7,
  };
  return {
    item: estimated,
    defaultQuantity: 100,
    statusType: 'error',
    statusMessage: `Sem cadastro exato na base BR para "${query}". Aplicada média estimada de 180 kcal/100g — ajuste a quantidade ou use "+ Alimento manual".`,
  };
}
