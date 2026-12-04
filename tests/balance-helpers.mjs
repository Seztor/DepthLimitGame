import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as optimization from '../dist/optimization.mjs';

// Run the same battle, reward and forging transitions as the browser.
const gameSource = readFileSync(new URL('../dist/game.mjs', import.meta.url), 'utf8').replace(/^import[^\n]*\n/gm, '');

const element = {
  innerHTML: '',
  addEventListener() {},
  setAttribute() {},
  querySelector() { return null; },
  querySelectorAll() { return []; },
};

function runGame(driver, bindings = {}) {
  return runInNewContext(gameSource + '\n' + driver, {
    ...optimization, initAudio() {}, setBattleMix() {}, playBattleSound() {}, assert, crypto,
    document: { ...element, body: { classList: { toggle() {} } }, querySelector() { return element; } },
    window: { addEventListener() {} }, ...bindings,
  });
}

export function verifyEncounterGeneration() {
  return runGame(String.raw`
    const builds = [
      { stats: { physical: 8, magic: 4, guard: 5 }, runes: [initialRunes[2], initialRunes[4], ...rewards.slice(-3), recipes[0].rune] },
      { stats: { physical: 28, magic: 4, pierce: 24 }, runes: initialRunes.filter(rune => rune.type !== 'magic').concat(rewards.slice(0, 2)) },
      { stats: { physical: 8, magic: 26, magicPierce: 18 }, runes: initialRunes.filter(rune => rune.type !== 'physical').concat(recipes.at(-1).rune, rewards[1]) },
    ];
    let checked = 0;
    const rosters = new Set();
    const seen = new Set();
    for (const seed of [0, 1, 2, 0x9e3779b9, 0xffffffff]) {
      for (const sector of [1, 5, 15, 50, 200]) {
        const raw = sectorEnemies(sector, seed);
        assert.deepEqual(raw, sectorEnemies(sector, seed));
        assert.equal(new Set(raw.map(enemy => enemy.name)).size, 3);
        rosters.add(raw.map(enemy => enemy.name).join('/'));
        for (const enemy of raw) seen.add(enemy.name);
        for (const { stats, runes } of builds) {
          for (const health of [1, 18, 30]) {
            const target = targetWinRate(sector);
            const route = prepareEncounter(raw, stats, runes, health, 12, target);
            assert.deepEqual(route.enemies.map(enemy => enemy.name), raw.map(enemy => enemy.name));
            assert.ok(route.qualified);
            assert.ok(passesBalance(route.plan, target));
            const winning = route.plan.openings.filter(plan => plan.completions > 0);
            assert.equal(new Set(winning.map(plan => plan.mask)).size, winning.length);
            for (const plan of winning) {
              const used = plan.steps.flatMap(step => step.runes.map(rune => rune.id));
              assert.equal(new Set(used).size, used.length);
              assert.ok(plan.steps.reduce((total, step) => total + step.cost, 0) <= 12);
              const after = health - plan.steps.reduce((total, step) => total + step.loss, 0);
              assert.equal(after, plan.hp);
              assert.ok(after > 0);
            }
            const harder = raw.map(enemy => scaleThreat(enemy, route.threat + 1));
            const harderPlan = planRoute({ enemies: harder, hero: stats, runes, health, energy: 12, countRoutes: true });
            assert.ok(!passesBalance(harderPlan, target));
            checked++;
          }
        }
      }
    }
    assert.ok(rosters.size >= 15);
    assert.equal(seen.size, creatures.length);
    checked;
  `);
}

export function verifyItemBalance() {
  return runGame(String.raw`
    reset(0);
    const needle = rewards.find(item => item.id === 'needle');
    const rift = rewards.find(item => item.id === 'rift');
    const sabre = rewards.find(item => item.id === 'sabre');
    const heavy = initialRunes.find(item => item.id === 'heavy');
    const golem = creatures.find(enemy => enemy.name === 'Каменный голем');
    const stats = hero();
    assert.ok(previewFight(stats, golem, [needle]).firstDamage <= previewFight(stats, golem, [heavy]).firstDamage);
    assert.ok(previewFight(stats, golem, [needle, rift]).firstDamage < golem.hp);
    assert.ok(Math.abs(runeDamage(rift, golem) - runeDamage(sabre, golem)) < 100);
    true;
  `);
}

export function verifyDamageStatBalance() {
  return runGame(String.raw`
    reset(0);
    assert.equal(hero().physical, hero().magic);
    assert.equal(hero().pierce, hero().magicPierce);
    state.stats.agility = 6;
    state.stats.intellect = 6;
    assert.equal(hero().physical, hero().magic);
    assert.equal(hero().pierce, hero().magicPierce);
    state.stats.agility = 20;
    state.stats.intellect = 20;
    assert.equal(hero().pierce, hero().magicPierce);
    true;
  `);
}

export function verifyResistanceStacking() {
  return runGame(String.raw`
    reset(0);
    state.stats.agility = 20;
    state.stats.intellect = 20;
    const physical = combinedPiercing(hero().pierce, [
      recipes.find(recipe => recipe.rune.id === 'crusher').rune,
      recipes.find(recipe => recipe.rune.id === 'shellbreaker').rune,
    ], 'physical');
    const magical = combinedPiercing(hero().magicPierce, [
      rewards.find(rune => rune.id === 'prism'),
      recipes.find(recipe => recipe.rune.id === 'eclipse').rune,
    ], 'magic');
    assert.equal(physical, 58.35);
    assert.equal(magical, 58.35);
    assert.equal(effectiveResistance(75, physical), 16.65);
    assert.equal(effectiveResistance(75, magical), 16.65);
    true;
  `);
}

export function verifyCampInventory() {
  return runGame(String.raw`
    reset(12345);
    state.draftChoices = initialRunes;
    initialRunes.forEach(item => actions['draft-pick'](item.id));
    startRun();
    const starter = state.runes[0];
    const spare = rewards.find(rune => rune.id === 'rift');
    let gear = prepareCamp(state, spare);
    gear = equipFromBackpack(gear, spare.id, 0);
    assert.equal(gear.runes[0], spare);
    assert.equal(gear.backpack[0], starter);
    gear = equipFromBackpack(gear, starter.id, 0);
    assert.equal(gear.backpack[0], spare);
    const crusher = recipes.find(recipe => recipe.rune.id === 'crusher');
    gear = forgeInCamp(gear, crusher);
    assert.equal(gear.runes[0], crusher.rune);
    assert.equal(gear.runes.length, MAX_RUNES);
    assert.ok(!allOwnedRunes(gear).some(rune => crusher.parts.includes(rune.id)));

    const amulet = rewards.find(rune => rune.id === 'amulet');
    gear = prepareCamp(state, amulet);
    const shield = rewards.find(rune => rune.id === 'aegis');
    gear.backpack.push(shield);
    gear = equipFromBackpack(gear, shield.id, 5);
    const echoWard = recipes.find(recipe => recipe.rune.id === 'echo-ward');
    gear = forgeInCamp(gear, echoWard);
    assert.equal(gear.backpack[0], echoWard.rune);
    assert.equal(gear.runes.length, MAX_RUNES);
    assert.equal(forgeInCamp(gear, recipes[0]), gear);
    gear = equipFromBackpack(gear, echoWard.rune.id, 5);
    assert.equal(gear.backpack[0], shield);
    const first = gear.runes[0];
    const last = gear.runes[5];
    gear = moveCampRune(gear, { zone: 'slot', index: 0 }, { zone: 'slot', index: 5 });
    assert.equal(gear.runes[0], last);
    assert.equal(gear.runes[5], first);
    gear = moveCampRune(gear, { zone: 'slot', index: 0 }, { zone: 'pack' });
    assert.equal(gear.runes[0], null);
    assert.equal(gear.runes[5], first);
    assert.ok(gear.backpack.includes(last));
    gear = moveCampRune(gear, { zone: 'pack', id: last.id }, { zone: 'slot', index: 0 });
    assert.equal(equippedCount(gear), MAX_RUNES);
    assert.equal(gear.runes[0], last);
    assert.ok(!gear.backpack.includes(last));

    for (let fight = 0; fight < 3; fight++) {
      actions['apply-plan']();
      resolveFight();
      assert.ok(state.last.won);
      advance();
    }
    actions['stat-pick']('strength');
    const incoming = state.offers[0];
    actions['reward-pick'](incoming.id);
    const stored = state.runes[2];
    actions['camp-slot']('2');
    actions['camp-stow']();
    assert.equal(equippedCount(state.camp), MAX_RUNES - 1);
    nextSector();
    assert.equal(state.sector, 1);
    actions['camp-select'](incoming.id);
    const empty = state.camp.runes.indexOf(null);
    actions['camp-slot'](String(empty));
    nextSector();
    assert.equal(state.sector, 2);
    assert.equal(state.runes.length, MAX_RUNES);
    assert.equal(state.runes[empty], incoming);
    assert.ok(state.backpack.includes(stored));
    for (let fight = 0; fight < 3; fight++) {
      actions['apply-plan']();
      resolveFight();
      advance();
    }
    actions['stat-pick']('agility');
    const gift = state.offers[0];
    actions['reward-pick'](gift.id);
    nextSector();
    assert.equal(state.sector, 3);
    assert.ok(state.backpack.includes(gift));
    assert.ok(!state.runes.includes(gift));
    assert.equal(state.runes.length, MAX_RUNES);
    true;
  `);
}

export function verifyBastionProgression() {
  return runGame(String.raw`
    const bastion = recipes.find(recipe => recipe.rune.id === 'bastion');
    assert.ok(!recipeAvailable(bastion, initialRunes));
    for (const reward of rewards) assert.ok(!recipeAvailable(bastion, [...initialRunes, reward]));

    function clearSector() {
      for (let fight = 0; fight < 3; fight++) {
        actions['apply-plan']();
        resolveFight();
        assert.ok(state.last.won);
        advance();
      }
    }

    let completed = null;
    for (let seed = 0; seed < 80 && completed === null; seed++) {
      reset(seed);
      state.draftChoices = initialRunes;
      initialRunes.forEach(item => actions['draft-pick'](item.id));
      startRun();
      clearSector();
      const firstPart = state.offers.find(rune => bastion.parts.includes(rune.id));
      if (!firstPart) continue;
      actions['stat-pick']('strength');
      actions['reward-pick'](firstPart.id);
      actions['recipe-pick']('bastion');
      assert.equal(state.camp.forged, '');
      nextSector();
      assert.ok(state.backpack.includes(firstPart));

      clearSector();
      const secondPart = state.offers.find(rune => rune !== firstPart && bastion.parts.includes(rune.id));
      if (!secondPart) continue;
      actions['stat-pick']('strength');
      actions['reward-pick'](secondPart.id);
      actions['recipe-pick']('bastion');
      assert.equal(state.camp.forged, 'bastion');
      assert.deepEqual(state.camp.backpack.map(rune => rune.id), ['bastion']);
      assert.equal(equippedCount(state.camp), MAX_RUNES);
      nextSector();
      assert.ok(state.backpack.includes(bastion.rune));
      completed = seed;
    }
    assert.notEqual(completed, null);
    completed;
  `);
}

export function verifyDraftAndDrops() {
  return runGame(String.raw`
    const pools = new Set();
    for (let seed = 0; seed < 15; seed++) {
      const offered = starterChoices(seed);
      assert.equal(offered.length, 10);
      assert.equal(new Set(offered).size, offered.length);
      assert.ok(offered.filter(item => item.type === 'physical').length >= 3);
      assert.ok(offered.filter(item => item.type === 'magic').length >= 3);
      assert.ok(offered.filter(item => item.type === 'shield' || item.type === 'guard').length >= 3);
      pools.add(offered.map(item => item.id).sort().join(','));
    }
    assert.ok(pools.size >= 10);
    for (const item of runePool.filter(item => !recipes.some(recipe => recipe.parts.includes(item.id)))) {
      assert.ok(item.type === 'shield' || item.type === 'guard' || item.pierce || item.opening || item.guard || item.stun, item.name);
    }
    reset(12345);
    const draft = state.draftChoices;
    draft.slice(0, 5).forEach(item => actions['draft-pick'](item.id));
    startRun();
    assert.equal(state.screen, 'draft');
    actions['draft-pick']('no-such-item');
    assert.equal(state.draftSelection.size, 5);
    actions['draft-pick'](draft[5].id);
    actions['draft-pick'](draft[6].id);
    startRun();
    assert.deepEqual(state.runes, draft.slice(0, 6));
    assert.equal(state.screen, 'prepare');

    const seen = new Set();
    for (let sector = 1; sector <= 10; sector++) {
      for (let room = 0; room < 3; room++) {
        actions['apply-plan']();
        resolveFight();
        assert.ok(state.last.won);
        advance();
      }
      for (const offered of state.offers) {
        assert.ok(!seen.has(offered.id));
        seen.add(offered.id);
      }
      actions['stat-pick']('strength');
      if (state.offers.length) actions['reward-pick'](state.offers[0].id);
      assert.equal(state.rewardStep, 3);
      nextSector();
    }
    assert.equal(seen.size, runePool.length - MAX_RUNES);
    assert.equal(state.offers.length, 0);
    assert.equal(state.sector, 11);
    seen.size;
  `);
}

export function verifyTutorial() {
  return runGame(String.raw`
    reset(12345);
    const draft = state;
    const initialPick = state.draftChoices[0].id;
    actions['draft-pick'](initialPick);
    assert.ok(!draftPanel().includes('Пробный бой'));

    startTutorial();
    assert.equal(state.screen, 'prepare');
    assert.equal(currentTutorialStep().id, 'route');
    assert.equal(currentEnemy().armor, 75);
    assert.equal(state.energy, 5);
    assert.equal(state.runes.length, 4);
    assert.doesNotMatch(tutorialGuide(), /class="sprite/);
    actions['tutorial-next']();
    assert.equal(currentTutorialStep().id, 'health');
    actions['tutorial-back']();
    assert.equal(currentTutorialStep().id, 'route');
    actions['leave-tutorial']();
    assert.equal(state, draft);

    startTutorial();
    const seen = new Set([currentTutorialStep().id]);
    while (currentTutorialStep().id !== 'items') {
      actions['tutorial-next']();
      seen.add(currentTutorialStep().id);
    }
    actions['tutorial-next']();
    assert.equal(currentTutorialStep().id, 'items');
    actions.fight();
    assert.equal(state.screen, 'prepare');
    actions.rune('heavy');
    for (const id of ['forecast', 'search', 'bellman', 'fight']) {
      actions['tutorial-next']();
      assert.equal(currentTutorialStep().id, id);
      seen.add(id);
      if (id === 'search' || id === 'bellman') {
        assert.equal(state.tab, 'methods');
        assert.ok(sidebar(null).includes('План Беллмана'));
      }
    }
    actions.rune('heavy');
    actions.fight();
    assert.equal(state.screen, 'result');
    assert.equal(currentTutorialStep().id, 'replay');
    seen.add('replay');
    assert.equal(state.last.won, false);
    assert.equal(state.health, 0);
    assert.ok(resultPanel().includes('Попробовать другой набор'));

    actions['retry-tutorial']();
    assert.equal(state.health, 28);
    assert.equal(state.spent.size, 0);
    assert.equal(state.selected.size, 0);
    actions.rune('heavy');
    const heavy = previewFight(hero(), currentEnemy(), selection());
    actions.rune('heavy');
    actions.rune('spark');
    actions.rune('seal');
    const predicted = previewFight(hero(), currentEnemy(), selection());
    assert.ok(predicted.damage > heavy.damage);
    assert.ok(predicted.loss < heavy.loss);
    for (let index = 0; index < 4; index++) actions['tutorial-next']();
    actions.fight();
    assert.equal(state.last.won, true);
    assert.equal(state.last.loss, predicted.loss);
    assert.equal(state.energy, 0);
    assert.equal(state.cleared, 0);
    actions.advance();
    assert.equal(state.screen, 'result');
    actions['tutorial-next']();
    assert.equal(currentTutorialStep().id, 'summary');
    seen.add('summary');
    actions['tutorial-next']();
    assert.equal(state.screen, 'reward');
    assert.equal(currentTutorialStep().id, 'stat-reward');
    seen.add('stat-reward');
    actions['stat-pick']('strength');
    assert.equal(currentTutorialStep().id, 'item-reward');
    seen.add('item-reward');
    actions['reward-pick']('rift');
    assert.equal(currentTutorialStep().id, 'slots');
    seen.add('slots');
    assert.equal(equippedCount(state.camp), MAX_RUNES);
    assert.ok(state.camp.backpack.some(item => item.id === 'rift'));
    actions['tutorial-next']();
    assert.equal(currentTutorialStep().id, 'pack');
    seen.add('pack');
    actions['tutorial-next']();
    assert.equal(currentTutorialStep().id, 'forge');
    seen.add('forge');
    assert.equal(state.campMode, 'forge');
    actions['recipe-pick']('ambush');
    assert.equal(state.camp.forged, 'ambush');
    assert.equal(currentTutorialStep().id, 'descend');
    seen.add('descend');
    assert.equal(seen.size, tutorialSteps.length);
    actions['next-sector']();
    assert.equal(state.screen, 'reward');
    actions['camp-select']('rift');
    actions['camp-slot'](String(state.camp.runes.indexOf(null)));
    actions['next-sector']();

    assert.equal(state, draft);
    assert.deepEqual([...state.draftSelection], [initialPick]);
    assert.equal(state.health, 28);
    assert.equal(state.energy, 12);
    assert.equal(state.runes.length, 0);
    assert.equal(state.seenDrops.size, 0);
    state.draftChoices.slice(1, MAX_RUNES).forEach(item => actions['draft-pick'](item.id));
    actions['start-run']();
    assert.equal(state.screen, 'prepare');
    assert.equal(state.sector, 1);
    assert.equal(state.enemies.length, 3);
    const originalCampaign = state;
    actions.rune(initialPick);
    startTutorial();
    assert.equal(state.enemies.length, 1);
    assert.equal(state.selected.size, 0);
    actions['leave-tutorial']();
    assert.equal(state, originalCampaign);
    assert.ok(state.selected.has(initialPick));
    true;
  `);
}

export function verifyIconsAndHelp() {
  return runGame(String.raw`
    const itemIds = [...runePool.map(item => item.id), ...recipes.map(recipe => recipe.rune.id)];
    const iconIds = [...itemIds, ...spriteSheets.stats, ...spriteSheets.statuses, 'plating', 'renewal', 'stun', 'rage', 'strike'];
    assert.equal(new Set(iconIds.map(id => sprite(id))).size, iconIds.length);
    for (const effect of Object.keys(effectNames)) assert.ok(sprites.has(effect));
    const gear = { runes: [initialRunes[0]], backpack: [rewards.find(item => item.id === 'rift')] };
    const recipeMarkup = recipeCards(gear);
    const legend = recipesLegend();
    for (const location of Object.keys(recipeLocations)) {
      assert.ok(recipeMarkup.includes(recipeLocationIcon(location)));
      assert.ok(legend.includes(recipeLocationIcon(location)));
    }

    reset(12345);
    state.draftChoices.slice(0, MAX_RUNES).forEach(item => actions['draft-pick'](item.id));
    startRun();
    const rules = rulesContent();
    assert.ok(rules.includes(sprite('charge')));
    assert.ok(rules.includes(sprite('armor-penetration')));
    assert.ok(rules.includes(sprite('bastion')));
    const armor = resistanceStat({ armor: 35 }, 'physical', [rewards.find(item => item.id === 'rift'), rewards.find(item => item.id === 'needle')]);
    assert.ok(armor.includes('Вместе пробивают 36,25%'));
    assert.ok(armor.includes('35% → −1,25%'));
    const ward = resistanceStat(
      { ward: 10 },
      'magic',
      [rewards.find(item => item.id === 'prism'), rewards.find(item => item.id === 'ash')],
      { magicPierce: 15 },
    );
    assert.ok(ward.includes('Вместе пробивают 55,38%'));
    assert.ok(ward.includes('10% → −45,38%'));
    assert.ok(heroPanel().includes('data-action="open-backpack"'));
    for (const enemy of creatures) assert.ok(enemyStats(enemy).includes(sprite('counter')));
    for (const item of [...runePool, ...recipes.map(recipe => recipe.rune)]) {
      assert.ok(runeCard(item, { action: 'rune', active: false }).includes(chargeAmount(item.cost)));
    }
    assert.doesNotMatch([heroPanel(), rules, legend, recipeMarkup, methodsPanel()].join(''), /·/);
    true;
  `);
}

export function verifyGlossary() {
  return runGame(String.raw`
    const items = glossaryEntries('items');
    const monsters = glossaryEntries('monsters');
    assert.equal(items.length, runePool.length + recipes.length);
    assert.equal(monsters.length, creatures.length);
    for (const item of items) {
      const card = glossaryItem(item);
      assert.ok(card.includes(item.name));
      assert.ok(card.includes(chargeAmount(item.cost)));
      assert.ok(card.includes(runePrimary(item)));
    }
    for (const enemy of monsters) {
      const card = glossaryMonster(enemy);
      assert.ok(card.includes(enemy.name));
      assert.ok(card.includes(enemy.hp + ' HP'));
      for (const [, , description] of enemyAbilities(enemy)) assert.ok(card.includes(description));
    }
    assert.ok(glossaryEntries('items', 'тяжелый удар').some(item => item.id === 'heavy'));
    assert.ok(glossaryEntries('items', 'Оглушение').some(item => item.id === 'thunder'));
    assert.deepEqual(glossaryEntries('items', 'кольчуга').map(item => item.id), ['mail', 'bastion', 'iron-guard']);
    assert.deepEqual(glossaryEntries('monsters', 'БАРЬЕР').map(enemy => enemy.art), ['crypt-mage']);
    assert.equal(glossaryEntries('monsters', 'неизвестное имя').length, 0);
    const bastion = items.find(item => item.id === 'bastion');
    assert.ok(glossaryItem(bastion).includes('Эгида'));
    assert.ok(glossaryItem(bastion).includes('Кольчуга'));
    assert.ok(glossaryMonster(monsters.find(enemy => enemy.art === 'basilisk')).includes('−10%'));
    true;
  `);
}

export function simulateCampaigns(count = 24, cap = 18, adaptive = true) {
  const scenarios = [
    { name: 'План и кузница' },
    { name: 'Сила', stat: 'strength' },
    { name: 'Ловкость', stat: 'agility' },
    { name: 'Интеллект', stat: 'intellect' },
    { name: 'Без Громового захвата', excluded: 'thunder' },
    { name: 'Без Засады', excluded: 'ambush' },
    { name: 'Без Бастиона', excluded: 'bastion' },
    { name: 'Без Крушителя', excluded: 'crusher' },
    { name: 'Без Клейма пустоты', excluded: 'void-seal' },
    { name: 'Без кузницы', noForge: true },
    { name: 'Только текущий бой', local: true },
  ];
  const driver = String.raw`
    function nominalEncounter(enemies, hero, runes, health, energy) {
      return { enemies, threat: 100, plan: planRoute({ enemies, hero, runes, health, energy }) };
    }

    const prepareCalibratedEncounter = prepareEncounter;
    if (!adaptive) prepareEncounter = nominalEncounter;

    function rewardOptions(scenario) {
      const options = [];
      const offeredRunes = state.offers.length ? state.offers : [null];
      for (const stat of attributes) {
        if (scenario.stat && stat.id !== scenario.stat) continue;
        for (const offered of offeredRunes) {
          const camp = prepareCamp(state, offered);
          const choice = { statPick: stat.id, runePick: offered?.id ?? '' };
          options.push({ ...choice, camp });
          for (const rune of camp.backpack.slice(-3)) {
            for (let index = 0; index < MAX_RUNES; index++) {
              options.push({ ...choice, camp: equipFromBackpack(camp, rune.id, index) });
            }
          }
          if (scenario.noForge) continue;
          for (const recipe of recipes) {
            if (recipe.rune.id === scenario.excluded) continue;
            const forged = forgeInCamp(camp, recipe);
            if (forged === camp) continue;
            if (equippedCount(forged) === MAX_RUNES) {
              options.push({ ...choice, camp: forged });
            } else {
              for (const stored of forged.backpack.slice(-3)) {
                options.push({ ...choice, camp: equipFromBackpack(forged, stored.id, forged.runes.indexOf(null)) });
              }
            }
          }
        }
      }
      return options;
    }

    function considerReward(choice) {
      const original = state;
      const activeEncounter = prepareEncounter;
      state = {
        ...original, stats: { ...original.stats }, runes: [...original.runes],
        spent: new Set(original.spent), selected: new Set(original.selected), ...choice,
      };
      // Score every potential reward against the same enemies at nominal difficulty.
      prepareEncounter = nominalEncounter;
      try {
        nextSector();
        assert.equal(state.sector, original.sector + 1);
        assert.equal(state.room, 0);
        assert.equal(state.runes.length, MAX_RUNES);
        assert.equal(new Set(state.runes.map(rune => rune.id)).size, MAX_RUNES);
        return currentPlan().best;
      } finally {
        state = original;
        prepareEncounter = activeEncounter;
        planCache = null;
        searchCache = null;
      }
    }

    function pickReward(scenario) {
      const ranks = rewardOptions(scenario).map(choice => ({ choice, plan: considerReward(choice) }));
      ranks.sort((a, b) => b.plan.wins - a.plan.wins || b.plan.hp - a.plan.hp || b.plan.energy - a.plan.energy ||
        Number(Boolean(b.choice.camp.forged)) - Number(Boolean(a.choice.camp.forged)));
      return ranks[0].choice;
    }

    function play(seed, scenario) {
      reset(seed);
      state.draftChoices.slice(0, MAX_RUNES).forEach(item => actions['draft-pick'](item.id));
      startRun();
      const forged = new Set();
      const used = new Set();
      const enemiesSeen = new Set();
      const threats = [];
      const winRates = [];
      while (state.sector <= cap) {
        assert.equal(state.cleared, (state.sector - 1) * 3 + state.room);
        if (!state.room) {
          threats.push(state.threat);
          for (const enemy of state.enemies) enemiesSeen.add(enemy.name);
          assert.equal(new Set(state.enemies.map(enemy => enemy.name)).size, 3);
          if (adaptive) {
            const plan = currentPlan();
            assert.ok(passesBalance(plan, targetWinRate(state.sector)), 'The encounter must meet the opening diversity and win-rate targets');
            winRates.push(plan.winningRoutes / plan.totalRoutes);
          }
        }
        if (scenario.local) {
          const local = findLoadout(availableRunes(), hero(), currentEnemy(), state.energy).best;
          state.selected = new Set(local.runes.map(rune => rune.id));
        } else {
          actions['apply-plan']();
        }
        assert.ok(state.selected.size <= RUNE_SLOTS);
        for (const rune of selection()) {
          assert.ok(!state.spent.has(rune.id));
          assert.notEqual(rune.id, scenario.excluded);
          used.add(rune.id);
        }
        resolveFight();
        if (!state.last.won) break;
        advance();
        if (state.screen !== 'reward') continue;
        const choice = pickReward(scenario);
        if (choice.camp.forged) forged.add(choice.camp.forged);
        Object.assign(state, choice);
        nextSector();
      }
      const { cleared: wins, stats, sector, runes } = state;
      return { wins, sector, stats, threats, winRates, enemiesSeen: [...enemiesSeen], build: runes.map(rune => rune.name),
        forged: [...forged], used: [...used], capped: sector > cap };
    }

    scenarios.map(scenario => {
      const seeds = Array.from({ length: count }, (_, index) => Math.imul(index + 1, 0x9e3779b9) >>> 0);
      const runs = seeds.map(seed => play(seed, scenario));
      const sorted = [...runs].sort((a, b) => a.wins - b.wins);
      const median = (sorted[Math.floor((runs.length - 1) / 2)].wins + sorted[Math.ceil((runs.length - 1) / 2)].wins) / 2;
      const usage = Object.fromEntries(recipes.map(({ rune }) => [rune.name, runs.filter(run => run.used.includes(rune.id)).length]));
      const threats = runs.flatMap(run => run.threats);
      const meanWinRate = depth => {
        const rates = runs.map(run => run.winRates[depth - 1]).filter(rate => rate !== undefined);
        return rates.length ? Math.round(1000 * rates.reduce((sum, rate) => sum + rate, 0) / rates.length) / 10 : undefined;
      };
      return {
        name: scenario.name, min: sorted[0].wins, median, max: sorted.at(-1).wins,
        capped: runs.filter(run => run.capped).length, usage, record: sorted.at(-1),
        enemies: new Set(runs.flatMap(run => run.enemiesSeen)).size,
        meanThreat: Math.round(threats.reduce((sum, threat) => sum + threat, 0) / threats.length),
        minThreat: Math.min(...threats), checkedRoutes: threats.length, firstRate: meanWinRate(1), lateRate: meanWinRate(cap),
      };
    });
  `;
  return runGame(driver, { count, cap, adaptive, scenarios });
}
