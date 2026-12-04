import { simulateCampaigns } from './balance-helpers.mjs';

const count = Number(process.argv[2] ?? 24);
const cap = Number(process.argv[3] ?? 18);
const adaptive = !process.argv.includes('--nominal');
if (!Number.isInteger(count) || count < 1 || !Number.isInteger(cap) || cap < 1) {
  throw new Error('Expected positive integers for the number of seeds and the sector limit.');
}

console.log(`${count} последовательностей наград на стратегию. Лимит прогона — ${cap} секций. Угроза: ${adaptive ? 'адаптивная' : 'номинальная'}.`);
const results = simulateCampaigns(count, cap, adaptive);
console.table(results.map(({ name, min, median, max, capped, meanThreat, minThreat, enemies, checkedRoutes, firstRate, lateRate }) => ({
  Стратегия: name, Мин: min, Медиана: median, Макс: max, 'На лимите': capped, Враги: enemies,
  'Ср. угроза, %': meanThreat, 'Мин. угроза, %': minThreat, Секции: checkedRoutes,
  'Победных на старте, %': firstRate, 'Победных на глубине, %': lateRate,
})));
console.log('Число походов, в которых использовано комбо:');
console.table(Object.fromEntries(results.slice(0, 8).map(({ name, usage }) => [name, usage])));
