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
const element = id => document.getElementById(id);
const dialog = element('confirm');
let state;
let timer;
let tiles = [];
let mistakes = {};
let bookFrom = 'welcome';

function save() {
  try {
    if (state) localStorage.setItem(storageKey, JSON.stringify(state));
    else localStorage.removeItem(storageKey);
  } catch (error) {
    // The exam still works when the browser disables local file storage.
  }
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
  element('clock').hidden = page !== 'exam';
}

function sample(rule) {
  const pool = bank.filter(question => question[1] === rule.type);
  for (let i = 0; i < rule.count; i++) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, rule.count).map(question => question[0]);
}

function start() {
  state = { ids: rules.flatMap(sample), answers: {}, drafts: {}, index: 0, deadline: Date.now() + duration };
  save();
  openExam();
}

function openExam() {
  if (Date.now() >= state.deadline) {
    submit('timeout');
    return;
  }
  show('exam');
  buildGrid();
  renderQuestion(true);
  updateClock();
  timer = setInterval(updateClock, 250);
}

function updateClock() {
  if (!state || state.submitted) return;
  const remaining = Math.max(0, Math.ceil((state.deadline - Date.now()) / 1000));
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
  let answered = 0;
  state.ids.forEach((id, index) => {
    const done = Boolean(state.answers[id]);
    answered += Number(done);
    const tile = tiles[index];
    tile.classList.toggle('done', done);
    tile.setAttribute('aria-label', '第 ' + (index + 1) + ' 题，' + (done ? '已答' : '未答'));
    if (index === state.index) tile.setAttribute('aria-current', 'step');
    else tile.removeAttribute('aria-current');
  });
  element('progress').value = answered;
  element('progress-text').textContent = '已答 ' + answered + ' / 100 题';
}

function renderQuestion(focus) {
  const question = byId.get(state.ids[state.index]);
  const [id, type, text, options, key] = question;
  const rule = ruleByType.get(type);
  const multi = type === '多选题';
  const answer = state.answers[id];
  const selected = answer || state.drafts[id] || '';
  element('kind').textContent = rule.label;
  element('question-score').textContent = rule.points + ' 分';
  element('position').textContent = '第 ' + (state.index + 1) + ' / 100 题';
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
    if (answer && key.includes(letter)) label.classList.add('correct');
    if (answer && input.checked && !key.includes(letter)) label.classList.add('incorrect');
    const prefix = document.createElement('span');
    prefix.className = 'letter';
    prefix.textContent = letter;
    const content = document.createElement('span');
    content.textContent = option;
    label.append(input, prefix, content);
    fieldset.append(label);
  }
  element('multi-submit').hidden = !multi || Boolean(answer);
  element('check-answer').disabled = !selected;
  const review = element('question-review');
  review.hidden = !answer;
  if (answer) renderReview(review, question, answer);
  else review.replaceChildren();
  refreshProgress();
  element('previous').disabled = state.index === 0;
  element('next').disabled = state.index === 99;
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
  heading.textContent = '答案解析 · ' + (correct ? '答对了' : '答错了');
  const standard = document.createElement('p');
  standard.textContent = '标准答案：' + format(key);
  const chosen = document.createElement('p');
  chosen.textContent = '你的作答：' + format(answer);
  const note = document.createElement('p');
  note.className = 'note';
  if (correct) {
    note.textContent = '你的作答与题库标准答案一致。';
  } else {
    const missed = [...key].filter(letter => !answer.includes(letter)).join('、');
    const extra = [...answer].filter(letter => !key.includes(letter)).join('、');
    note.textContent = [missed && '未选中正确项 ' + missed, extra && '选中了错误项 ' + extra].filter(Boolean).join('，') + '。';
  }
  panel.classList.toggle('incorrect', !correct);
  panel.replaceChildren(heading, standard, chosen, note);
}

function recordMistake(id, answer) {
  const previous = mistakes[id];
  mistakes[id] = { answer, count: (previous ? previous.count : 0) + 1, time: Date.now() };
  try {
    localStorage.setItem(bookKey, JSON.stringify(mistakes));
  } catch (error) {
    element('book-count').dataset.sessionOnly = 'true';
  }
}

function checkAnswer(answer) {
  updateClock();
  const id = state.ids[state.index];
  if (state.submitted || state.answers[id] || !answer) return;
  state.answers[id] = answer;
  delete state.drafts[id];
  save();
  if (!matches(answer, byId.get(id)[4])) recordMistake(id, answer);
  renderQuestion(false);
  element('question-review').scrollIntoView({ block: 'nearest' });
  element('next').focus({ preventScroll: true });
}

function showBook(from) {
  bookFrom = from;
  const entries = Object.entries(mistakes).sort((a, b) => b[1].time - a[1].time);
  const count = element('book-count');
  count.textContent = (entries.length ? '已收录 ' + entries.length + ' 道错题，点击题目展开解析。' : '还没有错题，答错的题会自动收录。')
    + (count.dataset.sessionOnly ? ' 当前浏览器无法保存记录，请保持此页面打开。' : '');
  const list = element('book-list');
  list.replaceChildren();
  for (const [id, entry] of entries) {
    const question = byId.get(Number(id));
    if (!question) continue;
    const [, type, text, options] = question;
    const details = document.createElement('details');
    const title = document.createElement('summary');
    title.textContent = type + ' · ' + text;
    const history = document.createElement('p');
    history.className = 'note';
    history.textContent = '答错 ' + entry.count + ' 次 · 显示最近一次错答';
    const choices = document.createElement('ol');
    choices.type = 'A';
    for (const option of Object.values(options)) {
      const item = document.createElement('li');
      item.textContent = option;
      choices.append(item);
    }
    const review = document.createElement('div');
    review.className = 'review';
    renderReview(review, question, entry.answer);
    details.append(title, history, choices, review);
    list.append(details);
  }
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
  if (state.submitted) return;
  state.submitted = Date.now() >= state.deadline ? 'timeout' : reason;
  clearInterval(timer);
  save();
  if (dialog.open) dialog.close();
  showResult();
}

function showResult() {
  show('result');
  let total = 0;
  const rows = element('breakdown');
  rows.replaceChildren();
  for (const rule of rules) {
    let correct = 0;
    for (const id of state.ids) {
      const [, type, , , key] = byId.get(id);
      const answer = state.answers[id];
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
  const answered = state.ids.filter(id => state.answers[id]).length;
  const method = state.submitted === 'timeout' ? '时间到，已自动交卷' : '已提交试卷';
  element('result-note').textContent = method + ' · 已答 ' + answered + ' / 100 题';
  element('result-title').focus();
}

element('start').addEventListener('click', start);
element('submit').addEventListener('click', askToSubmit);
element('previous').addEventListener('click', () => go(state.index - 1));
element('next').addEventListener('click', () => go(state.index + 1));
element('check-answer').addEventListener('click', () => checkAnswer(state.drafts[state.ids[state.index]]));
element('options').addEventListener('change', () => {
  updateClock();
  if (state.submitted) return;
  const id = state.ids[state.index];
  const chosen = [...element('options').querySelectorAll('input:checked')].map(input => input.value).join('');
  if (byId.get(id)[1] !== '多选题') {
    checkAnswer(chosen);
    return;
  }
  if (chosen) state.drafts[id] = chosen;
  else delete state.drafts[id];
  save();
  element('check-answer').disabled = !chosen;
});
element('open-book').addEventListener('click', () => showBook('welcome'));
element('result-book').addEventListener('click', () => showBook('result'));
element('close-book').addEventListener('click', () => {
  show(bookFrom);
  element(bookFrom === 'result' ? 'result-book' : 'open-book').focus();
});
element('confirm-submit').addEventListener('click', event => {
  event.preventDefault();
  submit('manual');
});
element('restart').addEventListener('click', () => {
  state = undefined;
  save();
  show('welcome');
  element('start').focus();
});
document.addEventListener('visibilitychange', updateClock);
try {
  mistakes = JSON.parse(localStorage.getItem(bookKey)) || {};
} catch (error) {
  element('book-count').dataset.sessionOnly = 'true';
}
state = load();
if (state && !state.drafts) {
  for (const id of state.ids) {
    const answer = state.answers[id];
    if (answer && !matches(answer, byId.get(id)[4])) recordMistake(id, answer);
  }
  state.drafts = {};
  save();
}
if (state?.submitted) showResult();
else if (state) openExam();
element('preview-help').hidden = true;
element('hero-actions').hidden = false;
