// Bug hunting 18/12/2026: the Profile's «mesiversario tra N giorni» was one day
// late every day (on the day itself it said «domani», never «oggi»), and a start
// on the 29th–31st pointed to the 1st of the next month in shorter months while
// the server (_shared/relationship-milestones.mjs) celebrates their last day.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../settings.js'), 'utf8');
const start = source.indexOf('function nextRelationshipLabel(');
const end = source.indexOf('\nfunction formatDate(', start);
const context = vm.createContext({});
vm.runInContext(source.slice(start, end), context);
const label = (startedOn, day) => context.nextRelationshipLabel(startedOn, new Date(`${day}T10:00:00`));

test('the monthiversary: today, tomorrow, in N days, counted on calendar days', () => {
  assert.equal(label('2024-03-18', '2026-12-18'), 'mesiversario oggi');
  assert.equal(label('2024-03-18', '2026-12-17'), 'mesiversario domani');
  assert.equal(label('2024-03-18', '2026-12-16'), 'mesiversario tra 2 giorni');
  assert.equal(label('2024-03-18', '2026-12-19'), 'mesiversario tra 30 giorni');
});

test('a start on the 29th–31st counts on the last day of shorter months, like the server', () => {
  assert.equal(label('2025-01-31', '2026-11-30'), 'mesiversario oggi');
  assert.equal(label('2025-01-31', '2026-11-29'), 'mesiversario domani');
  assert.equal(label('2025-01-31', '2026-12-01'), 'mesiversario tra 30 giorni');
  assert.equal(label('2024-01-30', '2027-02-28'), 'mesiversario oggi');
  assert.equal(label('2024-01-29', '2028-02-29'), 'mesiversario oggi', 'a leap February has its 29th');
});
