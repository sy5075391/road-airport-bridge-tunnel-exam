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
const answerCard = element('answer-card');
const scoreVoice = element('score-voice');
let state;
let mode;
let timer;
let tiles = [];
let mistakes = {};
let bookFrom = 'welcome';

function saveBook() {
  try {
    localStorage.setItem(bookKey, JSON.stringify(mistakes));
  } catch (error) {
    element('home-save-note').hidden = false;
  }
}

function show(page) {
  for (const name of ['welcome', 'exam', 'result', 'book']) element(name).hidden = name !== page;
  if (page !== 'result') scoreVoice.pause();
  element('clock').hidden = page !== 'exam' || mode !== 'exam';
  document.body.classList.toggle('session-open', page === 'exam');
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

function start() {
  openSession('exam', rules.flatMap(sample));
  state.deadline = Date.now() + duration;
  updateClock();
  timer = setInterval(updateClock, 250);
}

function startPractice(focus) {
  const type = element('practice-type').value;
  const ids = bank.filter(question => !type || question[1] === type).map(question => question[0]);
  if (element('practice-order').value === 'random') shuffle(ids);
  openSession('practice', ids, focus);
}

function openSession(nextMode, ids, focus = true) {
  clearInterval(timer);
  mode = nextMode;
  state = { ids, index: 0, answers: {}, drafts: {} };
  const exam = mode === 'exam';
  element('session-title').textContent = { exam: '考试模式', practice: '刷题模式', retry: '重做错题' }[mode];
  element('leave-session').textContent = mode === 'retry' ? '返回错题本' : '退出';
  element('practice-filters').hidden = mode !== 'practice';
  element('submit').hidden = !exam;
  element('open-answer-card').hidden = !exam;
  element('check-answer').hidden = exam;
  element('question-feedback').hidden = exam;
  if (exam) buildGrid();
  show('exam');
  renderQuestion(focus);
}

function updateClock() {
  if (mode !== 'exam') return;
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
      tile.addEventListener('click', () => {
        answerCard.close();
        go(index);
      });
      tiles.push(tile);
      grid.append(tile);
    }
    section.append(title, grid);
    container.append(section);
    offset += rule.count;
  }
}

function refreshProgress() {
  state.ids.forEach((id, index) => {
    const done = Boolean(state.answers[id]);
    const tile = tiles[index];
    tile.classList.toggle('done', done);
    tile.setAttribute('aria-label', '第 ' + (index + 1) + ' 题，' + (done ? '已答' : '未答'));
    if (index === state.index) tile.setAttribute('aria-current', 'step');
    else tile.removeAttribute('aria-current');
  });
  element('progress-text').textContent = '已答 ' + Object.keys(state.answers).length + ' / ' + state.ids.length + ' 题';
}

function renderQuestion(focus) {
  const question = byId.get(state.ids[state.index]);
  const [id, type, text, options] = question;
  const rule = ruleByType.get(type);
  const multi = type === '多选题';
  const exam = mode === 'exam';
  const answer = state.answers[id];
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
    const prefix = document.createElement('span');
    prefix.className = 'letter';
    prefix.textContent = letter;
    const content = document.createElement('span');
    content.textContent = option;
    label.append(input, prefix, content);
    fieldset.append(label);
  }
  if (exam) refreshProgress();
  else renderPracticeFeedback(question, answer);
  element('previous').disabled = state.index === 0;
  const last = state.index === state.ids.length - 1;
  element('next').hidden = mode === 'retry' && last;
  element('next').disabled = last;
  element('finish-retry').hidden = mode !== 'retry' || !last;
  element('question-body').scrollTop = 0;
  element('question-feedback').scrollTop = 0;
  if (focus) stem.focus({ preventScroll: true });
}

function renderPracticeFeedback(question, answer) {
  const [id, , , , key] = question;
  const feedback = element('question-feedback');
  const button = element('check-answer');
  button.disabled = Boolean(answer) || !state.drafts[id];
  button.textContent = answer ? '已确认' : '确认答案';
  feedback.classList.toggle('incorrect', Boolean(answer) && !matches(answer, key));
  feedback.textContent = answer ? (matches(answer, key) ? '答对了' : '答错了') + ' · 正确答案 ' + [...key].join('、') : '';
  if (!answer) return;
  for (const input of element('options').querySelectorAll('input')) input.disabled = true;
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

function recordMistake(id, answer) {
  const previous = mistakes[id];
  mistakes[id] = { answer, count: (previous?.count || 0) + 1, time: Date.now() };
}

function checkAnswer() {
  const id = state.ids[state.index];
  const answer = state.drafts[id];
  if (mode === 'exam' || state.answers[id] || !answer) return;
  const question = byId.get(id);
  state.answers[id] = answer;
  delete state.drafts[id];
  if (!matches(answer, question[4])) {
    recordMistake(id, answer);
    saveBook();
  } else if (mode === 'retry') {
    mistakes[id].mastered = true;
    saveBook();
  }
  renderPracticeFeedback(question, answer);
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
  state = undefined;
  bookFrom = from;
  renderBook();
  element('close-book').textContent = from === 'result' ? '返回成绩' : '返回首页';
  show('book');
  element('book-title').focus();
}

function go(index) {
  updateClock();
  if (!state || index < 0 || index >= state.ids.length) return;
  state.index = index;
  renderQuestion(true);
}

function askToSubmit() {
  updateClock();
  if (mode !== 'exam') return;
  const unanswered = state.ids.filter(id => !state.answers[id]).length;
  element('confirm-message').textContent = unanswered
    ? '还有 ' + unanswered + ' 道题未作答，交卷后将生成成绩。'
    : '100 道题均已作答，交卷后将生成成绩。';
  dialog.showModal();
}

function submit(reason) {
  if (mode !== 'exam') return;
  const exam = state;
  const timedOut = reason === 'timeout' || Date.now() >= exam.deadline;
  clearInterval(timer);
  mode = undefined;
  state = undefined;
  if (dialog.open) dialog.close();
  if (answerCard.open) answerCard.close();
  const correctByType = new Map(rules.map(rule => [rule.type, 0]));
  const wrong = [];
  exam.ids.forEach((id, index) => {
    const question = byId.get(id);
    const answer = exam.answers[id];
    if (!answer) return;
    if (matches(answer, question[4])) {
      correctByType.set(question[1], correctByType.get(question[1]) + 1);
    } else {
      recordMistake(id, answer);
      wrong.push(questionDetails(question, answer, '第 ' + (index + 1) + ' 题', '本题得 0 分'));
    }
  });
  if (wrong.length) saveBook();
  const rows = element('breakdown');
  rows.replaceChildren();
  let total = 0;
  for (const rule of rules) {
    const correct = correctByType.get(rule.type);
    const score = correct * rule.points;
    total += score;
    const row = rows.insertRow();
    for (const value of [rule.label, correct + ' / ' + rule.count, score + ' / ' + rule.count * rule.points]) {
      row.insertCell().textContent = value;
    }
  }
  element('total-score').textContent = total;
  const unanswered = exam.ids.length - Object.keys(exam.answers).length;
  const method = timedOut ? '时间到，已自动交卷' : '已交卷';
  element('result-note').textContent = method + ' · ' + unanswered + ' 题未答';
  element('result-wrong-count').textContent = wrong.length ? wrong.length + ' 道，点击查看详情' : '本次没有答错的题。';
  element('result-list').replaceChildren(...wrong);
  const [clip, remark] = scoreRemark(total);
  element('score-remark').textContent = remark;
  scoreVoice.src = 'assets/audio/scores/' + clip + '.mp3';
  showResult();
  playScoreVoice();
}

function scoreRemark(total) {
  if (total === 100) return ['perfect', '我操，牛逼了'];
  if (total > 90) return ['excellent', '可以哦，小伙子'];
  if (total >= 80) return ['good', '不错哦，再接再厉'];
  return ['low', '搞锤子哦，这么低'];
}

function playScoreVoice() {
  scoreVoice.currentTime = 0;
  scoreVoice.play().catch(() => {
    // Browsers may require a tap to play audio after an automatic submission.
  });
}

function showResult() {
  show('result');
  element('result-title').focus();
}

function showHome(focus = true) {
  clearInterval(timer);
  if (dialog.open) dialog.close();
  if (answerCard.open) answerCard.close();
  mode = undefined;
  state = undefined;
  show('welcome');
  element('home-book-status').textContent = Object.values(mistakes).filter(entry => !entry.mastered).length + ' 道题待复习';
  if (focus) element('home-title').focus();
}

element('start').addEventListener('click', start);
element('start-practice').addEventListener('click', () => {
  element('practice-type').value = '';
  element('practice-order').value = 'ordered';
  startPractice(true);
});
element('practice-type').addEventListener('change', () => startPractice(false));
element('practice-order').addEventListener('change', () => startPractice(false));
element('open-answer-card').addEventListener('click', () => {
  updateClock();
  if (mode === 'exam') answerCard.showModal();
});
element('submit').addEventListener('click', askToSubmit);
element('previous').addEventListener('click', () => go(state.index - 1));
element('next').addEventListener('click', () => go(state.index + 1));
element('leave-session').addEventListener('click', () => {
  if (mode === 'retry') showBook(bookFrom);
  else showHome();
});
element('finish-retry').addEventListener('click', () => showBook(bookFrom));
element('check-answer').addEventListener('click', checkAnswer);
element('options').addEventListener('change', () => {
  updateClock();
  if (!state) return;
  const id = state.ids[state.index];
  const exam = mode === 'exam';
  if (!exam && state.answers[id]) return;
  const chosen = [...element('options').querySelectorAll('input:checked')].map(input => input.value).join('');
  const selections = exam ? state.answers : state.drafts;
  if (chosen) selections[id] = chosen;
  else delete selections[id];
  if (exam) refreshProgress();
  else element('check-answer').disabled = !chosen;
});
element('open-book').addEventListener('click', () => showBook('welcome'));
element('result-book').addEventListener('click', () => showBook('result'));
element('replay-voice').addEventListener('click', playScoreVoice);
element('book-type').addEventListener('change', renderBook);
element('book-scope').addEventListener('change', renderBook);
element('retry-book').addEventListener('click', () => {
  const ids = bookEntries().map(([question]) => question[0]);
  if (ids.length) openSession('retry', ids);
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
window.addEventListener('pageshow', event => {
  if (event.persisted) showHome(false);
});
for (const event of ['copy', 'cut', 'contextmenu', 'dragstart', 'gesturestart', 'gesturechange']) {
  document.addEventListener(event, input => input.preventDefault());
}
document.addEventListener('wheel', event => {
  if (event.ctrlKey) event.preventDefault();
}, { passive: false });
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && ['+', '=', '-', '0'].includes(event.key)) event.preventDefault();
});
try {
  mistakes = JSON.parse(localStorage.getItem(bookKey)) || {};
  localStorage.removeItem(storageKey);
  localStorage.removeItem(storageKey + '-practice');
} catch (error) {
  element('home-save-note').hidden = false;
}
for (const id of ['practice-type', 'book-type']) {
  for (const { type, label } of rules) {
    const option = document.createElement('option');
    option.value = type;
    option.textContent = label;
    element(id).append(option);
  }
}
element('bank-size').textContent = '公示题库共 ' + bank.length.toLocaleString('zh-CN') + ' 道题';
element('mode-grid').hidden = false;
showHome(false);
