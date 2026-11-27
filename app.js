'use strict';
const byId = new Map(bank.map(question => [question[0], question]));
const rules = [
  { type: '判断题', label: '判断题', count: 30, points: 0.5 },
  { type: '单选题', label: '单项选择题', count: 40, points: 1 },
  { type: '多选题', label: '多项选择题', count: 30, points: 1.5 }
];
const ruleByType = new Map(rules.map(rule => [rule.type, rule]));
const duration = 60 * 60 * 1000;
const storageKey = 'road-airport-bridge-tunnel-exam-2026-v1';
const bookKey = storageKey + '-mistakes';
const practiceKey = storageKey + '-practice';
const element = id => document.getElementById(id);
const dialog = element('confirm');
let state;
let examState;
let mode;
let timer;
let tiles = [];
let mistakes = {};
let practiceData = { sessions: {} };
let bookFrom = 'welcome';

function store(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    element('home-save-note').hidden = false;
    return false;
  }
}

function save() {
  if (mode === 'exam') store(storageKey, examState);
  if (mode === 'practice') store(practiceKey, practiceData);
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.ids.length === 100 && saved.ids.every(id => byId.has(id))) return saved;
  } catch (error) {
    // An inaccessible or unreadable saved attempt can be replaced by a fresh one.
  }
}

function show(page) {
  for (const name of ['welcome', 'exam', 'result', 'book']) element(name).hidden = name !== page;
  element('clock').hidden = page !== 'exam' || mode !== 'exam';
}

function shuffle(pool, count = pool.length) {
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
}

function sample(rule) {
  const pool = bank.filter(question => question[1] === rule.type);
  shuffle(pool, rule.count);
  return pool.slice(0, rule.count).map(question => question[0]);
}

function session(ids) {
  return { ids, answers: {}, drafts: {}, index: 0 };
}

function start() {
  const continuing = examState && !examState.submitted;
  updateClock();
  if (continuing && examState.submitted) {
    showResult();
    return;
  }
  if (!examState || examState.submitted) {
    const examId = Date.now();
    examState = { ...session(rules.flatMap(sample)), examId, deadline: examId + duration };
    store(storageKey, examState);
  }
  openSession('exam', examState);
  updateClock();
  clearInterval(timer);
  if (!examState.submitted) timer = setInterval(updateClock, 250);
}

function practiceSelection() {
  const type = element('practice-type').value;
  const order = element('practice-order').value;
  return { type, order, key: order + ':' + type };
}

function startPractice() {
  const { type, order, key } = practiceSelection();
  let practice = practiceData.sessions[key];
  if (!practice || Object.keys(practice.answers).length === practice.ids.length) {
    const ids = bank.filter(question => !type || question[1] === type).map(question => question[0]);
    if (order === 'random') shuffle(ids);
    practice = practiceData.sessions[key] = session(ids);
  }
  practiceData.type = type;
  practiceData.order = order;
  openSession('practice', practice);
  save();
}

function openSession(nextMode, nextState) {
  mode = nextMode;
  state = nextState;
  const exam = mode === 'exam';
  element('session-title').textContent = { exam: '考试模式', practice: '刷题模式', retry: '重做错题' }[mode];
  element('leave-session').textContent = mode === 'retry' ? '返回错题本' : '返回首页';
  element('submit').hidden = !exam;
  element('exam-nav').hidden = !exam;
  element('card-title').textContent = exam ? '答题卡' : '答题进度';
  if (exam) buildGrid();
  show('exam');
  renderQuestion(true);
}

function updateClock() {
  if (!examState || examState.submitted) return;
  const remaining = Math.max(0, Math.ceil((examState.deadline - Date.now()) / 1000));
  const minutes = String(Math.floor(remaining / 60)).padStart(2, '0');
  const seconds = String(remaining % 60).padStart(2, '0');
  const display = minutes + ':' + seconds;
  if (element('time').textContent !== display) element('time').textContent = display;
  element('clock').classList.toggle('urgent', remaining <= 60);
  if (remaining === 0) submit('timeout');
}

function buildGrid() {
  tiles = [];
  const container = element('answer-grid');
  container.replaceChildren();
  let offset = 0;
  for (const rule of rules) {
    const section = document.createElement('section');
    section.className = 'group';
    const title = document.createElement('h3');
    title.textContent = rule.label;
    const grid = document.createElement('div');
    grid.className = 'grid';
    for (let index = offset; index < offset + rule.count; index++) {
      const tile = document.createElement('button');
      tile.className = 'tile';
      tile.textContent = index + 1;
      tile.addEventListener('click', () => go(index));
      tiles.push(tile);
      grid.append(tile);
    }
    section.append(title, grid);
    container.append(section);
    offset += rule.count;
  }
}

function refreshProgress() {
  const answered = Object.keys(state.answers).length;
  if (mode === 'exam') state.ids.forEach((id, index) => {
    const done = Boolean(state.answers[id]);
    const tile = tiles[index];
    tile.classList.toggle('done', done);
    tile.setAttribute('aria-label', '第 ' + (index + 1) + ' 题，' + (done ? '已答' : '未答'));
    if (index === state.index) tile.setAttribute('aria-current', 'step');
    else tile.removeAttribute('aria-current');
  });
  element('progress').max = state.ids.length;
  element('progress').value = answered;
  element('progress-text').textContent = '已答 ' + answered + ' / ' + state.ids.length + ' 题';
}

function renderQuestion(focus) {
  const question = byId.get(state.ids[state.index]);
  const [id, type, text, options, key] = question;
  const rule = ruleByType.get(type);
  const multi = type === '多选题';
  const exam = mode === 'exam';
  const answer = state.answers[id];
  const reveal = answer && !exam;
  const selected = answer || state.drafts[id] || '';
  element('kind').textContent = rule.label;
  element('question-score').textContent = rule.points + ' 分';
  element('question-score').hidden = !exam;
  element('position').textContent = '第 ' + (state.index + 1) + ' / ' + state.ids.length + ' 题';
  const stem = element('stem');
  stem.textContent = text;
  const fieldset = element('options');
  fieldset.replaceChildren();
  for (const [letter, option] of Object.entries(options)) {
    const label = document.createElement('label');
    label.className = 'option';
    const input = document.createElement('input');
    input.type = multi ? 'checkbox' : 'radio';
    input.name = 'answer';
    input.value = letter;
    input.checked = selected.includes(letter);
    input.disabled = Boolean(answer);
    if (reveal && key.includes(letter)) label.classList.add('correct');
    if (reveal && input.checked && !key.includes(letter)) label.classList.add('incorrect');
    const prefix = document.createElement('span');
    prefix.className = 'letter';
    prefix.textContent = letter;
    const content = document.createElement('span');
    content.textContent = option;
    label.append(input, prefix, content);
    fieldset.append(label);
  }
  element('answer-actions').hidden = Boolean(answer);
  element('check-answer').disabled = !selected;
  element('answer-hint').textContent = exam ? '确认后，本题答案将锁定。' : '确认后查看答案。';
  element('answer-locked').hidden = !exam || !answer;
  const review = element('question-review');
  review.hidden = !reveal;
  if (reveal) renderReview(review, question, answer);
  else review.replaceChildren();
  refreshProgress();
  element('previous').disabled = state.index === 0;
  const last = state.index === state.ids.length - 1;
  element('next').hidden = mode === 'retry' && last;
  element('next').disabled = last;
  element('finish-retry').hidden = mode !== 'retry' || !last;
  if (focus) stem.focus();
}

function matches(answer, key) {
  return Boolean(answer) && [...answer].sort().join('') === [...key].sort().join('');
}

function renderReview(panel, question, answer) {
  const [, , , options, key] = question;
  const format = letters => [...letters].map(letter => letter + '. ' + options[letter]).join('；');
  const correct = matches(answer, key);
  const heading = document.createElement('h3');
  heading.textContent = answer ? '答案解析 · ' + (correct ? '答对了' : '答错了') : '答案解析 · 未作答';
  const standard = document.createElement('p');
  standard.textContent = '标准答案：' + format(key);
  const chosen = document.createElement('p');
  chosen.textContent = '你的作答：' + (answer ? format(answer) : '未作答');
  const note = document.createElement('p');
  note.className = 'note';
  if (!answer) {
    note.textContent = '本题未得分。';
  } else if (correct) {
    note.textContent = '你的作答与题库标准答案一致。';
  } else {
    const missed = [...key].filter(letter => !answer.includes(letter)).join('、');
    const extra = [...answer].filter(letter => !key.includes(letter)).join('、');
    note.textContent = [missed && '未选中正确项 ' + missed, extra && '选中了错误项 ' + extra].filter(Boolean).join('，') + '。';
  }
  panel.classList.toggle('incorrect', !correct);
  panel.replaceChildren(heading, standard, chosen, note);
}

function recordMistake(id, answer, examId) {
  const previous = mistakes[id];
  if (examId && previous?.lastExam === examId) return;
  mistakes[id] = {
    answer, count: (previous?.count || 0) + 1, time: Date.now(),
    lastExam: examId || previous?.lastExam
  };
}

function checkAnswer(answer) {
  updateClock();
  const id = state.ids[state.index];
  if (state.submitted || state.answers[id] || !answer) return;
  state.answers[id] = answer;
  delete state.drafts[id];
  save();
  if (mode !== 'exam') {
    if (!matches(answer, byId.get(id)[4])) {
      recordMistake(id, answer);
      store(bookKey, mistakes);
    } else if (mode === 'retry') {
      mistakes[id].mastered = true;
      store(bookKey, mistakes);
    }
  }
  renderQuestion(false);
  if (mode !== 'exam') element('question-review').scrollIntoView({ block: 'nearest' });
  const forward = [element('next'), element('finish-retry')].find(button => !button.disabled && !button.hidden);
  (forward || element('stem')).focus({ preventScroll: true });
}

function bookEntries() {
  const type = element('book-type').value;
  const all = element('book-scope').value === 'all';
  return Object.entries(mistakes)
    .map(([id, entry]) => [byId.get(Number(id)), entry])
    .filter(([question, entry]) => question && (!type || question[1] === type) && (all || !entry.mastered))
    .sort((a, b) => b[1].time - a[1].time);
}

function questionDetails(question, answer, label, status) {
  const [, type, text, options] = question;
  const details = document.createElement('details');
  const title = document.createElement('summary');
  title.textContent = label + ' · ' + type + ' · ' + text;
  const note = document.createElement('p');
  note.className = 'note';
  note.textContent = status;
  const choices = document.createElement('ol');
  choices.type = 'A';
  for (const option of Object.values(options)) {
    const item = document.createElement('li');
    item.textContent = option;
    choices.append(item);
  }
  const review = document.createElement('div');
  review.className = 'review';
  renderReview(review, question, answer);
  details.append(title, note, choices, review);
  return details;
}

function renderBook() {
  const entries = bookEntries();
  const scope = element('book-scope').value === 'all' ? '全部错题' : '待复习';
  element('book-count').textContent = entries.length
    ? scope + ' · ' + entries.length + ' 道题'
    : '当前筛选下没有错题。';
  element('retry-book').disabled = entries.length === 0;
  element('book-list').replaceChildren(...entries.map(([question, entry]) =>
    questionDetails(question, entry.answer, entry.mastered ? '已掌握' : '待复习',
      '答错 ' + entry.count + ' 次 · 以下是最近一次错答')));
}

function showBook(from) {
  mode = undefined;
  bookFrom = from;
  renderBook();
  element('close-book').textContent = from === 'result' ? '返回成绩' : '返回首页';
  show('book');
  element('book-title').focus();
}

function go(index) {
  updateClock();
  if (state.submitted || index < 0 || index >= state.ids.length) return;
  state.index = index;
  save();
  renderQuestion(true);
}

function askToSubmit() {
  updateClock();
  if (state.submitted) return;
  const unanswered = state.ids.filter(id => !state.answers[id]).length;
  element('confirm-message').textContent = unanswered
    ? '还有 ' + unanswered + ' 道题未作答，交卷后将生成成绩。'
    : '100 道题均已作答，交卷后将生成成绩。';
  dialog.showModal();
}

function submit(reason) {
  if (examState.submitted) return;
  examState.submitted = Date.now() >= examState.deadline ? 'timeout' : reason;
  clearInterval(timer);
  store(storageKey, examState);
  recordExamMistakes();
  if (dialog.open) dialog.close();
  if (mode === 'exam') showResult();
  if (!element('welcome').hidden) renderHome();
  if (!element('book').hidden) renderBook();
}

function recordExamMistakes() {
  if (!examState?.examId || examState.mistakesRecorded) return;
  for (const [id, answer] of Object.entries(examState.answers)) {
    if (!matches(answer, byId.get(Number(id))[4])) recordMistake(id, answer, examState.examId);
  }
  if (store(bookKey, mistakes)) {
    examState.mistakesRecorded = true;
    store(storageKey, examState);
  }
}

function showResult() {
  mode = undefined;
  show('result');
  let total = 0;
  const rows = element('breakdown');
  rows.replaceChildren();
  for (const rule of rules) {
    let correct = 0;
    for (const id of examState.ids) {
      const [, type, , , key] = byId.get(id);
      const answer = examState.answers[id];
      if (type === rule.type && matches(answer, key)) correct++;
    }
    const score = correct * rule.points;
    total += score;
    const row = rows.insertRow();
    for (const value of [rule.label, correct + ' / ' + rule.count, score + ' / ' + rule.count * rule.points]) {
      row.insertCell().textContent = value;
    }
  }
  element('total-score').textContent = total;
  const answered = Object.keys(examState.answers).length;
  const method = examState.submitted === 'timeout' ? '时间到，已自动交卷' : '已提交试卷';
  element('result-note').textContent = method + ' · 已答 ' + answered + ' / 100 题';
  element('result-list').replaceChildren(...examState.ids.map((id, index) => {
    const question = byId.get(id);
    const answer = examState.answers[id] || '';
    const correct = matches(answer, question[4]);
    const status = answer ? (correct ? '答对' : '答错') : '未作答';
    const score = correct ? ruleByType.get(question[1]).points : 0;
    return questionDetails(question, answer, '第 ' + (index + 1) + ' 题 · ' + status, '得分 ' + score);
  }));
  element('result-title').focus();
}

function renderHome() {
  const { type, key } = practiceSelection();
  const practice = practiceData.sessions[key];
  const answered = practice ? Object.keys(practice.answers).length : 0;
  const total = practice?.ids.length ?? (type ? bank.filter(question => question[1] === type).length : bank.length);
  element('practice-status').textContent = '已刷 ' + answered + ' / ' + total + ' 题';
  element('start-practice').textContent = answered === total ? '重新刷题' : practice ? '继续刷题' : '开始刷题';
  const inProgress = examState && !examState.submitted;
  element('start').textContent = inProgress ? '继续考试' : '开始考试';
  element('last-result').hidden = !examState?.submitted;
  element('exam-status').textContent = inProgress
    ? '考试进行中 · 已答 ' + Object.keys(examState.answers).length + ' / 100 题'
    : examState ? '上次考试已交卷' : '确认答案后锁定，交卷后查看正误。';
  element('home-book-status').textContent = Object.values(mistakes).filter(entry => !entry.mastered).length + ' 道题待复习';
}

function showHome(focus = true) {
  mode = undefined;
  show('welcome');
  renderHome();
  if (focus) element('home-title').focus();
}

element('start').addEventListener('click', start);
element('start-practice').addEventListener('click', startPractice);
element('practice-type').addEventListener('change', renderHome);
element('practice-order').addEventListener('change', renderHome);
element('last-result').addEventListener('click', showResult);
element('submit').addEventListener('click', askToSubmit);
element('previous').addEventListener('click', () => go(state.index - 1));
element('next').addEventListener('click', () => go(state.index + 1));
element('leave-session').addEventListener('click', () => {
  if (mode === 'retry') showBook(bookFrom);
  else showHome();
});
element('finish-retry').addEventListener('click', () => showBook(bookFrom));
element('check-answer').addEventListener('click', () => checkAnswer(state.drafts[state.ids[state.index]]));
element('options').addEventListener('change', () => {
  updateClock();
  if (state.submitted) return;
  const id = state.ids[state.index];
  if (state.answers[id]) return;
  const chosen = [...element('options').querySelectorAll('input:checked')].map(input => input.value).join('');
  if (chosen) state.drafts[id] = chosen;
  else delete state.drafts[id];
  save();
  element('check-answer').disabled = !chosen;
});
element('open-book').addEventListener('click', () => showBook('welcome'));
element('result-book').addEventListener('click', () => showBook('result'));
element('book-type').addEventListener('change', renderBook);
element('book-scope').addEventListener('change', renderBook);
element('retry-book').addEventListener('click', () => {
  const ids = bookEntries().map(([question]) => question[0]);
  if (ids.length) openSession('retry', session(ids));
});
element('close-book').addEventListener('click', () => {
  if (bookFrom === 'result') showResult();
  else showHome();
  element(bookFrom === 'result' ? 'result-book' : 'open-book').focus();
});
element('confirm-submit').addEventListener('click', event => {
  event.preventDefault();
  submit('manual');
});
element('restart').addEventListener('click', () => showHome());
document.addEventListener('visibilitychange', updateClock);
try {
  mistakes = JSON.parse(localStorage.getItem(bookKey)) || {};
  practiceData = JSON.parse(localStorage.getItem(practiceKey)) || practiceData;
} catch (error) {
  element('home-save-note').hidden = false;
}
examState = load();
if (examState && !examState.drafts) {
  for (const id of examState.ids) {
    const answer = examState.answers[id];
    if (answer && !matches(answer, byId.get(id)[4])) recordMistake(id, answer);
  }
  store(bookKey, mistakes);
  examState.drafts = {};
  store(storageKey, examState);
}
for (const id of ['practice-type', 'book-type']) {
  for (const { type, label } of rules) {
    const option = document.createElement('option');
    option.value = type;
    option.textContent = label;
    element(id).append(option);
  }
}
element('practice-type').value = practiceData.type || '';
element('practice-order').value = practiceData.order || 'ordered';
element('bank-size').textContent = '公示题库共 ' + bank.length.toLocaleString('zh-CN') + ' 道题';
element('mode-grid').hidden = false;
showHome(false);
if (examState?.submitted) {
  recordExamMistakes();
  renderHome();
} else if (examState) {
  updateClock();
  if (!examState.submitted) timer = setInterval(updateClock, 250);
}
