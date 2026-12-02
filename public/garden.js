const flowers = [
  ['Buttercup', '#f7ce62', '#fff0af', '#cf842b'],
  ['Lilac', '#c29ce4', '#e8d5fb', '#8750b4'],
  ['Wild rose', '#f1a28e', '#ffdcd0', '#bc594f'],
  ['Bluebell', '#81bbdd', '#d1eff8', '#4286ac'],
  ['Daisy', '#fff6cf', '#fffdf2', '#daa744']
];

function flowerShape(index) {
  const [, petal, highlight, center] = flowers[index % flowers.length];
  return `<path d="M50 55v31m0-12C36 74 26 62 27 57c9-1 20 3 23 12m0 11c2-11 13-16 24-17-1 10-12 17-24 17"
    fill="#82ab61" stroke="#56834c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
    <g class="flower-head" stroke-linejoin="round">
      <path d="M44 32c-7-13 5-22 13-15 3 2 4 7 4 11 8-6 17-2 17 6 0 6-5 10-11 12 8 7 4 18-4 19-6 1-10-3-13-9-6 8-17 7-20-1-2-5 1-10 6-13-9-2-13-11-7-17 5-5 12-2 15 7Z"
        fill="${petal}" stroke="${center}" stroke-width="1.2"/>
      <path d="M36 32c3-2 5 1 7 4m9-15c3 1 4 4 4 7m12 5c3-2 5-1 6 1" fill="none" stroke="${highlight}" stroke-width="3" stroke-linecap="round"/>
      <circle cx="51" cy="43" r="9" fill="${center}"/>
      <circle cx="49" cy="40" r="2.4" fill="${highlight}"/>
    </g>`;
}

function flowerIcon(index) {
  return `<svg viewBox="0 0 100 94" aria-hidden="true">${flowerShape(index)}
    <path class="flower-rays" d="m14 30-6-5m10-5-3-8m73 16 7-4m-10-5 4-7" fill="none" stroke="#d99132" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

export function gardenArt() {
  return `<svg viewBox="0 0 420 190" aria-hidden="true">
    <path fill="#fce6a9" d="M0 0h420v190H0z"/>
    <circle cx="310" cy="52" r="29" fill="#fff2c5"/>
    <path fill="#e3e4a0" d="M0 129q70-52 140-14t140-6 140-5v86H0Z"/>
    <path fill="#b5cf7d" d="M0 161q70-28 140-11t140-12 140 9v43H0Z"/>
    <g transform="translate(88 52) scale(1.25)">${flowerShape(0)}</g>
    <g transform="translate(170 28) scale(1.48)">${flowerShape(1)}</g>
    <g transform="translate(267 66) scale(1.06)">${flowerShape(2)}</g>
    <path d="m126 45 4-9m-18 15-6-5m221 31 9-4" stroke="#cf8731" stroke-width="3" fill="none" stroke-linecap="round"/>
  </svg>`;
}

export function startGarden(root, {amount, save, back}) {
  const total = Number.isInteger(amount) ? Math.max(0, Math.min(10, amount)) : 5;
  let count = 0;
  let finished = false;
  root.innerHTML = `<button class="link garden-back" type="button">← Back to the meadow</button>
    <header class="garden-heading"><h1 id="garden-title" tabindex="-1">Count the garden<span>.</span></h1><img class="activity-crest" src="/assets/activity-count.webp" alt=""></header>
    <div class="garden-board">
      <div class="garden-challenge">
        <p>${total ? 'Tap each flower once. Count along as it opens!' : 'How many flowers can you see?'}</p>
        <span class="garden-count"><span data-count>0</span><span class="garden-total"> / ${total}</span></span>
      </div>
      <div class="garden-plot" data-plot></div>
      <div class="garden-finish" data-finish hidden>
        <img src="/assets/bubby-pose-wave.webp" alt="">
        <button class="choice" data-replay type="button">Play again</button>
        <button class="primary" data-return type="button">Back to the meadow</button>
      </div>
      <p class="garden-feedback" data-feedback role="status"></p>
      <p class="garden-save muted" data-save role="status"></p>
    </div>`;

  const plot = root.querySelector('[data-plot]');
  const finish = root.querySelector('[data-finish]');
  const feedback = root.querySelector('[data-feedback]');
  const saveStatus = root.querySelector('[data-save]');
  const backButton = root.querySelector('.garden-back');
  backButton.onclick = root.querySelector('[data-return]').onclick = back;

  async function complete() {
    if (finished) return;
    finished = true;
    feedback.textContent = total === 0 ? 'That’s right. There are zero flowers!' :
      `You counted ${count} ${count === 1 ? 'flower' : 'flowers'}!`;
    finish.hidden = false;
    const replay = root.querySelector('[data-replay]');
    replay.disabled = true;
    replay.onclick = () => {
      startGarden(root, {amount: total, save, back});
      root.querySelector('#garden-title').focus();
    };
    saveStatus.textContent = 'Saving to My progress…';
    try {
      await save();
      if (saveStatus.isConnected) saveStatus.textContent = 'Saved to My progress.';
    } catch {
      if (saveStatus.isConnected) saveStatus.textContent = 'Your result could not be saved.';
    } finally {
      replay.disabled = false;
    }
  }

  if (total === 0) {
    const zero = document.createElement('button');
    zero.className = 'choice';
    zero.textContent = 'Zero flowers';
    zero.onclick = complete;
    plot.append(zero);
    return;
  }

  for (let index = 0; index < total; index++) {
    const flower = document.createElement('button');
    const name = flowers[index % flowers.length][0];
    flower.className = 'garden-flower';
    flower.setAttribute('aria-label', `Count flower ${index + 1}, ${name}`);
    flower.innerHTML = flowerIcon(index) + '<span class="flower-number" aria-hidden="true"></span>';
    flower.onclick = () => {
      if (flower.classList.contains('counted')) return;
      count++;
      flower.classList.add('counted');
      flower.setAttribute('aria-label', `${name}, counted as ${count}`);
      flower.setAttribute('aria-disabled', 'true');
      flower.querySelector('.flower-number').textContent = count;
      root.querySelector('[data-count]').textContent = count;
      feedback.textContent = `${count} counted.`;
      if (count === total) void complete();
    };
    plot.append(flower);
  }
}
