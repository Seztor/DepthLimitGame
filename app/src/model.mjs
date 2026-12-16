export const RUNE_SLOTS = 2;

export function loadoutSlots(runes) {
  return runes.reduce((total, rune) => total + (rune.slotCost ?? 1), 0);
}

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

export function runeEffects(rune, enemy, sharedPiercing) {
  return {
    power: runeDamage(rune, enemy, rune.power, sharedPiercing),
    opening: runeDamage(rune, enemy, rune.opening ?? 0, sharedPiercing),
    shield: (rune.type === 'shield' ? rune.power : 0) + (rune.shield ?? 0),
    guard: (rune.type === 'guard' ? rune.power : 0) + (rune.guard ?? 0),
    initiative: rune.initiative ?? 0,
    stun: Number(Boolean(rune.stun)),
  };
}

export const noEffects = { power: 0, opening: 0, shield: 0, guard: 0, initiative: 0, stun: 0 };

export function addEffects(a, b) {
  return {
    power: a.power + b.power, opening: a.opening + b.opening, shield: a.shield + b.shield,
    guard: a.guard + b.guard, initiative: a.initiative + b.initiative, stun: a.stun + b.stun,
  };
}

export function combatImpact(hero, enemy, effects, recordTurn, physicalPierce = hero.pierce, magicPierce = hero.magicPierce) {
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
  const enemyActsFirst = (enemy.initiative ?? 0) > (hero.initiative ?? 0) + effects.initiative;
  if (enemyActsFirst) {
    const incoming = enemy.attack + (enemy.ambush ?? 0);
    const skipped = false;
    const hit = skipped ? 0 : Math.max(0, incoming - guard - shield);
    loss += hit;
    absorbed += incoming - hit;
    if (!skipped) shield = 0;
    if (recordTurn) recordTurn({ turn: 0, attack: 0, counter: hit, incoming, skipped, shieldAvailable: effects.shield, initiative: true });
  }
  for (let turn = 1; turn <= rounds; turn++) {
    const counter = turn / interval;
    const retaliates = turn < rounds && turn % interval === 0;
    const counterNumber = counter + (enemyActsFirst ? 1 : 0);
    const evenBonus = counterNumber % 2 === 0 ? (enemy.rage ?? 0) : 0;
    const firstBonus = counterNumber === 1 ? (enemy.ambush ?? 0) : 0;
    const rageBonus = (counterNumber - 1) * (enemy.ramp ?? 0);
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

export function loadoutEffects(runes, enemy, hero) {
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
    if (turn.initiative) {
      if (turn.skipped) {
        addFrame('stun', turn.incoming, turn.turn, [], {
          items: [{ id: runes.find(rune => rune.stun).id, effect: 'stun' }],
        });
        return;
      }
      const retaliation = Math.min(heroHp, turn.counter);
      heroHp -= retaliation;
      const baseGuard = Math.min(turn.incoming, hero.guard ?? 0);
      const items = [];
      let blocked = turn.incoming - turn.counter - baseGuard;
      for (const rune of runes) {
        const capacity = (rune.type === 'guard' ? rune.power : 0) + (rune.guard ?? 0);
        const amount = Math.min(blocked, capacity);
        if (amount > 0) items.push({ id: rune.id, effect: 'guard', blocked: amount });
        blocked -= amount;
      }
      if (turn.shieldAvailable) {
        for (const rune of runes) {
          const capacity = (rune.type === 'shield' ? rune.power : 0) + (rune.shield ?? 0);
          const amount = Math.min(blocked, capacity);
          if (amount > 0) items.push({ id: rune.id, effect: 'shield', blocked: amount });
          blocked -= amount;
        }
      }
      addFrame('counter', retaliation, turn.turn, ['first-counter'], {
        incoming: turn.incoming, absorbed: turn.incoming - turn.counter, baseGuard, items,
        shieldSpent: turn.shieldAvailable > 0,
      });
      return;
    }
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
