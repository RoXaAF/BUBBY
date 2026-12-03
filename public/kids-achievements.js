const topics = new Map([
  ['counting', {label: 'Counting', icon: '#', tip: 'Count objects one at a time.'}],
  ['addition', {label: 'Addition', icon: '+', tip: 'Put groups together to find the total.'}],
  ['subtraction', {label: 'Subtraction', icon: '−', tip: 'Take some away and count what is left.'}],
  ['sorting', {label: 'Sorting', icon: '◈', tip: 'Group things by what they have in common.'}],
  ['matching', {label: 'Matching', icon: '◇', tip: 'Look for things that make a pair.'}],
  ['multiplication', {label: 'Multiplication', icon: '×', tip: 'Put together equal groups.'}],
  ['division', {label: 'Division', icon: '÷', tip: 'Share a total into equal groups.'}],
  ['fractions', {label: 'Fractions', icon: '½', tip: 'Look at equal parts of a whole.'}],
  ['shapes', {label: 'Shapes', icon: '△', tip: 'Look at the sides and corners of a shape.'}],
  ['math', {label: 'Math practice', icon: '✦', tip: 'Use numbers to solve problems.'}],
  ['game', {label: 'Learning games', icon: '☆', tip: 'Explore a skill by playing.'}],
]);

const aliases = new Map([
  ['count', 'counting'], ['add', 'addition'], ['remove', 'subtraction'],
  ['sort', 'sorting'], ['match', 'matching'],
]);

const outcomeGroups = new Map([
  ['correct', 'correct'], ['completed', 'completed'], ['assisted', 'assisted'],
  ['practiced', 'practiced'], ['retry', 'tried'], ['incorrect', 'tried'],
]);

export function summarizeLearning(learning) {
  const summaries = new Map();
  let practiceCount = 0;
  let topicsPracticed = 0;
  let finishCount = 0;
  for (const row of Array.isArray(learning) ? learning : []) {
    const topic = aliases.get(row?.topic) ?? row?.topic;
    const outcome = outcomeGroups.get(row?.outcome);
    const count = row?.count ?? 1;
    if (!topics.has(topic) || !outcome || !Number.isSafeInteger(count) || count < 1) continue;

    if (!summaries.has(topic)) summaries.set(topic, {
      topic, ...topics.get(topic), correct: 0, completed: 0, assisted: 0, practiced: 0, tried: 0,
    });
    summaries.get(topic)[outcome] += count;
  }

  const skills = [...topics.keys()].filter(topic => summaries.has(topic)).map(topic => {
    const skill = summaries.get(topic);
    const successful = skill.correct + skill.completed + skill.assisted;
    const practice = successful + skill.practiced;
    if (practice) topicsPracticed++;
    practiceCount += practice;
    finishCount += successful;
    return skill;
  });

  const badges = [
    {icon: '✦', name: 'First finish', description: 'Finish an activity, with or without a hint.', earned: finishCount >= 1},
    {icon: '☀', name: 'Practice pal', description: 'Record five practices or finished activities.', earned: practiceCount >= 5},
    {icon: '❋', name: 'Curious explorer', description: 'Practice three different topics.', earned: topicsPracticed >= 3},
  ];
  return {skills, badges};
}

export function renderAchievements(container, learning, {showBadges = true} = {}) {
  const {skills, badges} = summarizeLearning(learning);
  const doc = container.ownerDocument;
  const make = (tag, text, className) => {
    const node = doc.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const makeIcon = (value, className) => {
    const icon = make('span', value, className);
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  };

  const wall = make('div', '', 'kr-stack kr-achievements');
  wall.append(make('p', 'Look back at what you’ve tried, practiced, and finished.', 'kr-note'));
  const framed = make('div', '', 'kr-learning-frames');
  const frames = new Map([
    ['counting','count'], ['addition','add'], ['subtraction','remove'],
    ['sorting','sort'], ['matching','match'],
  ]);
  const practiced = skills.filter(skill => skill.correct + skill.assisted + skill.completed + skill.practiced > 0);
  for (const skill of practiced.slice(0, 5)) {
    const frame = make('figure', '', 'kr-learning-frame');
    if (frames.has(skill.topic)) {
      const art = make('img');
      art.src = '/assets/activity-' + frames.get(skill.topic) + '.webp';
      art.alt = '';
      frame.append(art);
    } else frame.append(makeIcon(skill.icon, 'kr-frame-symbol'));
    frame.append(make('figcaption', skill.label));
    framed.append(frame);
  }
  if (practiced.length) wall.append(make('h3', 'My learning gallery'), framed);
  const badgeTitle = make('h3', 'My badges');
  const badgeList = make('ul', '', 'kr-badges');
  for (const badge of badges) {
    const card = make('li', '', 'kr-card kr-badge');
    card.dataset.earned = String(badge.earned);
    card.append(
      makeIcon(badge.icon, 'kr-badge-icon'),
      make('h4', badge.name),
      make('p', badge.description),
      make('small', badge.earned ? 'Earned!' : 'Not earned yet', 'kr-badge-status'),
    );
    badgeList.append(card);
  }
  if (showBadges) wall.append(badgeTitle, badgeList);
  wall.append(make('h3', 'What I’ve learned'));
  if (!skills.length) {
    wall.append(make('p', 'Your wall is just getting started. Try a learning activity to see your progress here!', 'kr-card'));
  } else {
    const skillList = make('ul', '', 'kr-skills');
    for (const skill of skills) {
      const card = make('li', '', 'kr-card kr-skill');
      const heading = make('h4');
      const labels = [
        [skill.correct, 'right without a hint'],
        [skill.assisted, 'right with help'],
        [skill.completed, 'finished'],
        [skill.practiced, 'logged as practice'],
        [skill.tried, 'to try again'],
      ].filter(([count]) => count > 0).map(([count, label]) => count + ' ' + label);
      heading.append(makeIcon(skill.icon, 'kr-skill-icon'), doc.createTextNode(' ' + skill.label));
      card.append(heading, make('p', skill.tip), make('small', labels.join(' · ')));
      skillList.append(card);
    }
    wall.append(skillList);
  }
  container.replaceChildren(wall);
}

export function renderLearningJournal(container, learning) {
  const {skills} = summarizeLearning(learning);
  const doc = container.ownerDocument;
  const make = (tag, text, cls) => {
    const node = doc.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const board = make('div', '', 'kr-journal kr-stack');
  board.append(make('p', 'Pick a topic to see what you practiced and what to try next.'));
  if (!skills.length) {
    board.append(make('p', 'Nothing logged yet. Finish a learning activity to start filling your journal.', 'kr-card'));
  } else {
    const options = make('select');
    options.append(new Option('All topics', 'all'));
    for (const skill of skills) options.append(new Option(skill.label, skill.topic));
    const label = make('label', 'Learning topic');
    label.append(options);
    const results = make('ul', '', 'kr-journal-rows');
    function show() {
      results.replaceChildren();
      for (const skill of skills.filter(skill => options.value === 'all' || skill.topic === options.value)) {
        const row = make('li', '', 'kr-card');
        const total = skill.correct + skill.assisted + skill.completed + skill.practiced + skill.tried;
        row.append(make('h3', skill.label), make('p', skill.tip), make('p',
          total + (total === 1 ? ' attempt' : ' attempts') + ' · ' + skill.correct + ' right without a hint · ' +
          skill.assisted + ' right with help · ' + skill.completed + ' finished · ' +
          skill.practiced + ' logged as practice · ' + skill.tried + ' to try again'));
        results.append(row);
      }
    }
    options.addEventListener('change', show);
    board.append(label, results);
    show();
  }
  container.replaceChildren(board);
}
