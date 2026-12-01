const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('../data.js');

test('migration keeps duplicate tasks, existing courses, completion status and theme', () => {
  const legacy = { theme: 'dark', tasks: [
    { name: 'Read', course: 'calculus', done: true },
    { name: 'Read', course: 'calculus', done: false },
    { name: 'Write', course: 'Literature', done: false },
  ] };
  const storage = new Map([['study-planner-v1', JSON.stringify(legacy)]]);
  const first = D.load({ getItem: key => storage.get(key) ?? null });
  assert.equal(first.migrated, true);
  assert.equal(first.state.theme, 'dark');
  assert.equal(first.state.courses.length, 2);
  assert.equal(first.state.courses[0].name, 'calculus');
  assert.equal(first.state.tasks[0].courseId, first.state.courses[0].id);
  assert.equal(first.state.tasks[1].courseId, first.state.courses[0].id);
  assert.notEqual(first.state.tasks[0].id, first.state.tasks[1].id);
  assert.deepEqual(first.state.tasks.map(task => task.done), [true, false, false]);
  for (const task of first.state.tasks) {
    assert.equal(task.deadline, '');
    assert.equal(task.priority, 'Medium');
    assert.equal(task.createdAt, null);
    assert.equal(task.completedAt, null);
  }
  storage.set(D.key, JSON.stringify(first.state));
  assert.equal(D.load({ getItem: key => storage.get(key) ?? null }).migrated, false);
  assert.deepEqual(JSON.parse(storage.get('study-planner-v1')), legacy);
});

test('weeks start Monday and dates cross month, year, leap day and DST boundaries', () => {
  assert.deepEqual(D.week('2026-01-01'), [
    '2025-12-29', '2025-12-30', '2025-12-31', '2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04',
  ]);
  assert.equal(D.shift('2024-02-28', 1), '2024-02-29');
  assert.equal(D.shift('2024-02-29', 1), '2024-03-01');
  assert.equal(D.shift('2026-03-07', 2), '2026-03-09');
  assert.equal(D.shift('2026-10-31', 2), '2026-11-02');
  assert.equal(D.overdue({ done: false, deadline: '2026-01-01' }, '2026-01-01'), false);
  assert.equal(D.overdue({ done: false, deadline: '2026-01-01' }, '2026-01-02'), true);
  assert.equal(D.overdue({ done: false, deadline: '' }, '2026-01-02'), false);
  assert.equal(D.overdue({ done: true, deadline: '2026-01-01' }, '2026-01-02'), false);
});

test('due-date reports and actual completion counts use different task sets', () => {
  const lateCompletion = { done: false, deadline: '2026-01-01' };
  const withoutDeadline = { done: false, deadline: '' };
  const legacy = { done: true, deadline: '2026-01-02', completedAt: null };
  const pending = { done: false, deadline: '2026-01-03' };
  D.setDone(lateCompletion, true, new Date(2026, 0, 6, 23, 59));
  D.setDone(withoutDeadline, true, new Date(2026, 0, 3, 0, 1));
  const tasks = [lateCompletion, withoutDeadline, legacy, pending];
  assert.deepEqual(D.report(tasks, '2026-01-01', '2026-01-04', '2026-01-06'), {
    due: [lateCompletion, legacy, pending], completed: 2, pending: 1, overdue: 1, rate: 67,
  });
  assert.deepEqual(D.completionCounts(tasks, ['2026-01-03', '2026-01-06']), [1, 1]);
  D.setDone(lateCompletion, false);
  assert.equal(lateCompletion.completedAt, null);
  D.setDone(lateCompletion, true, new Date(2026, 0, 7, 0, 1));
  assert.deepEqual(D.completionCounts(tasks, ['2026-01-06', '2026-01-07']), [0, 1]);
  assert.equal(D.report([], '2026-01-01', '2026-01-04', '2026-01-06').rate, null);
});

test('fresh planners start with no courses', () => {
  assert.deepEqual(D.load({ getItem: () => null }).state.courses, []);
});

test('upgrade removes unused presets once and preserves user courses and tasks', () => {
  const saved = { theme: 'system', themeColor: 'ocean-blue', tasks: [{ courseId: 'csw' }], courses: [
    { id: 'calculus', name: 'Calculus', color: '#8B7BD6' },
    { id: 'csw', name: 'CSW', color: '#508FC5' },
    { id: 'toefl', name: 'English', color: '#6DA88D' },
    { id: 'my-course', name: 'Calculus', color: '#8B7BD6' },
  ] };
  const load = value => D.load({ getItem: () => JSON.stringify(value) });
  const upgrade = load(saved);
  assert.equal(upgrade.migrated, true);
  assert.deepEqual(upgrade.state.courses, saved.courses.slice(1));
  assert.deepEqual(upgrade.state.tasks, saved.tasks);
  assert.equal(upgrade.state.themeColor, saved.themeColor);
  upgrade.state.tasks = [];
  assert.deepEqual(load(upgrade.state), { state: upgrade.state, migrated: false });
});
