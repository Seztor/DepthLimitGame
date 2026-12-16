import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as reporting from '../src/lesson-report.mjs';
import * as optimization from '../src/optimization.mjs';
import practiceScenarioData from '../data/practice-scenario.json' with { type: 'json' };

// Run the same battle, reward and forging transitions as the browser.
const gameSource = readFileSync(new URL('../src/game.mjs', import.meta.url), 'utf8').replace(/^import[^\n]*\n/gm, '');

const element = {
  innerHTML: '',
  addEventListener() {},
  setAttribute() {},
  querySelector() { return null; },
  querySelectorAll() { return []; },
};

const controls = `
function selectPlannedRunes() {
  for (const rune of currentPlan().best.runes) actions.rune(rune.id);
}
`;

function runGame(driver, bindings = {}) {
  return runInNewContext(gameSource + '\n' + controls + '\n' + driver, {
    ...optimization, ...reporting, practiceScenarioData, initAudio() {}, setBattleMix() {}, playBattleSound() {}, assert, crypto,
    document: { ...element, body: { classList: { toggle() {} } }, querySelector() { return element; } },
    window: { addEventListener() {} }, ...bindings,
  });
}

export function verifyEncounterGeneration() {
  return runGame(String.raw`
    assert.equal(targetWinRate(1), 0.10);
    assert.ok(Math.abs(targetWinRate(14) - 0.022) < 1e-9);
    assert.equal(targetWinRate(15), 0.02);
    assert.equal(targetWinRate(200), 0.02);
    const builds = [
      { stats: { physical: 8, magic: 4, guard: 5 }, runes: [initialRunes[2], initialRunes[4], ...rewards.slice(-3), recipes[0].rune] },
      { stats: { physical: 28, magic: 4, pierce: 24 }, runes: initialRunes.filter(rune => rune.type !== 'magic').concat(rewards.slice(0, 2)) },
      { stats: { physical: 8, magic: 26, magicPierce: 18 }, runes: initialRunes.filter(rune => rune.type !== 'physical').concat(recipes.at(-1).rune, rewards[1]) },
    ];
    let checked = 0;
    const rosters = new Set();
    const seen = new Set();
    for (const seed of [0, 1, 2, 0x9e3779b9, 0xffffffff]) {
      for (const sector of [1, 3, 5, 6, 9, 12, 15, 50, 200]) {
        const raw = sectorEnemies(sector, seed);
        assert.deepEqual(raw, sectorEnemies(sector, seed));
        const expectedCount = Math.min(3 + Math.floor((sector - 1) / 3), 5);
        const unlockedCreatures = sector < 4 ? 6 : sector < 7 ? 9 : 12;
        assert.equal(raw.length, expectedCount);
        assert.equal(new Set(raw.map(enemy => enemy.name)).size, expectedCount);
        const boss = creatures.find(enemy => enemy.boss && enemy.unlockSector === sector);
        assert.equal(raw.some(enemy => enemy.boss), Boolean(boss));
        if (boss) assert.equal(raw.at(-1).name, boss.name);
        assert.ok(raw.filter(enemy => !enemy.boss).every(enemy => creatures.filter(entry => !entry.boss).slice(0, unlockedCreatures).some(open => open.name === enemy.name)));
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
    assert.deepEqual([1, 3, 4, 6, 7, 100].map(sector => sectorEnemies(sector, 0).length), [3, 3, 4, 4, 5, 5]);
    checked;
  `);
}

export function verifyItemBalance() {
  return runGame(String.raw`
    reset(0);
    const needle = rewards.find(item => item.id === 'needle');
    const rift = rewards.find(item => item.id === 'rift');
    const sabre = rewards.find(item => item.id === 'sabre');
    const mail = rewards.find(item => item.id === 'mail');
    const stormglass = rewards.find(item => item.id === 'stormglass');
    const heavy = initialRunes.find(item => item.id === 'heavy');
    const golem = creatures.find(enemy => enemy.name === 'Каменный голем');
    const stats = hero();
    assert.ok(previewFight(stats, golem, [needle]).firstDamage <= previewFight(stats, golem, [heavy]).firstDamage);
    assert.ok(previewFight(stats, golem, [needle, rift]).firstDamage < golem.hp);
    assert.ok(Math.abs(runeDamage(rift, golem) - runeDamage(sabre, golem)) < 100);
    assert.equal(mail.power, 5);
    assert.equal(stormglass.power, 26);
    assert.equal(stormglass.shield, 6);
    true;
  `);
}

export function verifyBossProgression() {
  return runGame(String.raw`
    const milestoneSectors = [3, 6, 9, 12];
    const bosses = creatures.filter(enemy => enemy.boss);
    assert.equal(bosses.length, milestoneSectors.length);
    assert.deepEqual(bosses.map(enemy => enemy.unlockSector), milestoneSectors);
    assert.ok(bosses.every(enemy => enemy.armor <= 35 || enemy.ward <= 35));
    for (let sector = 1; sector <= 12; sector++) {
      const roster = sectorEnemies(sector, 0x7f4a7c15);
      const expectedBoss = bosses.find(enemy => enemy.unlockSector === sector);
      assert.equal(roster.some(enemy => enemy.boss), Boolean(expectedBoss));
      if (expectedBoss) assert.equal(roster.at(-1).name, expectedBoss.name);
    }
    for (const boss of bosses) {
      const plain = { ...boss };
      delete plain.boss;
      delete plain.unlockSector;
      const rules = enemyAbilities(plain);
      assert.ok(rules.length > 0);
      assert.ok(enemyPanel(boss).includes('Босс'));
      assert.ok(previewFight(hero(), boss, [initialRunes[0]]).damage >= 0);
    }
    true;
  `);
}

export function auditItemMatchups() {
  return runGame(String.raw`
    reset(0);
    const catalog = [...initialRunes, ...rewards, ...recipes.map(recipe => recipe.rune)];
    const profiles = [
      { name: 'Старт', hero: hero() },
      { name: 'Сила', hero: hero({ strength: 8, agility: 1, intellect: 1 }) },
      { name: 'Ловкость', hero: hero({ strength: 1, agility: 8, intellect: 1 }) },
      { name: 'Интеллект', hero: hero({ strength: 1, agility: 1, intellect: 8 }) },
    ];
    const itemUse = Object.fromEntries(catalog.map(rune => [rune.id, 0]));
    const singleUse = Object.fromEntries(catalog.map(rune => [rune.id, 0]));
    const singleImprovement = Object.fromEntries(catalog.map(rune => [rune.id, 0]));
    const matchups = [];
    for (const profile of profiles) {
      for (const enemy of creatures) {
        const baseline = previewFight(profile.hero, enemy, []);
        let bestSingle = { ...baseline, runes: [] };
        for (const rune of catalog) {
          const result = previewFight(profile.hero, enemy, [rune]);
          const comparison = result.loss - baseline.loss || result.rounds - baseline.rounds || result.cost - baseline.cost || baseline.damage - result.damage;
          if (comparison < 0) singleImprovement[rune.id]++;
          const bestComparison = result.loss - bestSingle.loss || result.rounds - bestSingle.rounds || result.cost - bestSingle.cost || bestSingle.damage - result.damage;
          if (bestComparison < 0) bestSingle = { ...result, runes: [rune] };
        }
        for (const rune of bestSingle.runes) singleUse[rune.id]++;
        const best = findLoadout(catalog, profile.hero, enemy, 12).best;
        assert.ok(best);
        assert.ok(loadoutSlots(best.runes) <= RUNE_SLOTS);
        assert.ok(best.cost <= 12);
        for (const rune of best.runes) itemUse[rune.id]++;
        matchups.push({
          profile: profile.name, enemy: enemy.name, rounds: best.rounds, damage: best.damage, firstDamage: best.firstDamage, loss: best.loss,
          runes: best.runes.map(rune => rune.id), cost: best.cost,
        });
      }
    }
    ({ items: catalog.length, enemies: creatures.length, profiles: profiles.length, itemUse, singleUse, singleImprovement, matchups });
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
    const noSpare = { ...gear, runes: [spare, ...state.runes.slice(0, 5)], backpack: [] };
    assert.ok(recipeAvailable(crusher, noSpare.runes, 4));
    assert.equal(forgeInCamp(noSpare, crusher), noSpare);
    state.sector = 3;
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

    state.sector = 1;
    for (let fight = 0; fight < 3; fight++) {
      selectPlannedRunes();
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
      selectPlannedRunes();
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

export function verifyProgressiveSlots() {
  return runGame(String.raw`
    assert.deepEqual([1, 3, 4, 6, 7, 100].map(slotCapacity), [6, 6, 7, 7, 8, 8]);
    reset(25);
    state.draftChoices.slice(0, MAX_RUNES).forEach(item => actions['draft-pick'](item.id));
    startRun();
    for (let section = 1; section <= 3; section++) {
      while (state.screen === 'prepare') {
        selectPlannedRunes();
        resolveFight();
        assert.ok(state.last.won);
        advance();
      }
      actions['stat-pick']('strength');
      const reward = state.offers[0];
      actions['reward-pick'](reward.id);
      const empty = state.camp.runes.indexOf(null);
      if (empty >= 0 && section < 3) {
        actions['camp-select'](reward.id);
        actions['camp-slot'](String(empty));
      }
      if (section < 3) nextSector();
    }
    assert.equal(state.camp.runes.length, 7);
    assert.equal(equippedCount(state.camp), 6);
    const index = state.camp.runes.length - 1;
    actions['camp-select'](state.runePick);
    actions['camp-slot'](String(index));
    assert.equal(equippedCount(state.camp), 7);
    actions['next-sector']();
    assert.equal(state.sector, 4);
    assert.equal(state.runes.length, 7);
    assert.equal(state.enemies.length, 4);
    true;
  `);
}

export function verifyBastionProgression() {
  return runGame(String.raw`
    const bastion = recipes.find(recipe => recipe.rune.id === 'bastion');
    const crusher = recipes.find(recipe => recipe.rune.id === 'crusher');
    assert.equal(itemTier(rewards.find(item => item.id === 'nova')).id, 'mid');
    assert.equal(itemTier(bastion.rune).id, 'late');
    assert.ok(!recipeAvailable(crusher, [...initialRunes, rewards.find(item => item.id === 'rift')], 3));
    assert.ok(recipeAvailable(crusher, [...initialRunes, rewards.find(item => item.id === 'rift')], 4));
    const components = bastion.parts.map(id => runePool.find(item => item.id === id));
    const active = initialRunes.slice(0, MAX_RUNES);
    const owned = [...active, ...components];
    assert.equal(components.length, 2);
    assert.ok(!recipeAvailable(bastion, [...active, components[0]], 6));
    assert.ok(!recipeAvailable(bastion, owned, 6));
    assert.ok(recipeAvailable(bastion, owned, 7));
    reset(88);
    state.sector = 5;
    let gear = { runes: [...active], backpack: components, forged: '' };
    assert.equal(forgeInCamp(gear, bastion), gear);
    state.sector = 6;
    gear = forgeInCamp(gear, bastion);
    assert.equal(gear.forged, 'bastion');
    assert.deepEqual(gear.backpack.map(rune => rune.id), ['bastion']);
    assert.equal(equippedCount(gear), MAX_RUNES);
    88;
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
    for (let sector = 1; sector <= 18; sector++) {
      for (let room = 0; room < state.enemies.length; room++) {
        selectPlannedRunes();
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
      const empty = state.camp.runes.indexOf(null);
      if (empty >= 0) {
        actions['camp-select'](state.offers[0].id);
        actions['camp-slot'](String(empty));
      }
      nextSector();
    }
    assert.equal(seen.size, runePool.length - MAX_RUNES);
    assert.equal(state.offers.length, 0);
    assert.equal(state.sector, 19);
    seen.size;
  `);
}

export function verifyStarterItemsNeverDropAgain() {
  return runGame(String.raw`
    reset(12345);
    state.draftChoices = initialRunes;
    initialRunes.slice(0, MAX_RUNES).forEach(item => actions['draft-pick'](item.id));
    startRun();
    assert.ok(state.seenDrops.has('heavy'));

    for (const item of runePool) if (item.id !== 'heavy') state.seenDrops.add(item.id);
    const rift = rewards.find(item => item.id === 'rift');
    const crusher = recipes.find(recipe => recipe.rune.id === 'crusher');
    state.sector = 3;
    const gear = forgeInCamp({ runes: [...state.runes], backpack: [rift], forged: '' }, crusher);
    assert.ok(!allOwnedRunes(gear).some(item => item.id === 'heavy'));
    state.runes = gear.runes.filter(Boolean);
    state.backpack = gear.backpack;
    state.enemies = [creatures[0]];
    state.room = 0;
    state.screen = 'result';
    state.last = { won: true };
    advance();
    assert.ok(!state.offers.some(item => item.id === 'heavy'));
    assert.equal(state.offers.length, 0);
    true;
  `);
}

export function verifyHintsOnlyDuringTutorial() {
  return runGame(String.raw`
    reset(12345);
    frontScreen = null;
    const needle = rewards.find(rune => rune.id === 'needle');
    state.draftChoices = [needle, ...initialRunes.slice(0, 5)];
    state.draftChoices.forEach(rune => actions['draft-pick'](rune.id));
    startRun();
    actions.rune(needle.id);
    render();
    assert.match(app.innerHTML, /data-action="fight"/);
    assert.ok(app.innerHTML.includes(runePrimary(needle)));
    assert.doesNotMatch(app.innerHTML, /Прогноз|План Беллмана|победных раскладок|Угроза|resistance-effects/);
    actions['apply-plan']();
    actions['apply-local']();
    assert.equal(selection().map(rune => rune.id).join(), needle.id);
    actions.fight();
    render();
    assert.match(app.innerHTML, /Ход боя/);
    assert.match(app.innerHTML, /Повтор боя/);
    assert.doesNotMatch(app.innerHTML, /Разбор решений|Мин\. потери|План Беллмана/);

    startTutorial();
    setTutorialStep('forecast');
    actions.rune(needle.id);
    render();
    assert.match(app.innerHTML, /Урон за удар/);
    assert.match(app.innerHTML, /resistance-effects/);
    setTutorialStep('search');
    render();
    assert.match(app.innerHTML, /Ветви и границы/);
    assert.match(app.innerHTML, /План Беллмана/);
    actions['apply-local']();
    assert.equal(selection().map(rune => rune.id).join(), currentSearch().best.runes.map(rune => rune.id).join());
    actions['apply-plan']();
    assert.equal(selection().map(rune => rune.id).join(), currentPlan().best.runes.map(rune => rune.id).join());
    leaveTutorial();
    render();
    assert.match(app.innerHTML, /Ход боя/);
    assert.doesNotMatch(app.innerHTML, /План Беллмана|Прогноз/);
    true;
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
    const iconIds = [...itemIds, ...spriteSheets.stats, ...spriteSheets.statuses, ...spriteSheets.initiative, 'plating', 'renewal', 'stun', 'rage', 'strike'];
    assert.equal(new Set(iconIds.map(id => sprite(id))).size, iconIds.length);
    assert.notEqual(sprite('initiative'), sprite('agility'));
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
    assert.ok(armor.includes('Вместе пробивают 54,5%'));
    assert.ok(armor.includes('35% → −19,5%'));
    const ward = resistanceStat(
      { ward: 10 },
      'magic',
      [rewards.find(item => item.id === 'prism'), rewards.find(item => item.id === 'ash')],
      { magicPierce: 20 },
    );
    assert.ok(ward.includes('Вместе пробивают 68,8%'));
    assert.ok(ward.includes('10% → −58,8%'));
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
    assert.deepEqual(glossaryEntries('items', 'кольчуга').map(item => item.id), ['mail', 'iron-guard']);
    assert.deepEqual(glossaryEntries('monsters', 'БАРЬЕР').map(enemy => enemy.art), ['crypt-mage', 'pale-archivist']);
    assert.equal(glossaryEntries('monsters', 'неизвестное имя').length, 0);
    const bastion = items.find(item => item.id === 'bastion');
    assert.ok(glossaryItem(bastion).includes('Эгида'));
    assert.ok(glossaryItem(bastion).includes('Древесный щит'));
    assert.ok(glossaryItem(items.find(item => item.id === 'forge')).includes('Занимает 2 боевых места'));
    assert.ok(glossaryMonster(monsters.find(enemy => enemy.art === 'basilisk')).includes('−10%'));
    assert.ok(glossaryMonster(monsters.find(enemy => enemy.art === 'hound')).includes('Инициатива врага 1'));
    true;
  `);
}

export function simulateCampaigns(count = 24, cap = 18, adaptive = true, selectedScenarios = null) {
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
    { name: 'Без Панциререза', excluded: 'shellbreaker' },
    { name: 'Без Бронебойной иглы', excluded: 'needle' },
    { name: 'Без Разреза', excluded: 'rift' },
    { name: 'Без кузницы', noForge: true },
    { name: 'Только текущий бой', local: true },
  ];
  const activeScenarios = selectedScenarios ? scenarios.filter(scenario => selectedScenarios.includes(scenario.name)) : scenarios;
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
          const camp = prepareCamp(state, offered, slotCapacity(state.sector + 1));
          const choice = { statPick: stat.id, runePick: offered?.id ?? '' };
          if (equippedCount(camp) === camp.runes.length) options.push({ ...choice, camp });
          for (const rune of camp.backpack.slice(-3)) {
            for (let index = 0; index < camp.runes.length; index++) {
              const equipped = equipFromBackpack(camp, rune.id, index);
              if (equippedCount(equipped) === equipped.runes.length) options.push({ ...choice, camp: equipped });
            }
          }
          if (scenario.noForge) continue;
          for (const recipe of recipes) {
            if (recipe.rune.id === scenario.excluded) continue;
            const forged = forgeInCamp(camp, recipe);
            if (forged === camp) continue;
            if (equippedCount(forged) === forged.runes.length) {
              options.push({ ...choice, camp: forged });
            } else {
              for (const stored of forged.backpack.slice(-3)) {
                const equipped = equipFromBackpack(forged, stored.id, forged.runes.indexOf(null));
                if (equippedCount(equipped) === equipped.runes.length) options.push({ ...choice, camp: equipped });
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
        assert.equal(state.sector, original.sector + 1, 'Reward transition blocked at sector ' + original.sector + ': screen=' + state.screen + ', stat=' + state.statPick + ', camp=' + (state.camp ? equippedCount(state.camp) + '/' + state.camp.runes.length : 'none'));
        assert.equal(state.room, 0);
        assert.equal(state.runes.length, slotCapacity(state.sector));
        assert.equal(new Set(state.runes.map(rune => rune.id)).size, state.runes.length);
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
      state.draftChoices.filter(item => item.id !== scenario.excluded).slice(0, MAX_RUNES).forEach(item => actions['draft-pick'](item.id));
      startRun();
      if (scenario.excluded) state.seenDrops.add(scenario.excluded);
      const acquired = new Set(state.runes.map(item => item.id));
      const offered = new Set();
      const forged = new Set();
      const used = new Set();
      const enemiesSeen = new Set();
      const threats = [];
      const winRates = [];
      while (state.sector <= cap) {
        const previousFights = Array.from({ length: state.sector - 1 }, (_, index) => Math.min(3 + Math.floor(index / 3), 5))
          .reduce((sum, fights) => sum + fights, 0);
        assert.equal(state.cleared, previousFights + state.room);
        if (!state.room) {
          threats.push(state.threat);
          for (const enemy of state.enemies) enemiesSeen.add(enemy.name);
          assert.equal(new Set(state.enemies.map(enemy => enemy.name)).size, state.enemies.length);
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
          selectPlannedRunes();
        }
        assert.ok(loadoutSlots(selection()) <= RUNE_SLOTS);
        for (const rune of selection()) {
          assert.ok(!state.spent.has(rune.id));
          assert.notEqual(rune.id, scenario.excluded);
          used.add(rune.id);
        }
        resolveFight();
        if (!state.last.won) break;
        advance();
        if (state.screen !== 'reward') continue;
        for (const item of state.offers) offered.add(item.id);
        const choice = pickReward(scenario);
        if (choice.runePick) acquired.add(choice.runePick);
        if (choice.camp.forged) forged.add(choice.camp.forged);
        if (choice.camp.forged) acquired.add(choice.camp.forged);
        Object.assign(state, choice);
        nextSector();
      }
      const { cleared: wins, stats, sector, runes } = state;
      return { wins, sector, stats, threats, winRates, enemiesSeen: [...enemiesSeen], build: runes.map(rune => rune.name),
        acquired: [...acquired], offered: [...offered],
        forged: [...forged], used: [...used], capped: sector > cap };
    }

    scenarios.map(scenario => {
      const seeds = Array.from({ length: count }, (_, index) => Math.imul(index + 1, 0x9e3779b9) >>> 0);
      const runs = seeds.map(seed => play(seed, scenario));
      const sorted = [...runs].sort((a, b) => a.wins - b.wins);
      const median = (sorted[Math.floor((runs.length - 1) / 2)].wins + sorted[Math.ceil((runs.length - 1) / 2)].wins) / 2;
      const usage = Object.fromEntries(recipes.map(({ rune }) => [rune.name, runs.filter(run => run.used.includes(rune.id)).length]));
      const itemBalance = Object.fromEntries([...runePool, ...recipes.map(({ rune }) => rune)].map(item => [item.id, {
        offered: runs.filter(run => run.offered.includes(item.id)).length,
        acquired: runs.filter(run => run.acquired.includes(item.id)).length,
        used: runs.filter(run => run.used.includes(item.id)).length,
      }]));
      const threats = runs.flatMap(run => run.threats);
      const meanWinRate = depth => {
        const rates = runs.map(run => run.winRates[depth - 1]).filter(rate => rate !== undefined);
        return rates.length ? Math.round(1000 * rates.reduce((sum, rate) => sum + rate, 0) / rates.length) / 10 : undefined;
      };
      return {
        name: scenario.name, min: sorted[0].wins, median, max: sorted.at(-1).wins, itemBalance,
        capped: runs.filter(run => run.capped).length, usage, record: sorted.at(-1),
        enemies: new Set(runs.flatMap(run => run.enemiesSeen)).size,
        meanThreat: Math.round(threats.reduce((sum, threat) => sum + threat, 0) / threats.length),
        minThreat: Math.min(...threats), checkedRoutes: threats.length, firstRate: meanWinRate(1), lateRate: meanWinRate(cap),
      };
    });
  `;
  return runGame(driver, { count, cap, adaptive, scenarios: activeScenarios });
}

// Compare strategies on identical drafts. Keep all rewards in the backpack
// so future enemy rosters and the reward policy do not favour a strategy.
export function compareDecisions(count, cap, firstSeed = 0) {
  return runGame(String.raw`
    function pickRandomPair(seed, fight) {
      const items = availableRunes();
      const options = [[]];
      for (const [index, item] of items.entries()) {
        if (item.cost <= state.energy) options.push([item]);
        for (const other of items.slice(index + 1)) {
          if (item.cost + other.cost <= state.energy && loadoutSlots([item, other]) <= RUNE_SLOTS) options.push([item, other]);
        }
      }
      return shuffled(options, seed ^ Math.imul(fight + 1, 0x55eba3c1)).sort((a, b) => b.length - a.length)[0];
    }
    const strategies = {
      'Случайная пара': pickRandomPair,
      'Лучший бой': () => findLoadout(availableRunes(), hero(), currentEnemy(), state.energy).best.runes,
      'План секции': () => currentPlan().best.runes,
    };
    const passed = Array.from({ length: cap }, (_, i) => ({ 'Секция': i + 1 }));
    for (const [name, pick] of Object.entries(strategies)) {
      for (const row of passed) row[name] = 0;
      for (let seed = firstSeed; seed < firstSeed + count; seed++) {
        reset(seed);
        for (const rune of state.draftChoices.slice(0, MAX_RUNES)) actions['draft-pick'](rune.id);
        startRun();
        for (let fight = 0; fight < cap * 5; fight++) {
          for (const rune of pick(seed, fight)) actions.rune(rune.id);
          resolveFight();
          if (!state.last.won) break;
          advance();
          if (state.screen !== 'reward') continue;
          passed[state.sector - 1][name]++;
          if (state.sector === cap) break;
          actions['stat-pick']('strength');
          if (state.offers.length) actions['reward-pick'](state.offers[0].id);
          while (equippedCount(state.camp) < state.camp.runes.length) {
            const spare = state.camp.backpack[0];
            if (!spare) break;
            actions['camp-select'](spare.id);
            actions['camp-slot'](String(state.camp.runes.indexOf(null)));
          }
          nextSector();
        }
      }
    }
    passed;
  `, { count, cap, firstSeed });
}

export function verifyTrainingScenarios() {
  return runGame(String.raw`
    reset(12);
    frontScreen = null;
    state.draftChoices.slice(0, MAX_RUNES).forEach(rune => actions['draft-pick'](rune.id));
    startRun();
    actions.rune(state.runes[0].id);
    const before = state;
    const snapshot = () => JSON.stringify(state, (_, value) => value instanceof Set ? [...value] : value);
    const saved = snapshot();
    actions.lesson('practice');
    assert.equal(state.lesson, undefined);

    startTutorial();
    setTutorialStep('forecast');
    const forecast = forecastPanel(previewFight(hero(), currentEnemy(), []));
    assert.match(forecast, /Ударов до поражения<\/dt><dd>4/);
    assert.match(forecast, /Потери здоровья<\/dt><dd>28 HP/);
    assert.ok(currentSearch().trace.some(step => step.cost > state.limit && !step.bound));
    assert.ok(currentSearch().trace.some(step => step.bound && step.note.includes('отсечена')));
    actions.rune('needle');
    actions.lesson('example');
    const demo = state.lesson;
    const plan = planRoute({ ...demo, countRoutes: true });
    const local = findLoadout(demo.runes, demo.hero, demo.enemies[0], demo.energy).best;
    const option = openingFor(plan, local.runes);
    assert.equal(itemList(local.runes), 'Выпад + Зубчатый клинок');
    assert.equal(itemList(plan.best.runes), 'Тлеющий уголь + Выпад');
    assert.deepEqual([option.loss, option.hp, option.completions, option.totalContinuations], [0, 17, 27, 63]);
    assert.deepEqual([plan.best.loss, plan.best.hp, plan.best.completions, plan.best.totalContinuations], [7, 18, 30, 63]);
    assert.equal(plan.best.steps[1].rounds, 1);
    actions['example-pick']('local');
    render();
    assert.match(app.innerHTML, /18 HP вместо 17/);

    actions.lesson('practice');
    const lesson = state.lesson;
    const pick = actions['practice-item'];
    const room = actions['practice-room'];
    pick('spark');
    room(1);
    pick('spark');
    assert.equal(lesson.assignments[1].length, 0);
    pick('arc');
    pick('seal');
    pick('mail');
    assert.equal(lesson.assignments[1].length, RUNE_SLOTS);
    room(2);
    pick('heavy');
    pick('rift');
    assert.equal(lesson.assignments[2].length, 1);
    room(1);
    pick('seal');
    room(2);
    pick('heavy');
    pick('rift');
    pick('heavy');
    assert.equal(loadoutCost(lesson.assignments.flat()), lesson.energy);
    actions.lesson('trial');
    assert.deepEqual([...state.selected], ['needle']);
    actions.lesson('practice');
    assert.equal(state.lesson, lesson);
    const fixed = JSON.stringify(lesson.assignments);
    for (let index = 0; index < 3; index++) {
      render();
      assert.doesNotMatch(app.innerHTML, /План Беллмана|продолжений|Прогноз|apply-plan/);
      actions['practice-play']();
      room(0);
      pick('heavy');
      assert.equal(JSON.stringify(lesson.assignments), fixed);
    }
    actions['practice-play']();
    assert.equal(lesson.steps.length, 3);
    assert.equal(lesson.result.hp, 7);
    assert.equal(lesson.result.energy, 0);
    render();
    assert.match(app.innerHTML, /Начало позволяло сохранить столько же здоровья/);
    assert.match(app.innerHTML, /17 из 105/);
    actions['practice-retry']();
    actions['practice-play']();
    assert.equal(state.lesson.result.hp, 0);
    assert.equal(state.lesson.steps.length, 1);
    assert.equal(state.lesson.result.opening.completions, 0);
    render();
    assert.match(app.innerHTML, /Поражение/);
    assert.match(app.innerHTML, /План Беллмана/);
    leaveTutorial();
    assert.equal(before, state);
    assert.equal(snapshot(), saved);
    render();
    assert.doesNotMatch(app.innerHTML, /практика|Беллмана|продолжений|Прогноз|apply-plan/i);
    true;
  `);
}

export function verifyDefeatReview() {
  return runGame(String.raw`
    frontScreen = null;
    reset(12);
    state.draftChoices.slice(0, MAX_RUNES).forEach(item => actions['draft-pick'](item.id));
    startRun();
    state.health = 1;
    state.sectorLog.health = 1;
    state.enemies[0] = { ...state.enemies[0], hp: 100, attack: 20 };
    state.sectorLog.enemies[0] = state.enemies[0];
    resolveFight();
    render(null, true);
    actions.review();
    assert.equal(state.screen, 'result');
    render();
    actions.review();
    render();
    assert.match(app.innerHTML, /План Беллмана/);
    assert.ok(state.review);
    assert.equal(state.review.index, 0);
    actions['close-review']();
    assert.equal(state.screen, 'result');
    assert.equal(state.health, 0);
    actions.retry();
    assert.equal(state.seed, 12);
    assert.equal(state.review, undefined);
    assert.equal(state.sectorLog, undefined);
    true;
  `);
}

export function lessonFixture(mode = 'example', settings = {}) {
  return JSON.parse(runGame(`
    startTutorial();
    JSON.stringify(createLesson(mode, settings));
  `, { mode, settings }));
}
