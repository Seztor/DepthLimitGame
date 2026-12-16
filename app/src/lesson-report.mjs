import { solveOptimization, previewFight, loadoutSlots, RUNE_SLOTS } from './optimization.mjs';

export const SCENARIO_VERSION = 2;

export function compareOutcome(a, b) {
  return b.wins - a.wins || b.hp - a.hp || b.energy - a.energy;
}

function validateScenario(scenario) {
  const { hero, enemies, runes, health, energy } = scenario ?? {};
  const nonnegative = value => Number.isInteger(value) && value >= 0;
  if (!hero || !nonnegative(hero.physical) || !nonnegative(hero.magic) ||
      !nonnegative(health) || health === 0 || !nonnegative(energy) ||
      !Array.isArray(enemies) || enemies.length !== 3 ||
      enemies.some(enemy => !enemy || !nonnegative(enemy.hp) || enemy.hp === 0 ||
        !nonnegative(enemy.attack) || !Number.isInteger(enemy.armor) || !Number.isInteger(enemy.ward)) ||
      !Array.isArray(runes) || runes.length !== 6 ||
      runes.some(item => !item || typeof item.id !== 'string' || !item.id || !nonnegative(item.cost) || item.cost === 0) ||
      new Set(runes.map(item => item.id)).size !== runes.length) {
    throw new Error('Входные данные учебной секции недопустимы.');
  }
}

export function evaluateAssignments(scenario, assignments) {
  const { runes, enemies, hero } = scenario;
  if (!Array.isArray(assignments) || assignments.length !== enemies.length ||
      assignments.some(ids => !Array.isArray(ids) || ids.length > RUNE_SLOTS)) {
    throw new Error('Для каждого боя укажите предметы в пределах двух боевых мест.');
  }

  const available = new Map(runes.map(item => [item.id, item]));
  let reserved = 0;
  const sets = assignments.map(ids => Array.from(ids, id => {
    const item = available.get(id);
    if (!item) throw new Error('В плане есть недоступный или повторный предмет.');
    available.delete(id);
    reserved += item.cost;
    return item;
  }));
  if (sets.some(items => loadoutSlots(items) > RUNE_SLOTS)) {
    throw new Error('Набор превышает два боевых места.');
  }
  if (reserved > scenario.energy) throw new Error('План превышает запас заряда.');

  let hp = scenario.health;
  let energy = scenario.energy;
  let wins = 0;
  const steps = [];
  for (const [i, items] of sets.entries()) {
    const { cost, loss } = previewFight(hero, enemies[i], items);
    energy -= cost;
    const before = hp;
    hp = Math.max(0, hp - loss);
    steps.push({ enemy: enemies[i].name, items: items.map(item => item.id), cost, loss: before - hp, hp, energy });
    if (hp === 0) break;
    wins++;
  }
  return { wins, hp, energy, steps };
}

export function buildLessonReport(scenario, assignments) {
  validateScenario(scenario);
  const started = performance.now();
  const actual = assignments ? evaluateAssignments(scenario, assignments) : null;
  const { hero, enemies, runes, energy } = scenario;
  const local = solveOptimization({
    method: 'branches-and-bounds', input: { runes, hero, enemy: enemies[0], limit: energy, record: true },
  });
  const route = solveOptimization({ method: 'bellman', input: { ...scenario, countRoutes: true } });
  const fixed = route.openings.find(option =>
    option.runes.length === local.best.runes.length && local.best.runes.every(item => option.runes.includes(item)));
  const asIds = steps => enemies.map((_, i) => steps[i]?.runes.map(item => item.id) ?? []);
  return {
    version: SCENARIO_VERSION,
    scenario: scenario.mode,
    scenarioId: scenario.scenarioId ?? scenario.mode,
    seed: scenario.seed,
    input: { hero, enemies, runes, health: scenario.health, energy },
    ...(actual && { assignments, actual }),
    local: evaluateAssignments(scenario, asIds(fixed.steps)),
    optimal: evaluateAssignments(scenario, asIds(route.best.steps)),
    feasible: true,
    routes: { winning: route.winningRoutes, legal: route.totalRoutes },
    iterations: { branchNodes: local.trace.length, bellmanTransitions: route.transitions },
    elapsedMs: Math.round((performance.now() - started) * 1000) / 1000,
  };
}

export function verifyPracticeReport(scenario, report) {
  if (!report || report.version !== SCENARIO_VERSION || report.scenario !== 'practice' ||
      report.scenarioId !== scenario.scenarioId ||
      report.seed !== scenario.seed || !report.actual) {
    throw new Error('Нужен отчёт из режима «Практика» для этого сценария и версии.');
  }
  const actual = evaluateAssignments(scenario, report.assignments);
  const expected = report.actual;
  if (actual.wins !== expected.wins || actual.hp !== expected.hp || actual.energy !== expected.energy) {
    throw new Error('Заявленный итог расходится с повторным расчётом.');
  }
  return actual;
}
