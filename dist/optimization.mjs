export const RUNE_SLOTS = 2;

export function effectiveResistance(resistance, piercing = 0) {
  return resistance - piercing;
}

function armorPiercing(rune) {
  return rune.type === 'physical' ? (rune.pierce ?? 0) : 0;
}

function stackArmorPiercing(first, second) {
  return first + second - first * second / 100;
}

function combinePiercing(piercing) {
  const sources = piercing.filter(value => value > 0);
  return sources.length ? sources.reduce(stackArmorPiercing, 0) : undefined;
}

export function combinedPiercing(basePierce, runes, type) {
  return combinePiercing([
    basePierce ?? 0,
    ...runes.filter(rune => rune.type === type).map(rune => rune.pierce ?? 0),
  ]);
}

export function sharedArmorPiercing(runes) {
  const piercing = runes.map(armorPiercing).filter(Boolean);
  if (piercing.length === RUNE_SLOTS) return combinePiercing(piercing);
}

export function runeDamage(rune, enemy, power = rune.power, sharedPiercing) {
  if (rune.type !== 'physical' && rune.type !== 'magic') return 0;
  const resistance = rune.type === 'physical' ? enemy.armor : enemy.ward;
  const piercing = sharedPiercing ?? rune.pierce;
  return power * (100 - effectiveResistance(resistance, piercing));
}

function runeEffects(rune, enemy, sharedPiercing) {
  return {
    power: runeDamage(rune, enemy, rune.power, sharedPiercing),
    opening: runeDamage(rune, enemy, rune.opening ?? 0, sharedPiercing),
    shield: (rune.type === 'shield' ? rune.power : 0) + (rune.shield ?? 0),
    guard: (rune.type === 'guard' ? rune.power : 0) + (rune.guard ?? 0),
    stun: Number(Boolean(rune.stun)),
  };
}

const noEffects = { power: 0, opening: 0, shield: 0, guard: 0, stun: 0 };

function addEffects(a, b) {
  return {
    power: a.power + b.power, opening: a.opening + b.opening, shield: a.shield + b.shield,
    guard: a.guard + b.guard, stun: a.stun + b.stun,
  };
}

function combatImpact(hero, enemy, effects, recordTurn, physicalPierce = hero.pierce, magicPierce = hero.magicPierce) {
  const armor = effectiveResistance(enemy.armor, physicalPierce);
  const ward = effectiveResistance(enemy.ward, magicPierce);
  const power = hero.physical * (100 - armor) + hero.magic * (100 - ward) + effects.power;
  // Keep four decimal places of damage precision before flooring HP damage.
  const damage = Math.max(1, Math.floor(Math.round(power * 100) / 10000));
  const openingDamage = Math.max(1, Math.floor(Math.round((power + effects.opening) * 100) / 10000));
  const afterPlating = Math.max(0, openingDamage - (enemy.plating ?? 0));
  let barrier = enemy.barrier ?? 0;
  const firstBarrier = Math.min(barrier, afterPlating);
  barrier -= firstBarrier;
  const firstDamage = afterPlating - firstBarrier;
  const afterOpening = Math.max(0, enemy.hp - firstDamage);
  const left = afterOpening > 0 ? Math.min(enemy.hp, afterOpening + (enemy.renewal ?? 0)) : 0;
  const rounds = 1 + Math.ceil((left + barrier) / damage);
  const interval = enemy.counterInterval ?? 1;
  const stunned = rounds > interval && effects.stun > 0;
  const guard = effects.guard + (hero.guard ?? 0);
  let loss = 0;
  let absorbed = 0;
  let shield = effects.shield;
  for (let turn = 1; turn <= rounds; turn++) {
    const counter = turn / interval;
    const retaliates = turn < rounds && turn % interval === 0;
    const evenBonus = counter % 2 === 0 ? (enemy.rage ?? 0) : 0;
    const firstBonus = counter === 1 ? (enemy.ambush ?? 0) : 0;
    const rageBonus = (counter - 1) * (enemy.ramp ?? 0);
    const incoming = retaliates ? enemy.attack + evenBonus + firstBonus + rageBonus : 0;
    const skipped = retaliates && counter === 1 && stunned;
    const shieldAvailable = shield;
    const hit = skipped ? 0 : Math.max(0, incoming - guard - shield);
    if (retaliates && !skipped) shield = 0;
    loss += hit;
    absorbed += incoming - hit;
    if (recordTurn) {
      const blocked = turn === 1 ? firstBarrier : Math.min(barrier, damage);
      if (turn > 1) barrier -= blocked;
      recordTurn({
        turn, attack: turn === 1 ? firstDamage : damage - blocked, counter: retaliates ? hit : null, incoming, skipped, shieldAvailable,
        plating: turn === 1 ? openingDamage - afterPlating : 0, barrier: blocked,
        recovery: turn === 1 ? left - afterOpening : 0, evenBonus, firstBonus, rageBonus,
      });
    }
  }
  return { damage, firstDamage, rounds, loss, absorbed, stunned };
}

function loadoutEffects(runes, enemy, hero) {
  const physicalPierce = combinedPiercing(hero.pierce, runes, 'physical');
  const magicPierce = combinedPiercing(hero.magicPierce, runes, 'magic');
  return runes.reduce((sum, rune) => {
    const shared = rune.type === 'physical' ? physicalPierce : rune.type === 'magic' ? magicPierce : undefined;
    return addEffects(sum, runeEffects(rune, enemy, shared));
  }, noEffects);
}

export function previewFight(hero, enemy, runes) {
  const cost = runes.reduce((sum, rune) => sum + rune.cost, 0);
  const physicalPierce = combinedPiercing(hero.pierce, runes, 'physical');
  const magicPierce = combinedPiercing(hero.magicPierce, runes, 'magic');
  return {
    cost,
    ...combatImpact(hero, enemy, loadoutEffects(runes, enemy, hero), undefined, physicalPierce, magicPierce),
  };
}

export function traceFight(hero, enemy, runes, health) {
  const frames = [];
  let heroHp = health;
  let enemyHp = enemy.hp;
  const piercing = Boolean(hero.pierce || runes.some(rune => rune.type === 'physical' && rune.pierce));
  const magicPiercing = Boolean(hero.magicPierce || runes.some(rune => rune.type === 'magic' && rune.pierce));
  const opening = runes.some(rune => rune.opening);
  const attackers = runes.filter(rune => rune.type === 'physical' || rune.type === 'magic');
  const addFrame = (kind, amount, turn, flags = [], details = {}) =>
    frames.push({ kind, amount, turn, flags, heroHp, enemyHp, items: [], ...details });
  const physicalPierce = combinedPiercing(hero.pierce, runes, 'physical');
  const magicPierce = combinedPiercing(hero.magicPierce, runes, 'magic');
  combatImpact(hero, enemy, loadoutEffects(runes, enemy, hero), turn => {
    if (heroHp <= 0) return;
    const damage = Math.min(enemyHp, turn.attack);
    enemyHp -= damage;
    const attackFlags = [];
    if (piercing) attackFlags.push('armor-penetration');
    if (magicPiercing) attackFlags.push('magic-penetration');
    if (opening && turn.turn === 1) attackFlags.push('opening');
    if (turn.plating) attackFlags.push('plating');
    if (turn.barrier) attackFlags.push('barrier');
    addFrame('strike', damage, turn.turn, attackFlags, {
      items: attackers.map(rune => ({ id: rune.id, effect: rune.type, opening: turn.turn === 1 && Boolean(rune.opening) })),
      plating: turn.plating, barrier: turn.barrier,
    });

    if (turn.recovery) {
      enemyHp += turn.recovery;
      addFrame('renewal', turn.recovery, turn.turn);
    }
    if (turn.counter === null) return;
    if (turn.skipped) {
      addFrame('stun', turn.incoming, turn.turn, [], {
        items: [{ id: runes.find(rune => rune.stun).id, effect: 'stun' }],
      });
      return;
    }
    const retaliation = Math.min(heroHp, turn.counter);
    heroHp -= retaliation;
    const counterFlags = [];
    if (turn.incoming > turn.counter) counterFlags.push('block');
    if (turn.evenBonus) counterFlags.push('alternate-counter');
    if (turn.firstBonus) counterFlags.push('first-counter');
    if (turn.rageBonus) counterFlags.push('rage');
    // Attribute the actual blocked HP: permanent guard first, then the single-use shields.
    const baseGuard = Math.min(turn.incoming, hero.guard ?? 0);
    let remaining = turn.incoming - baseGuard;
    const items = [];
    for (const effect of ['guard', 'shield']) {
      if (effect === 'shield' && !turn.shieldAvailable) continue;
      for (const rune of runes) {
        const capacity = (rune.type === effect ? rune.power : 0) + (rune[effect] ?? 0);
        const blocked = Math.min(remaining, capacity);
        if (blocked > 0) items.push({ id: rune.id, effect, blocked });
        remaining -= blocked;
      }
    }
    addFrame('counter', retaliation, turn.turn, counterFlags, {
      incoming: turn.incoming, absorbed: turn.incoming - turn.counter, baseGuard, items,
      shieldSpent: turn.shieldAvailable > 0,
    });
  }, physicalPierce, magicPierce);
  return { frames, startHeroHp: health, startEnemyHp: enemy.hp };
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
    const remainingSlots = RUNE_SLOTS - chosen.length;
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
    const finished = index === items.length || remaining === 0 || chosen.length === RUNE_SLOTS;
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
    search(index + 1, cost + item.rune.cost, addEffects(optimisticChosen, item.effects), [...chosen, item.rune], `Взять «${item.rune.name}»`);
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
  const allRunes = (1 << runes.length) - 1;
  const bundles = [{ mask: 0, runes: [] }];
  for (const [index, rune] of runes.entries()) {
    for (const bundle of bundles.slice()) {
      if (bundle.runes.length < RUNE_SLOTS) {
        bundles.push({ mask: bundle.mask | (1 << index), runes: [...bundle.runes, rune] });
      }
    }
  }
  const options = enemies.map(enemy => {
    return bundles.map(bundle => ({ ...bundle, ...previewFight(hero, enemy, bundle.runes) }))
      .filter(option => option.cost <= energy);
  });

  function evaluate(index, hp, charge, available, option) {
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
  return { best: openings[0], openings, winningRoutes, totalRoutes };
}
