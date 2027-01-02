import type { DayData, SupplementItem, WeightLog } from '../types/nutriflow';
import {
  classifyDayCompleteness,
  computeWeeklySummary,
  computeWeeklyWindowNutritionMetrics,
  formatWeeklyBreakdownText,
} from './calculations';

function assert(cond: unknown, message: string): void {
  if (!cond) {
    throw new Error(`ASSERTION_FAILED: ${message}`);
  }
}

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(
      `ASSERTION_FAILED: ${message} (expected=${String(expected)}, actual=${String(actual)})`,
    );
  }
}

const supplements: SupplementItem[] = [
  { id: 'supp_whey', name: 'Whey Protein', dose: '30 g', timeHint: '2x ao dia' },
  { id: 'supp_crea', name: 'Creatina', dose: '5 g', timeHint: 'Manhã' },
];

const emptyDay = (): DayData => ({
  water: 0,
  foods: [],
  takenSupplements: [],
  workouts: [],
});

const foodDay = (
  kcal: number,
  protein: number,
  water = 2000,
  takenSupplements: string[] = [],
): DayData => ({
  water,
  foods: [
    {
      id: `f_${kcal}`,
      meal: 'Almoço',
      name: 'Refeição Teste',
      quantity: 200,
      unit: 'g',
      calories: kcal,
      protein,
      carbs: 40,
      fat: 10,
    },
  ],
  takenSupplements,
  workouts: [],
});

function runWeeklySummaryTests() {
  // 1. Direct classification boundary checks (target = 3050 -> 50% = 1525)
  assertEqual(classifyDayCompleteness(0, 3050), 'empty', '0 kcal must be empty');
  assertEqual(classifyDayCompleteness(125, 3050), 'partial', '125 kcal whey only must be partial');
  assertEqual(classifyDayCompleteness(527, 3050), 'partial', '527 kcal must be partial');
  assertEqual(classifyDayCompleteness(840, 3050), 'partial', '840 kcal must be partial');
  assertEqual(classifyDayCompleteness(1524, 3050), 'partial', '1524 kcal (<50%) must be partial');
  assertEqual(classifyDayCompleteness(1525, 3050), 'complete', '1525 kcal (>=50%) must be complete');
  assertEqual(classifyDayCompleteness(2400, 3050), 'complete', '2400 kcal must be complete');

  // Target = 0 edge case: any kcal > 0 counts as complete; 0 kcal counts as empty
  assertEqual(classifyDayCompleteness(0, 0), 'empty', '0 kcal with target 0 must be empty');
  assertEqual(classifyDayCompleteness(125, 0), 'complete', '125 kcal with target 0 must be complete');

  // 2. Partial-only week (e.g. 527, 840, 125 whey-only, rest empty; target = 3050)
  const partialOnlyDays: Record<string, DayData> = {
    '2026-12-27': foodDay(527, 38, 1500),
    '2026-12-28': foodDay(840, 52, 2000),
    '2026-12-29': { water: 500, foods: [], takenSupplements: ['supp_whey'], workouts: [] }, // 125 kcal whey alone
    '2026-12-30': emptyDay(),
    '2026-12-31': emptyDay(),
    '2027-01-01': emptyDay(),
    '2027-01-02': emptyDay(),
  };
  const partialSummary = computeWeeklySummary(
    partialOnlyDays,
    [],
    '2027-01-02',
    supplements,
    3050,
  );
  assertEqual(partialSummary.completeDaysCount, 0, 'Partial-only week must have 0 complete days');
  assertEqual(partialSummary.partialDaysCount, 3, 'Partial-only week must have 3 partial days');
  assertEqual(partialSummary.emptyDaysCount, 4, 'Partial-only week must have 4 empty days');
  assertEqual(partialSummary.avgCalories, null, 'Partial-only week must have null avgCalories');
  assertEqual(partialSummary.avgProtein, null, 'Partial-only week must have null avgProtein');
  assertEqual(partialSummary.avgWater, null, 'Partial-only week must have null avgWater');

  // 3. Mixed week: 2 complete days (>=1525 kcal), 2 partial days (<1525 kcal), 3 empty days
  const mixedDays: Record<string, DayData> = {
    '2026-12-27': foodDay(1525, 100, 2500), // exact 50% boundary -> complete
    '2026-12-28': foodDay(2475, 140, 3000), // complete
    '2026-12-29': foodDay(527, 25, 1000),   // partial (must NOT dilute avg!)
    '2026-12-30': { water: 300, foods: [], takenSupplements: ['supp_whey'], workouts: [] }, // 125 kcal whey -> partial
    '2026-12-31': emptyDay(),
    '2027-01-01': emptyDay(),
    '2027-01-02': emptyDay(),
  };
  const weightLogs: WeightLog[] = [{ date: '2027-01-02', weight: 84.5, note: '' }];
  const mixedSummary = computeWeeklySummary(
    mixedDays,
    weightLogs,
    '2027-01-02',
    supplements,
    3050,
  );
  assertEqual(mixedSummary.completeDaysCount, 2, 'Mixed week must have 2 complete days');
  assertEqual(mixedSummary.partialDaysCount, 2, 'Mixed week must have 2 partial days');
  assertEqual(mixedSummary.emptyDaysCount, 3, 'Mixed week must have 3 empty days');
  // Avg over complete days ONLY: (1525 + 2475)/2 = 2000 kcal; (100 + 140)/2 = 120 g; (2500 + 3000)/2 = 2750 ml
  assertEqual(mixedSummary.avgCalories, 2000, 'avgCalories must ignore partial days');
  assertEqual(mixedSummary.avgProtein, 120, 'avgProtein must ignore partial days');
  assertEqual(mixedSummary.avgWater, 2750, 'avgWater must ignore partial days');

  const windowMetrics = computeWeeklyWindowNutritionMetrics(
    mixedDays,
    '2027-01-02',
    supplements,
    3050,
  );
  assertEqual(windowMetrics.avgCalories, 2000, 'Window avgCalories matches summary');
  assertEqual(windowMetrics.avgProtein, 120, 'Window avgProtein matches summary');
  assertEqual(windowMetrics.avgWater, 2750, 'Window avgWater matches summary');

  // 4. Breakdown text singular/plural & omitting zeroes
  assertEqual(
    formatWeeklyBreakdownText(1, 1, 5),
    'Média de 1 dia completo · 1 dia parcial fora da média · 5 sem registro',
    'Singular formatting must match pt-BR',
  );
  assertEqual(
    formatWeeklyBreakdownText(3, 0, 4),
    'Média de 3 dias completos · 4 sem registro',
    'Zero partial count should be omitted cleanly',
  );
  assertEqual(
    formatWeeklyBreakdownText(7, 0, 0),
    'Média de 7 dias completos',
    'Full week omits zero partial and zero empty',
  );
  assertEqual(
    formatWeeklyBreakdownText(0, 2, 5),
    '0 dias completos · 2 dias parciais fora da média · 5 sem registro',
    'Zero complete week keeps counters without claiming an average',
  );

  assert(true, 'All checks passed');
}

runWeeklySummaryTests();
console.log('WEEKLY_SUMMARY_UNIT_TESTS_PASSED');
