import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { combinedPiercing, effectiveResistance, findLoadout, loadoutSlots, planRoute, previewFight, runeDamage, RUNE_SLOTS, sharedArmorPiercing, traceFight } from '../src/optimization.mjs';
import { auditItemMatchups, verifyBastionProgression, verifyBossProgression, verifyCampInventory, verifyDefeatReview, verifyDraftAndDrops, verifyEncounterGeneration, verifyGlossary, verifyHintsOnlyDuringTutorial, verifyIconsAndHelp, verifyItemBalance, verifyProgressiveSlots, verifyStarterItemsNeverDropAgain, verifyTrainingScenarios, verifyTutorial } from './balance-helpers.mjs';

const hero = { physical: 8, magic: 4, guard: 1, pierce: 3, magicPierce: 2 };
const runes = [
  { type: 'physical', name: 'Разрез', cost: 2, power: 15, pierce: 50 },
  { type: 'physical', name: 'Засада', cost: 2, power: 13, pierce: 30, opening: 11 },
  { type: 'magic', name: 'Громовой захват', cost: 5, power: 12, pierce: 25, stun: true },
  { type: 'shield', name: 'Каменная печать', cost: 2, power: 5 },
  { type: 'shield', name: 'Бастион', cost: 5, power: 8, guard: 3 },
  { type: 'guard', name: 'Стойка', cost: 2, power: 2 },
];
const enemies = [
  { hp: 51, armor: 45, ward: 10, attack: 7, plating: 7 },
  { hp: 55, armor: 10, ward: 55, attack: 8, renewal: 8 },
  { hp: 49, armor: 30, ward: 30, attack: 9, ambush: 6 },
  { hp: 50, armor: 10, ward: 35, attack: 8, ramp: 2, rage: 3 },
  { hp: 47, armor: -10, ward: 45, attack: 7, barrier: 28, renewal: 6 },
  { hp: 72, armor: 20, ward: -12, attack: 15, counterInterval: 2, ramp: 3, rage: 2, ambush: 3 },
];

function subsets(available) {
  const choices = [[]];
  for (const [index, rune] of available.entries()) {
    choices.push([rune]);
    for (const next of available.slice(index + 1)) choices.push([rune, next]);
  }
  return choices;
}

function playCounterByCounter(enemy, set) {
  const stackPiercing = values => values.filter(value => value > 0)
    .reduce((total, value) => total + value - total * value / 100, 0);
  const armorPiercing = stackPiercing([hero.pierce, ...set
    .filter(item => item.type === 'physical')
    .map(item => item.pierce ?? 0)]);
  const magicPiercing = stackPiercing([hero.magicPierce, ...set
    .filter(item => item.type === 'magic')
    .map(item => item.pierce ?? 0)]);
  const multiplier = (resistance, pierce = 0) => Math.round((100 - (resistance - pierce)) * 100);
  let raw = hero.physical * multiplier(enemy.armor, armorPiercing) + hero.magic * multiplier(enemy.ward, magicPiercing);
  let opening = 0;
  let guard = hero.guard;
  let shield = 0;
  let stun = false;
  for (const rune of set) {
    if (rune.type === 'physical' || rune.type === 'magic') {
      const factor = rune.type === 'physical'
        ? multiplier(enemy.armor, armorPiercing)
        : multiplier(enemy.ward, magicPiercing);
      raw += rune.power * factor;
      opening += (rune.opening ?? 0) * factor;
    }
    guard += (rune.type === 'guard' ? rune.power : 0) + (rune.guard ?? 0);
    shield += (rune.type === 'shield' ? rune.power : 0) + (rune.shield ?? 0);
    stun ||= Boolean(rune.stun);
  }
  const damage = Math.max(1, Math.floor(raw / 10000));
  const firstBeforeBarrier = Math.max(0, Math.max(1, Math.floor((raw + opening) / 10000)) - (enemy.plating ?? 0));
  let barrier = enemy.barrier ?? 0;
  const firstDamage = Math.max(0, firstBeforeBarrier - barrier);
  let hp = enemy.hp;
  let loss = 0;
  let absorbed = 0;
  let rounds = 0;
  let counters = 0;
  let stunned = false;
  while (hp > 0) {
    rounds++;
    const strike = rounds === 1 ? firstBeforeBarrier : damage;
    const blocked = Math.min(barrier, strike);
    barrier -= blocked;
    hp -= strike - blocked;
    if (hp <= 0) break;
    if (rounds === 1) hp = Math.min(enemy.hp, hp + (enemy.renewal ?? 0));
    if (rounds % (enemy.counterInterval ?? 1) !== 0) continue;
    counters++;
    const rawHit = enemy.attack + (counters - 1) * (enemy.ramp ?? 0) +
      (counters === 1 ? (enemy.ambush ?? 0) : 0) + (counters % 2 === 0 ? (enemy.rage ?? 0) : 0);
    if (counters === 1 && stun) {
      stunned = true;
      absorbed += rawHit;
      continue;
    }
    const hit = Math.max(0, rawHit - guard - shield);
    shield = 0;
    loss += hit;
    absorbed += rawHit - hit;
  }
  return { cost: set.reduce((sum, rune) => sum + rune.cost, 0), damage, firstDamage, rounds, loss, absorbed, stunned };
}

test('battle prediction and branch and bound match exhaustive choices', () => {
  for (const enemy of enemies) {
    const outcomes = subsets(runes).map(set => {
      const expected = playCounterByCounter(enemy, set);
      assert.deepEqual(previewFight(hero, enemy, set), expected);
      return expected;
    });
    for (let budget = 0; budget <= 12; budget++) {
      for (const exact of [false, true]) {
        const best = outcomes.filter(fight => exact ? fight.cost === budget : fight.cost <= budget)
          .sort((a, b) => a.loss - b.loss || a.rounds - b.rounds || a.cost - b.cost || b.damage - a.damage)[0];
        const found = findLoadout(runes, hero, enemy, budget, exact).best;
        if (found) {
          const { runes: chosen, ...outcome } = found;
          assert.ok(chosen.length <= 2);
          assert.deepEqual(outcome, best);
        } else {
          assert.equal(best, undefined);
        }
      }
    }
  }
});

test('the percentage counts whole legal rune allocations, including losing allocations', () => {
  function enumerate(roster, available, energy, health) {
    if (!roster.length) return { legal: 1, winning: Number(health > 0) };
    const total = { legal: 0, winning: 0 };
    for (const set of subsets(available)) {
      const fight = playCounterByCounter(roster[0], set);
      if (fight.cost > energy) continue;
      const rest = enumerate(roster.slice(1), available.filter(rune => !set.includes(rune)),
        energy - fight.cost, health - fight.loss);
      total.legal += rest.legal;
      total.winning += rest.winning;
    }
    return total;
  }
  const roster = [enemies[1], enemies[4], enemies[5]];
  for (const health of [1, 16, 28, 90]) {
    for (const energy of [0, 4, 12]) {
      const result = planRoute({ hero, enemies: roster, runes, health, energy, countRoutes: true });
      assert.deepEqual({ legal: result.totalRoutes, winning: result.winningRoutes }, enumerate(roster, runes, energy, health));
      assert.equal(result.best.wins === roster.length, result.winningRoutes > 0);
      for (const first of result.openings) {
        const remaining = runes.filter(item => !first.runes.includes(item));
        const tail = enumerate(roster.slice(1), remaining, energy - first.cost, health - first.loss);
        assert.equal(first.totalContinuations, tail.legal);
        assert.equal(first.completions, tail.winning);
      }
    }
  }
});

test('random sectors retain the configured win rate on varied and low-health builds', () => {
  assert.equal(verifyEncounterGeneration(), 405);
});

test('one-charge piercing does not outdamage the heavy strike or enable a golem one-shot', () => {
  assert.ok(verifyItemBalance());
});

test('four bosses join the route at sections 3, 6, 9 and 12', () => {
  assert.ok(verifyBossProgression());
});

test('all 50 items have a beneficial matchup and all 16 enemies have valid results across four hero profiles', () => {
  const audit = auditItemMatchups();
  assert.deepEqual([audit.items, audit.enemies, audit.profiles], [50, 16, 4]);
  assert.equal(audit.matchups.length, 64);
  assert.ok(Object.values(audit.singleImprovement).every(count => count > 0));
  for (const matchup of audit.matchups) {
    assert.ok(Number.isFinite(matchup.damage) && matchup.damage > 0);
    assert.ok(Number.isFinite(matchup.loss) && matchup.loss >= 0);
    assert.ok(matchup.rounds >= 1);
    assert.ok(matchup.cost <= 12);
  }
});

test('piercing below zero increases only its own damage source', () => {
  const enemy = { armor: 35, ward: 10 };
  assert.equal(effectiveResistance(enemy.armor, 50), -15);
  assert.equal(runeDamage({ type: 'physical', power: 100, pierce: 50 }, enemy), 11500);
  assert.equal(runeDamage({ type: 'physical', power: 100, pierce: 20 }, enemy), 8500);
  assert.equal(runeDamage({ type: 'magic', power: 100, pierce: 25 }, enemy), 11500);
});

test('armor penetration stacks symmetrically with diminishing returns for the two physical items', () => {
  const first = { type: 'physical', name: 'Разрез', cost: 2, power: 20, pierce: 50 };
  const second = { type: 'physical', name: 'Бронебойная игла', cost: 1, power: 20, pierce: 65 };
  const magic = { type: 'magic', name: 'Лунная призма', cost: 2, power: 20, pierce: 56 };
  const enemy = { armor: 35, ward: 40, hp: 140, attack: 6 };
  const base = { physical: 10, magic: 0 };
  assert.equal(sharedArmorPiercing([first, second]), 82.5);
  assert.equal(sharedArmorPiercing([second, first]), 82.5);
  assert.equal(sharedArmorPiercing([first, { ...second, pierce: 50 }]), 75);
  assert.equal(sharedArmorPiercing([first, magic]), undefined);
  assert.equal(effectiveResistance(enemy.armor, sharedArmorPiercing([first, second])), -47.5);
  assert.equal(previewFight(base, enemy, [first, second]).damage, 73);
  assert.deepEqual(previewFight(base, enemy, [first, second]), previewFight(base, enemy, [second, first]));
  assert.deepEqual(findLoadout([magic, second, first], base, enemy, 3).best.runes, [second, first]);
  assert.ok(traceFight(base, enemy, [first, second], 50).frames[0].flags.includes('armor-penetration'));
});

test('base and item piercing stack diminishingly for physical and magical damage', () => {
  const physicalItems = [
    { type: 'physical', cost: 1, power: 10, pierce: 50 },
    { type: 'physical', cost: 1, power: 10, pierce: 65 },
  ];
  const magicItems = [
    { type: 'magic', cost: 1, power: 10, pierce: 40 },
    { type: 'magic', cost: 1, power: 10, pierce: 30 },
  ];
  const enemy = { hp: 140, armor: 60, ward: 60, attack: 6 };
  assert.equal(combinedPiercing(20, physicalItems, 'physical'), 86);
  assert.equal(combinedPiercing(15, magicItems, 'magic'), 64.3);
  assert.equal(previewFight({ physical: 10, magic: 0, pierce: 20 }, enemy, physicalItems).damage, 37);
  assert.equal(previewFight({ physical: 0, magic: 10, magicPierce: 15 }, enemy, magicItems).damage, 31);
});

test('initiative adds an opening enemy strike that agility and the Steel Bracer can prevent', () => {
  const slowHero = { physical: 0, magic: 0, guard: 0, initiative: 0 };
  const fastEnemy = { hp: 20, armor: 0, ward: 0, attack: 8, initiative: 1 };
  const exposed = previewFight(slowHero, fastEnemy, []);
  assert.equal(exposed.loss, 160);
  assert.equal(traceFight(slowHero, fastEnemy, [], 200).frames[0].kind, 'counter');
  assert.equal(traceFight(slowHero, fastEnemy, [], 200).frames[0].turn, 0);
  const stun = { type: 'magic', cost: 0, power: 0, stun: true };
  assert.equal(previewFight(slowHero, fastEnemy, [stun]).loss, 152);
  const oneShotEnemy = { ...fastEnemy, hp: 1, attack: 10 };
  assert.equal(previewFight({ ...slowHero, physical: 1 }, oneShotEnemy, [stun]).loss, 10);
  const stunnedReplay = traceFight(slowHero, fastEnemy, [stun], 200).frames;
  assert.equal(stunnedReplay[0].kind, 'counter');
  assert.equal(stunnedReplay.find(frame => frame.kind === 'stun').turn, 1);
  const bracer = { type: 'guard', cost: 2, power: 2, initiative: 1 };
  assert.equal(previewFight(slowHero, fastEnemy, [bracer]).loss, 114);
  assert.equal(previewFight({ ...slowHero, initiative: 1 }, fastEnemy, []).loss, 152);
});

test('the Forge Hammer occupies both combat slots and cannot be paired with another item', () => {
  const hammer = { id: 'forge', type: 'physical', cost: 5, power: 52, slotCost: 2 };
  const companion = { id: 'spark', type: 'magic', cost: 1, power: 18 };
  assert.equal(loadoutSlots([hammer]), RUNE_SLOTS);
  assert.equal(loadoutSlots([companion]), 1);
  assert.equal(loadoutSlots([hammer, companion]), 3);
  const result = findLoadout([hammer, companion], hero, enemies[0], 12).best;
  assert.ok(result.runes.length <= 1);
  assert.ok(!result.runes.includes(hammer) || !result.runes.includes(companion));
  const route = planRoute({ hero, enemies: enemies.slice(0, 2), runes: [hammer, companion, runes[0]], health: 28, energy: 12 });
  assert.ok(route.openings.every(opening => loadoutSlots(opening.runes) <= RUNE_SLOTS));
  assert.ok(route.openings.every(opening => !opening.runes.includes(hammer) || opening.runes.length === 1));
});

test('the draft is random and rewards exhaust without repeating, including unclaimed offers', () => {
  assert.ok(verifyDraftAndDrops() >= 15);
});

test('starter items never reappear after forging consumes them', () => {
  assert.ok(verifyStarterItemsNeverDropAgain());
});

test('camp keeps swapped and unclaimed equipment separate from the six active slots', () => {
  assert.ok(verifyCampInventory());
});

test('active equipment grows to seven slots before the fourth section', () => {
  assert.ok(verifyProgressiveSlots());
});

test('the trial uses real combat and preserves an in-progress draft after skip, loss and victory', () => {
  assert.ok(verifyTutorial());
});

test('a defeat review identifies the first irreversible choice and resets with the run', () => {
  assert.ok(verifyDefeatReview());
});

test('forecasts and solver results stay hidden while the run is still in progress', () => {
  assert.ok(verifyHintsOnlyDuringTutorial());
});

test('tutorial planning uses real combat, locks the allocation and preserves the original run', () => {
  assert.ok(verifyTrainingScenarios());
});

test('items and different effects have unique sprites, with consistent icons in rules and recipes', () => {
  assert.ok(verifyIconsAndHelp());
});

test('the glossary covers the live catalog and finds names, components and effects', () => {
  assert.ok(verifyGlossary());
});

test('Bastion requires two rewards and can be made from both saved components', () => {
  assert.ok(Number.isInteger(verifyBastionProgression()));
});

test('battle replay records real HP changes and stops on a lethal hit', () => {
  for (const enemy of enemies) {
    for (const runesInBattle of subsets(runes)) {
      const prediction = previewFight(hero, enemy, runesInBattle);
      for (const health of [1, 200]) {
        const replay = traceFight(hero, enemy, runesInBattle, health);
        const final = replay.frames.at(-1);
        assert.equal(final.heroHp, Math.max(0, health - prediction.loss));
        if (prediction.loss >= health) {
          assert.equal(final.kind, 'counter');
          assert.ok(final.enemyHp > 0);
        } else {
          assert.equal(final.enemyHp, 0);
          assert.equal(final.turn, prediction.rounds);
        }
      }
    }
  }
  const replay = traceFight(hero, enemies[1], [runes[2], runes[4]], 30);
  assert.deepEqual(replay.frames.slice(0, 3).map(frame => frame.kind), ['strike', 'renewal', 'stun']);
  assert.ok(replay.frames.some(frame => frame.kind === 'counter' && frame.flags.includes('block')));
});

test('replay attributes only actual blocked damage and consumes shields after the first uncancelled counter', () => {
  const base = { physical: 1, magic: 0, guard: 0 };
  const foe = { hp: 5, attack: 7, armor: 0, ward: 0 };
  const seal = { id: 'seal', type: 'shield', power: 6, cost: 2 };
  const fight = (enemy, items, fighter = base) => traceFight(fighter, enemy, items, 50).frames;
  const counters = fight(foe, [seal]).filter(frame => frame.kind === 'counter');
  assert.deepEqual(counters[0].items, [{ id: 'seal', effect: 'shield', blocked: 6 }]);
  assert.equal(counters[0].amount, 1);
  assert.equal(counters[1].absorbed, 0);
  assert.deepEqual(counters[1].items, []);

  const weak = fight({ ...foe, attack: 3 }, [seal]).find(frame => frame.kind === 'counter');
  assert.equal(weak.amount, 0);
  assert.equal(weak.items[0].blocked, 3);

  const mirror = { ...seal, id: 'mirror', stun: true };
  const bracer = { id: 'bracer', type: 'guard', power: 2, cost: 2 };
  const events = fight(foe, [mirror, bracer], { ...base, guard: 1 });
  assert.equal(events.find(frame => frame.kind === 'stun').items[0].id, 'mirror');
  const hit = events.find(frame => frame.kind === 'counter');
  assert.equal(hit.baseGuard, 1);
  assert.equal(hit.shieldSpent, true);
  assert.deepEqual(hit.items, [
    { id: 'bracer', effect: 'guard', blocked: 2 },
    { id: 'mirror', effect: 'shield', blocked: 4 },
  ]);
  assert.equal(hit.absorbed, 7);
});

test('replay keeps both attacking items on the same hit and marks the opening bonus only once', () => {
  const blade = { id: 'blade', type: 'physical', power: 3, opening: 2, cost: 1 };
  const spark = { id: 'spark', type: 'magic', power: 3, cost: 1 };
  const replay = traceFight(hero, { hp: 90, attack: 1, armor: 10, ward: 5 }, [blade, spark], 30);
  const hits = replay.frames.filter(frame => frame.kind === 'strike');
  assert.deepEqual(hits[0].items.map(item => item.effect), ['physical', 'magic']);
  assert.equal(hits[0].items[0].opening, true);
  assert.equal(hits[1].items[0].opening, false);
});
