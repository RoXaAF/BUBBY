export const practiceCards = [
  ['addition', 'Addition', 'Break a number into smaller parts.', '+', '#fae8aa'],
  ['subtraction', 'Subtraction', 'Count back in easy steps.', '−', '#e5d9f3'],
  ['multiplication', 'Multiplication', 'Build equal groups.', '×', '#cfe6f2'],
  ['division', 'Division', 'Share a total equally.', '÷', '#dbeac7']
];

export function practice(topic, open, api) {
  const card = practiceCards.find(item => item[0] === topic) || practiceCards[0];
  const a = 3 + Math.floor(Math.random() * 7);
  const b = 2 + Math.floor(Math.random() * 7);
  const problems = {
    addition: [10 + a, b, 10 + a + b, 'Add to the ones first. Then put the ten back.'],
    subtraction: [10 + a, b, 10 + a - b, 'Start at the first number. Count back once for each unit you take away.'],
    multiplication: [a, b, a * b, 'Draw one group for each unit of the first number. Put the second number of dots in each group.'],
    division: [a * b, b, a, 'Draw one box for each group. Share the total between the boxes, one dot at a time.']
  };
  const [left, right, answer, hint] = problems[card[0]];
  open(card[1] + ' practice', '<form id="exercise"><label for="answer">How much is ' + left + ' ' + card[3] + ' ' + right + '?</label><input id="answer" type="number" step="1" required inputmode="numeric"><div class="row"><button class="primary">Check answer</button><button class="choice" type="button" id="hint">Show a hint</button></div><output id="feedback" aria-live="polite"></output></form>');
  const form = document.getElementById('exercise');
  const feedback = form.querySelector('output');
  let assisted = false;
  form.querySelector('#hint').onclick = () => { assisted = true; feedback.textContent = hint; };
  form.onsubmit = async event => {
    event.preventDefault();
    if (Number(form.answer.value) !== answer) {
      feedback.textContent = 'Try once more. ' + hint;
      assisted = true;
      form.answer.select();
      return;
    }
    if (form.dataset.saving) return;
    form.dataset.saving = 'true';
    const check = form.querySelector('.primary');
    check.disabled = true;
    try {
      await api('practice', {topic:card[0], outcome:assisted ? 'assisted' : 'correct', minutes:0});
      feedback.textContent = 'That’s right! Your practice is saved.';
      form.answer.readOnly = true;
      form.querySelector('#hint').hidden = true;
      check.type = 'button';
      check.textContent = 'Next problem';
      check.onclick = () => practice(card[0], open, api);
    } catch {
      feedback.textContent = 'That’s right! Try saving your practice again.';
    } finally {
      check.disabled = false;
      delete form.dataset.saving;
    }
  };
}
