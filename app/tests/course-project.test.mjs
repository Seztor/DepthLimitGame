import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { lessonFixture } from './balance-helpers.mjs';
import { findLoadout, loadoutSlots, planRoute, previewFight, solveOptimization } from '../src/optimization.mjs';
import { buildLessonReport, compareOutcome, evaluateAssignments, verifyPracticeReport } from '../src/lesson-report.mjs';

const example = lessonFixture();

test('У каждого босса отдельный портрет, используемый в интерфейсе', async () => {
  const styles = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
  const bosses = [
    ['rift-warden', 'boss-rift-warden.png'],
    ['ash-matriarch', 'boss-ash-matriarch.png'],
    ['pale-archivist', 'boss-pale-archivist.png'],
    ['rift-chimera', 'boss-rift-chimera.png'],
  ];
  const assets = await Promise.all(bosses.map(async ([art, file]) => {
    const rule = styles.match(new RegExp('\\.creature-art\\.' + art + '\\s*\\{[^}]*\\}'))?.[0];
    assert.ok(rule?.includes('url("./' + file + '")'), 'Missing unique portrait rule for ' + art);
    await stat(new URL('../src/' + file, import.meta.url));
    return file;
  }));
  assert.equal(new Set(assets).size, bosses.length);
  assert.ok(styles.includes('.route-icon:is(.rift-warden'));
  assert.ok(styles.includes('.glossary-portrait:is(.rift-warden'));
});


test('Два плана учебной секции совпадают с ручным примером', () => {
  const report = buildLessonReport(example);
  assert.deepEqual(report.local.steps.map(x => x.hp), [28, 20, 17]);
  assert.deepEqual(report.optimal.steps.map(x => x.hp), [21, 21, 18]);
  assert.deepEqual(report.routes, { winning: 591, legal: 2074 });
  assert.deepEqual(report.iterations, { branchNodes: 29, bellmanTransitions: 943 });
  assert.equal(report.feasible, true);
  assert.throws(() => buildLessonReport({ ...example, energy: -1 }), /недопустимы/);
});

test('Оба метода доступны через общий интерфейс, а параметры практики задаются сценарием', () => {
  const practice = lessonFixture('practice', { health: 17, energy: 8 });
  assert.equal(practice.health, 17);
  assert.equal(practice.energy, 8);
  assert.equal(practice.scenarioId, 'practice-v1-h17-e8');
  assert.equal(practice.enemies[0].name, 'Каменный голем');
  assert.equal(practice.runes.length, 6);
  assert.equal(lessonFixture('practice').scenarioId, 'practice-v1-h28-e12');
  const { runes, hero, enemies, energy, health } = example;
  assert.equal(solveOptimization({ method: 'branches-and-bounds', input: { runes, hero, enemy: enemies[0], limit: energy } }).best.loss,
    findLoadout(runes, hero, enemies[0], energy).best.loss);
  assert.equal(solveOptimization({ method: 'bellman', input: { hero, enemies, runes, energy, health } }).best.hp,
    planRoute({ hero, enemies, runes, energy, health }).best.hp);
  assert.throws(() => solveOptimization({ method: 'unknown', input: {} }), /Неизвестный метод/);
});

test('Перебор проверяет локальный набор и максимум Беллмана независимо от дерева поиска', () => {
  const { runes, enemies, hero, energy } = example;
  const sets = [[], ...runes.map(r => [r])];
  for (const [i, first] of runes.entries()) {
    for (const second of runes.slice(i + 1)) sets.push([first, second]);
  }
  const scores = sets.map(items => previewFight(hero, enemies[0], items));
  const order = (a, b) => a.loss - b.loss || a.rounds - b.rounds || a.cost - b.cost || b.damage - a.damage;
  const best = scores.filter(a => a.cost <= energy).sort(order)[0];
  const search = findLoadout(runes, hero, enemies[0], energy).best;
  assert.equal(order(best, search), 0);
  assert.equal(sets.length, 22);

  let legal = 0, winning = 0, optimal;
  for (let code = 0; code < 4 ** runes.length; code++) {
    const groups = [[], [], [], []];
    runes.forEach((item, i) => groups[Math.floor(code / 4 ** i) % 4].push(item));
    const fights = groups.slice(1);
    if (fights.some(items => loadoutSlots(items) > 2) ||
        fights.flat().reduce((sum, item) => sum + item.cost, 0) > energy) continue;
    legal++;
    const score = evaluateAssignments(example, fights.map(items => items.map(item => item.id)));
    if (score.wins === 3) winning++;
    if (!optimal || compareOutcome(score, optimal) < 0) optimal = score;
  }
  const report = buildLessonReport(example);
  assert.deepEqual(report.routes, { legal, winning });
  assert.equal(compareOutcome(optimal, report.optimal), 0);
});

test('Отчёт практики пересчитывается, повтор, лишний заряд и неверный итог отклоняются', () => {
  const scenario = lessonFixture('practice');
  const assignments = [['spark'], ['arc'], ['heavy', 'rift']];
  const report = buildLessonReport(scenario, assignments);
  assert.deepEqual(verifyPracticeReport(scenario, report), report.actual);
  assert.deepEqual([report.actual.wins, report.actual.hp, report.actual.energy], [3, 7, 0]);
  assert.throws(() => verifyPracticeReport(scenario, { ...report, actual: { ...report.actual, hp: 99 } }), /расходится/);
  assert.throws(() => verifyPracticeReport(scenario, { ...report, seed: 1 }), /сценария/);
  assert.throws(() => verifyPracticeReport(lessonFixture('practice', { health: 17, energy: 8 }), report), /сценария/);
  assert.throws(() => evaluateAssignments(scenario, [['spark'], ['spark'], []]), /повторный/);
  assert.throws(() => evaluateAssignments(scenario, [['spark', 'arc'], ['heavy', 'rift'], ['seal', 'mail']]), /заряда/);
});

test('Математическое ожидание и гарантированный остаток дают два разных первых набора', () => {
  const a = planRoute(example).openings;
  const alternate = { ...example.enemies[1], hp: 38, attack: 8, armor: 65, ward: 25 };
  const b = planRoute({ ...example, enemies: [example.enemies[0], alternate, example.enemies[2]] }).openings;
  const hpByMask = new Map(b.map(({ mask, hp }) => [mask, hp]));
  const options = a.map(({ mask, hp }) => {
    const otherHp = hpByMask.get(mask);
    return { mask, expected: (4 * hp + otherHp) / 5, worst: Math.min(hp, otherHp) };
  });
  assert.deepEqual(options.toSorted((a, b) => b.expected - a.expected || b.worst - a.worst)[0],
    { mask: 3, expected: 17.6, worst: 16 });
  assert.deepEqual(options.toSorted((a, b) => b.worst - a.worst || b.expected - a.expected)[0],
    { mask: 6, expected: 17, worst: 17 });
});
