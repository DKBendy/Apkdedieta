import { FOOD_CATALOG } from '../data/foods';
import type { FoodCatalogItem, SupplementItem } from '../types/nutriflow';
import {
  clampSuggestionQty,
  computeMacroCompletionSuggestions,
  computeSimpleRemainingFoodSuggestions,
  getPendingWheySummary,
  getSupplementSecondDoseId,
  isWheySupplementName,
  MAX_SUGGESTION_EGGS,
  MAX_SUGGESTION_GRAMS_HARD_CAP,
} from './calculations';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`suggestions.test failed: ${message}`);
  }
}

const supplements: SupplementItem[] = [
  { id: 'sup-creatina', name: 'Creatina Monohidratada', dose: '5g/dia (+200 ml)' },
  { id: 'sup-whey', name: 'Whey Protein', dose: '1 dose (30g · +300 ml)' },
];

const catalogWithCustomWhey: FoodCatalogItem[] = [
  {
    id: 'custom_whey',
    name: 'Whey Protein Dose',
    unit: 'un',
    step: 1,
    quick: [1, 2],
    calPer100: 125,
    protPer100: 21,
    carbPer100: 3,
    fatPer100: 2,
  },
  ...FOOD_CATALOG,
];

// Caso 1: Dia zerado (3050 kcal, 140g prot, 454g carb, 75g fat) com 2 doses pendentes (-250 kcal / -42g prot)
{
  const pending2 = getPendingWheySummary({ water: 0, foods: [], takenSupplements: [] }, supplements);
  assert(pending2.dosesCount === 2 && pending2.calories === 250 && pending2.proteinG === 42, 'Day zero must have 2 pending whey doses (250 kcal / 42 g)');

  const plan = computeMacroCompletionSuggestions(3050, 140, 454, 75, catalogWithCustomWhey, pending2);
  assert(plan.adjusted.remKcal === 2800, `Expected adjusted remKcal 2800, got ${plan.adjusted.remKcal}`);
  assert(plan.adjusted.remProt === 98, `Expected adjusted remProt 98, got ${plan.adjusted.remProt}`);
  assert(
    plan.adjusted.wheyDeductionNotice === 'Descontando 2 doses de whey pendentes (−250 kcal · −42 g de proteína)',
    'Unexpected whey deduction notice: ' + plan.adjusted.wheyDeductionNotice,
  );
  assert(Boolean(plan.honestRemainingNote), 'Expected honest remaining note when far from target');
  assert(plan.combos.some((c) => !c.remainingAfter.covered && c.remainingAfter.kcal > 0), 'Combos must report honest remainder > 0');

  const inline = computeSimpleRemainingFoodSuggestions({
    remKcal: 3050,
    remProt: 140,
    remCarb: 454,
    remFat: 75,
    pendingWhey: pending2,
    catalog: catalogWithCustomWhey,
  });
  assert(inline.some((l) => l.includes('−250 kcal · −42 g de proteína')), 'Inline suggestions must show same pending whey discount');
  assert(inline.some((l) => l.includes('faltam 98 g')), 'Inline protein target must reflect 140 - 42 = 98 g');
  assert(!inline.some((l) => l.includes('140g') || l.includes('140 g')), 'Inline suggestions must NOT state raw 140 g without discount');
  assert(inline.some((l) => l.includes('ainda faltariam cerca de')), 'Inline suggestions must include honest remaining guidance');
}

// Caso 2: 1 dose de whey tomada -> desconta apenas a 1 dose pendente (-125 kcal / -21g prot)
{
  const pending1 = getPendingWheySummary(
    { water: 300, foods: [], takenSupplements: ['sup-whey'] },
    supplements,
  );
  assert(pending1.dosesCount === 1 && pending1.calories === 125 && pending1.proteinG === 21, 'With Dose 1 taken, only 1 dose (125 kcal / 21 g) should remain');

  const plan1 = computeMacroCompletionSuggestions(2925, 119, 454, 75, catalogWithCustomWhey, pending1);
  assert(plan1.adjusted.remKcal === 2800 && plan1.adjusted.remProt === 98, '1 taken + 1 pending deduction must equal 2800 kcal / 98 g');
  assert(
    plan1.adjusted.wheyDeductionNotice === 'Descontando 1 dose de whey pendente (−125 kcal · −21 g de proteína)',
    'Unexpected 1-dose notice: ' + plan1.adjusted.wheyDeductionNotice,
  );
}

// Caso 3: Ambas doses tomadas -> sem desconto, sem linha de whey e sem sugerir whey avulso
{
  const secondId = getSupplementSecondDoseId('sup-whey');
  const pending0 = getPendingWheySummary(
    { water: 600, foods: [], takenSupplements: ['sup-whey', secondId] },
    supplements,
  );
  assert(pending0.dosesCount === 0 && pending0.calories === 0 && pending0.proteinG === 0, 'With both doses taken, pending must be 0');

  const plan0 = computeMacroCompletionSuggestions(2800, 98, 454, 75, catalogWithCustomWhey, pending0);
  assert(plan0.adjusted.deductedDoses === 0 && plan0.adjusted.wheyDeductionNotice === null, 'No deduction line allowed when 0 doses pending');
  assert(!plan0.singles.some((s) => isWheySupplementName(s.name)), 'Must NOT suggest whey when 0 doses pending');

  const inline0 = computeSimpleRemainingFoodSuggestions({
    remKcal: 2800,
    remProt: 98,
    remCarb: 454,
    remFat: 75,
    pendingWhey: pending0,
    catalog: catalogWithCustomWhey,
  });
  assert(!inline0.some((l) => l.includes('Descontando')), 'Inline must NOT show deduction line when 0 doses pending');
}

// Caso 4: Tetos por item (nenhum > 400 g, ovos <= 4, whey <= doses pendentes)
{
  const rice = FOOD_CATALOG.find((f) => f.id === 'arroz_branco')!;
  const chicken = FOOD_CATALOG.find((f) => f.id === 'frango_peito_grelhado')!;
  const egg = FOOD_CATALOG.find((f) => f.id === 'ovo_cozido_un')!;
  const customWhey = catalogWithCustomWhey[0];

  assert(clampSuggestionQty(rice, 4601, 2) <= MAX_SUGGESTION_GRAMS_HARD_CAP, 'Rice must respect hard cap <= 400g');
  assert(clampSuggestionQty(chicken, 1500, 2) <= MAX_SUGGESTION_GRAMS_HARD_CAP, 'Chicken must respect hard cap <= 400g');
  assert(clampSuggestionQty(egg, 20, 2) <= MAX_SUGGESTION_EGGS, 'Eggs must be <= 4');
  assert(clampSuggestionQty(customWhey, 7, 2) <= 2, 'Whey must never exceed 2 pending doses');
  assert(clampSuggestionQty(customWhey, 7, 1) <= 1, 'Whey with 1 pending dose must be <= 1');
  assert(clampSuggestionQty(customWhey, 7, 0) === 0, 'Whey with 0 pending doses must return 0');

  const bigGoalPlan = computeMacroCompletionSuggestions(4000, 200, 600, 100, catalogWithCustomWhey, {
    dosesCount: 2,
    calories: 250,
    proteinG: 42,
  });
  for (const s of [...bigGoalPlan.singles, ...bigGoalPlan.combos.flatMap((c) => c.items)]) {
    if (s.unit === 'g') {
      assert(s.quantity <= MAX_SUGGESTION_GRAMS_HARD_CAP, `Item ${s.name} exceeded 400g: ${s.quantity}g`);
    }
    if (s.name.toLowerCase().includes('ovo')) {
      assert(s.quantity <= MAX_SUGGESTION_EGGS, `Eggs exceeded 4: ${s.quantity}`);
    }
    if (isWheySupplementName(s.name)) {
      assert(s.quantity <= 2, `Whey exceeded 2 doses: ${s.quantity}`);
    }
  }
}

console.log('SUGGESTIONS_UNIT_TESTS_PASSED');
