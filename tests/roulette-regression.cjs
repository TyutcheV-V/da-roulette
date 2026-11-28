const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync('index.html', 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script);
function extract(name) {
  const start = script.indexOf('  function ' + name + '(');
  assert(start >= 0, name);
  const end = script.indexOf('\n  }', start) + 4;
  return script.slice(start, end);
}
let stored = {progress: 900, goal: 1000, carryOver: true, pendingSpinId: null, history: []};
const timers = [];
function page() {
  const context = vm.createContext({
    cfg: structuredClone(stored), savedConfig: structuredClone(stored),
    loadConfig: () => structuredClone(stored), STORE_KEY: 'cfg',
    localStorage: {setItem: (_, value) => {stored = JSON.parse(value);}},
    hasProgressUI: true, spinStartTimer: null, spinSafetyTimer: null,
    setTimeout: (fn) => {timers.push(fn); return timers.length;}, clearTimeout: () => {},
    updateProgressUI: () => {}, progressWrap: {classList: {add() {}, remove() {}}},
    SPIN_TRIGGER_KEY: 'trigger', writeKey: () => {},
  });
  vm.runInContext(['saveConfig', 'addDonation', 'scheduleSpin', 'triggerSpin', 'resumeAfterSpin'].map(extract).join('\n'), context);
  return context;
}
const owner = page();
const dock = page();
vm.runInContext('addDonation(200); addDonation(300);', owner);
assert.equal(stored.progress, 1400);
assert.equal(timers.length, 1, 'Only one queued spin');
timers.shift()();
vm.runInContext('addDonation(250); addDonation(50);', owner);
assert.equal(stored.progress, 1700, 'Donations during spin preserved');
vm.runInContext('cfg.history = [{text:"result"}]; saveConfig();', dock);
assert.equal(stored.progress, 1700, 'Stale settings/history page cannot erase progress');
vm.runInContext('resumeAfterSpin(cfg.pendingSpinId);', owner);
assert.equal(stored.progress, 700);
assert.equal(stored.history.length, 1, 'Owner cannot erase new history');
stored = {progress: 900, goal: 1000, carryOver: false, pendingSpinId: null, history: []};
timers.length = 0;
const noCarry = page();
vm.runInContext('addDonation(200);', noCarry);
timers.shift()();
vm.runInContext('addDonation(200); addDonation(300); resumeAfterSpin(cfg.pendingSpinId);', noCarry);
assert.equal(stored.progress, 500, 'No-carry mode still keeps new donations during spin');
stored = {progress: 0, goal: 1000, carryOver: true, pendingSpinId: null, history: []};
timers.length = 0;
const large = page();
vm.runInContext('addDonation(2500);', large);
timers.shift()();
vm.runInContext('resumeAfterSpin(cfg.pendingSpinId);', large);
assert.equal(stored.progress, 1500);
assert.equal(timers.length, 2, 'Next earned spin scheduled alongside old safety timer');
console.log('PASS: syntax, consecutive donations, active spin, stale dock, history preservation, no-carry mode, multiple goals');
