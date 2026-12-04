const offByOneHint = "When you count forward, does the starting number count as a jump?";
const lessons = {
  '+': ['addition', (a, b) => a + b, 'How many jumps forward should you make from the first number?', 'Can you jump to the next ten first, then add the rest?'],
  '-': ['subtraction', (a, b) => a - b, 'Which number do you start with before taking any away?', 'Can you take away enough to reach a ten, then take away the rest?'],
  '*': ['multiplication', (a, b) => a * b, 'How many equal groups do you need?', 'Can you draw the groups and count the total one group at a time?'],
  '/': ['division', (a, b) => b && a % b === 0 ? a / b : NaN, 'What are you sharing, and how many equal groups do you need?', 'Can you share one at a time until all the groups are equal?']
};

export function readProblem(selection) {
  if (typeof selection !== 'string' || selection.length > 500) return;
  const parts = selection.trim().match(/^(\d{1,3})\s*([+*×x/÷−-])\s*(\d{1,3})(?:\s*=\s*(?:-?\d{1,6}|\?))?$/u);
  if (!parts) return;
  const [, left, operator, right] = parts;
  const normalized = ({'×':'*', x:'*', '÷':'/', '−':'-'})[operator] ?? operator;
  const [skill, solve, first, next] = lessons[normalized];
  const answer = solve(Number(left), Number(right));
  const canBridge = normalized === '+' && Number(left) % 10 + Number(right) >= 10;
  const nextHint = normalized === '+' && !canBridge ? 'Can you count forward once for each mark in the second group?' : next;
  const shown = selection.match(/=\s*(-?\d+)\s*$/u)?.[1];
  const offByOne = normalized === '+' && shown !== undefined && Math.abs(Number(shown) - answer) === 1;
  const firstHint = offByOne ? offByOneHint : first;
  const regroups = (normalized === '+' && Number(left) % 10 + Number(right) % 10 >= 10)
    || (normalized === '-' && answer >= 0 && Number(left) % 10 < Number(right) % 10);
  if (Number.isSafeInteger(answer)) return {skill, practiceSkill:regroups ? 'regrouping' : skill, answer, first:firstHint, next:nextHint};
}

export function tutorReply(problem, band, attempts = []) {
  if (!problem) return {status:'clarify', message:'Can you select a single arithmetic problem with both numbers?', nextAction:'select'};
  const latest = attempts.at(-1)?.trim() ?? '';
  const correct = /^-?\d{1,6}$/.test(latest) && Number(latest) === problem.answer;
  const status = correct ? 'correct' : 'hint';
  const nextAction = correct ? 'finish' : 'try';
  let message = correct ? `Correct! You practiced ${problem.skill}.` : problem.first;
  if (!correct && attempts.length) message = band === '5-7' && problem.skill === 'addition'
    ? 'Can you draw the first group, add the second group, then count all your marks?' : problem.next;
  if (typeof message !== 'string' || !message || message.length > 160 ||
      (message.match(/-?\d+/g) ?? []).some(value => Number(value) === problem.answer)) {
    message = correct ? 'Correct! You checked your own work.' : 'Can you show your steps and check each one?';
  }
  return {status, message, nextAction};
}

export function isTutorHint(text) {
  return Object.values(lessons).some(([, ,first,next]) => text === first || text === next)
    || text === offByOneHint;
}
