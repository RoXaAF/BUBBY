import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// The studio serves browser ES modules from a CommonJS package.
const source = await readFile(new URL('../public/kids-achievements.js', import.meta.url), 'utf8');
const {summarizeLearning} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));

test('learning wall groups real aliases and separates correct, assisted, and retried work', () => {
  const {skills, badges} = summarizeLearning([
    {topic: 'add', outcome: 'correct', count: 2},
    {topic: 'addition', outcome: 'assisted', count: 1},
    {topic: 'addition', outcome: 'completed', count: 1},
    {topic: 'addition', outcome: 'practiced', count: 1},
    {topic: 'addition', outcome: 'retry', count: 1},
    {topic: 'addition', outcome: 'incorrect', count: 1},
    {topic: 'remove', outcome: 'practiced', count: 1},
    {topic: 'count', outcome: 'completed', count: 1},
  ]);
  assert.equal(skills.length, 3);
  const {correct, completed, assisted, practiced, tried} = skills.find(row => row.topic === 'addition');
  assert.deepEqual({correct, completed, assisted, practiced, tried}, {correct: 2, completed: 1, assisted: 1, practiced: 1, tried: 2});
  assert.deepEqual(badges.map(badge => badge.earned), [true, true, true]);
});

test('retry and incorrect outcomes do not unlock any milestone', () => {
  const {skills, badges} = summarizeLearning([
    {topic: 'subtraction', outcome: 'incorrect', count: 3},
    {topic: 'counting', outcome: 'retry', count: 8},
    {topic: 'fractions', outcome: 'incorrect', count: 3},
  ]);
  assert.equal(skills.reduce((sum, skill) => sum + skill.tried, 0), 14);
  assert.ok(badges.every(badge => !badge.earned));
});

test('empty and malformed history cannot invent a skill or an award', () => {
  for (const rows of [undefined, [], [
    null, {topic: 'made-up', outcome: 'correct', count: 9},
    {topic: 'math', outcome: 'invented', count: 2},
    {topic: 'math', outcome: 'correct', count: '9'},
    {topic: 'math', outcome: 'correct', count: -1},
  ]]) {
    const {skills, badges} = summarizeLearning(rows);
    assert.deepEqual(skills, []);
    assert.ok(badges.every(badge => !badge.earned));
  }
});
