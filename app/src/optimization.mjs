import { RUNE_SLOTS, loadoutSlots, noEffects, runeEffects, addEffects, combinedPiercing, combatImpact, loadoutEffects, previewFight } from './model.mjs';
export * from './model.mjs';

// Единая точка вызова методов для игры и отчётов.
export function solveOptimization({ method, input }) {
  if (method === 'branches-and-bounds') {
    const { runes, hero, enemy, limit, exact = false, record = false } = input;
    return findLoadout(runes, hero, enemy, limit, exact, record);
  }
  if (method === 'bellman') return planRoute(input);
  throw new Error('Неизвестный метод оптимизации.');
}

function compareLoadouts(a, b) {
  return a.loss - b.loss || a.rounds - b.rounds || a.cost - b.cost || b.damage - a.damage;
}

export function findLoadout(runes, hero, enemy, limit, exact = false, record = false) {
  // Allow every item its strongest same-type partner in the bound, even if the pair won't fit.
  const items = runes.map(rune => {
    const basePierce = rune.type === 'physical' ? hero.pierce : rune.type === 'magic' ? hero.magicPierce : 0;
    const partner = runes.reduce((best, other) => other === rune || other.type !== rune.type
      ? best
      : Math.max(best, other.pierce ?? 0), 0);
    const shared = combinedPiercing(basePierce, [
      rune,
      ...(partner ? [{ type: rune.type, pierce: partner }] : []),
    ], rune.type);
    return { rune, effects: runeEffects(rune, enemy, shared) };
  });
  let best = null;
  const trace = [];

  function bestPossiblePiercing(type, basePierce, chosen, index) {
    const remainingSlots = RUNE_SLOTS - loadoutSlots(chosen);
    const strongest = items.slice(index)
      .map(item => item.rune)
      .filter(rune => rune.type === type)
      .sort((a, b) => (b.pierce ?? 0) - (a.pierce ?? 0))
      .slice(0, remainingSlots);
    return combinedPiercing(basePierce, [...chosen, ...strongest], type);
  }

  // Optimistically spend the remaining charge on each effect independently, with fractional runes.
  function upperBound(index, remaining, key) {
    const tail = items.slice(index).sort((a, b) => b.effects[key] * a.rune.cost - a.effects[key] * b.rune.cost);
    let value = 0;
    for (const { rune, effects } of tail) {
      const extra = effects[key];
      if (!extra) break;
      if (remaining < rune.cost) return value + Math.ceil(extra * remaining / rune.cost);
      remaining -= rune.cost;
      value += extra;
    }
    return value;
  }

  function search(index, cost, optimisticChosen, chosen, move) {
    const remaining = limit - cost;
    if (remaining < 0) {
      if (record) trace.push({ move, cost, chosen, best, note: 'Лимит превышен, ветка отсечена' });
      return;
    }
    const finished = index === items.length || remaining === 0 || loadoutSlots(chosen) === RUNE_SLOTS;
    const candidatePhysicalPierce = combinedPiercing(hero.pierce, chosen, 'physical');
    const candidateMagicPierce = combinedPiercing(hero.magicPierce, chosen, 'magic');
    const candidate = {
      cost, runes: chosen,
      ...combatImpact(
        hero, enemy, loadoutEffects(chosen, enemy, hero), undefined,
        candidatePhysicalPierce, candidateMagicPierce,
      ),
    };
    const optimistic = finished ? null : addEffects(optimisticChosen, {
      power: upperBound(index, remaining, 'power'),
      opening: upperBound(index, remaining, 'opening'),
      shield: upperBound(index, remaining, 'shield'),
      guard: upperBound(index, remaining, 'guard'),
      initiative: upperBound(index, remaining, 'initiative'),
      stun: upperBound(index, remaining, 'stun'),
    });
    const bound = {
      ...(optimistic
        ? combatImpact(
          hero,
          enemy,
          optimistic,
          undefined,
          bestPossiblePiercing('physical', hero.pierce, chosen, index),
          bestPossiblePiercing('magic', hero.magicPierce, chosen, index),
        )
        : candidate),
      cost: exact ? limit : cost,
    };
    if (best && compareLoadouts(bound, best) >= 0) {
      if (record) trace.push({ move, cost, chosen, best, bound, note: 'Даже в лучшем случае результат не улучшится. Ветвь отсечена.' });
      return;
    }
    const qualifies = (!exact || remaining === 0) && (!best || compareLoadouts(candidate, best) < 0);
    if (qualifies) best = candidate;
    if (record) trace.push({ move, cost, chosen, best, bound, note: qualifies ? 'Новый лучший набор' : 'Проверяем следующие решения' });
    if (finished) return;

    const item = items[index];
    if (loadoutSlots(chosen) + (item.rune.slotCost ?? 1) <= RUNE_SLOTS) {
      search(index + 1, cost + item.rune.cost, addEffects(optimisticChosen, item.effects), [...chosen, item.rune], `Взять «${item.rune.name}»`);
    }
    search(index + 1, cost, optimisticChosen, chosen, `Пропустить «${item.rune.name}»`);
  }

  search(0, 0, noEffects, [], 'Начало поиска');
  return { best, trace };
}

function comparePlans(a, b) {
  return b.wins - a.wins || b.hp - a.hp || b.energy - a.energy;
}

export function planRoute({ hero, enemies, runes, health, energy, countRoutes = false }) {
  const memo = new Map();
  let transitions = 0;
  const allRunes = (1 << runes.length) - 1;
  const bundles = [{ mask: 0, runes: [] }];
  for (const [index, rune] of runes.entries()) {
    for (const bundle of bundles.slice()) {
      if (loadoutSlots(bundle.runes) + (rune.slotCost ?? 1) <= RUNE_SLOTS) {
        bundles.push({ mask: bundle.mask | (1 << index), runes: [...bundle.runes, rune] });
      }
    }
  }
  const options = enemies.map(enemy => {
    return bundles.map(bundle => ({ ...bundle, ...previewFight(hero, enemy, bundle.runes) }))
      .filter(option => option.cost <= energy);
  });

  function evaluate(index, hp, charge, available, option) {
    transitions++;
    const left = charge - option.cost;
    const after = hp - option.loss;
    if (after <= 0) return { ...option, wins: 0, hp: 0, energy: left, steps: [option], completions: 0 };
    const tail = solve(index + 1, after, left, available ^ option.mask);
    return {
      ...option, wins: 1 + tail.best.wins, hp: tail.best.hp, energy: tail.best.energy,
      steps: [option, ...tail.best.steps], completions: tail.completions,
    };
  }

  function solve(index, hp, charge, available) {
    if (index === enemies.length) return { best: { wins: 0, hp, energy: charge, steps: [] }, completions: 1 };
    const key = [index, hp, charge, available].join('/');
    const saved = memo.get(key);
    if (saved) return saved;
    let best;
    let completions = 0;
    for (const option of options[index]) {
      if (option.cost > charge || (option.mask & available) !== option.mask) continue;
      const candidate = evaluate(index, hp, charge, available, option);
      if (!best || comparePlans(candidate, best) < 0) best = candidate;
      completions += candidate.completions;
    }
    const result = { best, completions };
    memo.set(key, result);
    return result;
  }

  const legalMemo = new Map();

  function countLegal(index, charge, available) {
    if (index === enemies.length) return 1;
    const key = [index, charge, available].join('/');
    if (legalMemo.has(key)) return legalMemo.get(key);
    let total = 0;
    for (const option of options[index]) {
      if (option.cost <= charge && (option.mask & available) === option.mask) {
        total += countLegal(index + 1, charge - option.cost, available ^ option.mask);
      }
    }
    legalMemo.set(key, total);
    return total;
  }

  const openings = (options[0] ?? []).map(option => evaluate(0, health, energy, allRunes, option)).sort(comparePlans);
  const winningRoutes = openings.reduce((sum, option) => sum + option.completions, 0);
  let totalRoutes = null;
  if (countRoutes) {
    totalRoutes = 0;
    for (const opening of openings) {
      // Count all legal continuations, even if this first move is fatal.
      opening.totalContinuations = countLegal(1, energy - opening.cost, allRunes ^ opening.mask);
      totalRoutes += opening.totalContinuations;
    }
  }
  return { best: openings[0], openings, winningRoutes, totalRoutes, transitions };
}
