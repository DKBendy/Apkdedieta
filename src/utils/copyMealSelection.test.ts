import type { LoggedFoodItem } from '../types/nutriflow';
import { getSourceMealSummaries, resolveSmartSourceMeal } from './calculations';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(`copyMealSelection.test failed: ${message}`);
  }
}

const makeFood = (
  id: string,
  meal: LoggedFoodItem['meal'],
  calories: number,
): LoggedFoodItem => ({
  id,
  meal,
  name: `Alimento ${id}`,
  quantity: 100,
  unit: 'g',
  calories,
  protein: 10,
  carbs: 15,
  fat: 2,
});

// Caso 1: refeição atual com itens vence sobre outras refeições
{
  const foods: LoggedFoodItem[] = [
    makeFood('a1', 'Café da Manhã', 320),
    makeFood('a2', 'Almoço', 640),
  ];
  const res = resolveSmartSourceMeal(foods, 'Almoço');
  assert(res.selectedMeal === 'Almoço', 'Preferred non-empty meal should win');
  assert(res.hasAnyItems === true, 'hasAnyItems should be true');
}

// Caso 2: refeição atual vazia cai para a primeira refeição com itens em ordem cronológica
{
  const foods: LoggedFoodItem[] = [
    makeFood('l1', 'Lanches', 180),
    makeFood('m1', 'Almoço', 400.4),
    makeFood('m2', 'Almoço', 439.7),
  ];
  const res = resolveSmartSourceMeal(foods, 'Café da Manhã');
  assert(res.selectedMeal === 'Almoço', 'Should fall back to first chronological non-empty meal (Almoço)');
  assert(res.hasAnyItems === true, 'hasAnyItems should be true');

  const summaries = getSourceMealSummaries(foods);
  const breakfast = summaries.find((s) => s.meal === 'Café da Manhã');
  const lunch = summaries.find((s) => s.meal === 'Almoço');
  const dinner = summaries.find((s) => s.meal === 'Jantar');
  const snacks = summaries.find((s) => s.meal === 'Lanches');
  assert(breakfast?.count === 0 && breakfast?.calories === 0, 'Empty breakfast should report 0');
  assert(lunch?.count === 2 && lunch?.calories === 840, 'Lunch calories should sum and round to 840');
  assert(dinner?.count === 0 && dinner?.calories === 0, 'Empty dinner should report 0');
  assert(snacks?.count === 1 && snacks?.calories === 180, 'Snacks should report 1 item / 180 kcal');
}

// Caso 3: dia de origem todo vazio indica hasAnyItems === false (desabilita copiar)
{
  const resEmpty = resolveSmartSourceMeal([], 'Café da Manhã');
  assert(resEmpty.hasAnyItems === false, 'Empty day must report hasAnyItems === false');
  assert(resEmpty.selectedMeal === 'Café da Manhã', 'Empty day keeps preferred meal reference');
  assert(
    resEmpty.summaries.every((s) => s.count === 0 && s.calories === 0),
    'All summaries must be zero on empty day',
  );
}

console.log('COPY_MEAL_SELECTION_UNIT_TESTS_PASSED');
