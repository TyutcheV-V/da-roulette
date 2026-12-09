const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const script = fs.readFileSync('index.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script);
function extract(name) {
  const start = script.indexOf('  function ' + name + '(');
  assert(start >= 0, name);
  return script.slice(start, script.indexOf('\n  }', start) + 4);
}
const math = Object.create(Math);
const ctx = vm.createContext({Math: math, cfg: {
  categories: [
    {name: 'A', rarity: 'common', enabled: true, tasksText: 'Salt, Squats'},
    {name: 'B', rarity: 'rare', enabled: true, tasksText: 'SALT, Song'},
    {name: 'Disabled', rarity: 'common', enabled: false, tasksText: 'Hidden'},
  ], rarityWeights: {common: 50, rare: 12}
}, RARITY_BY_KEY: {common: {color:'#fff'}, rare: {color:'#00f'}}, RARITY_LEVELS: []});
vm.runInContext(['parseTasks', 'categoryWeightPool', 'pickWeightedCategory', 'pickOutcome'].map(extract).join('\n'), ctx);
// Exhaust the weighted intervals deterministically, avoiding flaky statistical tests.
let squats = 0;
for(let i = 0; i < 310; i++) {
  math.random = () => (i + 0.5) / 310;
  const result = ctx.pickOutcome(' salt ');
  assert.notEqual(result.text.toLowerCase(), 'salt');
  assert.notEqual(result.text, 'Hidden');
  if(result.text === 'Squats') squats++;
}
assert.equal(squats, 250, 'Remaining task odds retain 25:6 ratio');
math.random = () => 0;
assert.equal(ctx.pickOutcome('Song').text, 'Salt', 'Previous result becomes eligible after another result');
assert.equal(ctx.pickOutcome().text, 'Salt', 'Decorative reel still samples the full pool');
ctx.cfg.categories = [{name:'Only',rarity:'common',enabled:true,tasksText:'Salt, SALT'}];
assert.equal(ctx.pickOutcome('Salt').text, 'Salt', 'Single distinct option stays usable');
ctx.cfg.categories = [];
assert.equal(ctx.pickOutcome('Salt'), null);
assert.match(extract('runSpin'), /pickOutcome\(previous\)/);
assert.match(extract('runSpin'), /latest\.history/);
assert.match(extract('logHistoryEntry'), /cfg\.lastOutcomeText = winner\.text/);
console.log('PASS: no immediate repeats, duplicates across categories, preserved weights, re-eligibility, single option, empty pool, persisted outcome wiring');
