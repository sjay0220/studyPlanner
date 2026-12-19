// Local sample data for the design preview. The production app will use Firebase.
const $ = id => document.getElementById(id);
const DAY = 86400000;
const dateKey = date => date.toISOString().slice(0, 10);
const parseDate = value => new Date(value + 'T00:00:00Z');
const addDays = (value, days) => dateKey(new Date(parseDate(value).getTime() + days * DAY));
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const prettyDate = value => new Intl.DateTimeFormat('ko-KR', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(parseDate(value));
const weekDay = value => parseDate(value).getUTCDay();
const weekStart = value => addDays(value, -((weekDay(value) + 6) % 7));
const uniqueId = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
const cacheKey = 'study-planner-design-v3';
const labels = { today: '오늘', calendar: '캘린더', study: '공부', progress: '진행상황', messages: '메시지' };

function recurrenceDates(start, rule) {
  if (rule.repeat === 'none') return [start];
  if (!start || Number.isNaN(parseDate(start).getTime())) return [];
  const max = rule.endMode === 'count' ? Number(rule.count) : 2000;
  if (!Number.isInteger(max) || max < 1 || max > 2000 || (rule.endMode === 'date' && (!rule.until || rule.until < start))) return [];
  if (rule.repeat === 'weekly' && !rule.weekdays.length) return [];
  const dates = [];
  const anniversary = parseDate(start).getUTCDate();
  let candidate = start;
  for (let i = 0; i < 80000 && dates.length < max; i++, candidate = addDays(candidate, 1)) {
    if (rule.endMode === 'date' && candidate > rule.until) break;
    const matches = rule.repeat === 'daily' || (rule.repeat === 'weekly' && rule.weekdays.includes(weekDay(candidate))) || (rule.repeat === 'monthly' && parseDate(candidate).getUTCDate() === anniversary);
    if (matches) dates.push(candidate);
  }
  return dates;
}

function seed() {
  const events = [];
  const tasks = [];
  const base = weekStart(today);
  const eventDefinitions = [
    { title: '학교 수업', time: '08:30', end: '14:30', type: '학교', goal: '학교', weekdays: [1, 2, 3, 4, 5] },
    { title: '수학 학원', time: '10:00', end: '11:00', type: '학원', goal: '수학 문제집 챙기기', weekdays: [3, 6] },
    { title: '영어 학원', time: '13:00', end: '14:00', type: '학원', goal: '영어 교재 챙기기', weekdays: [3, 6] },
    { title: '가족 저녁 식사', time: '18:30', end: '19:30', type: '가족', goal: '함께 저녁 먹기', weekdays: [0, 6] }
  ];
  for (const definition of eventDefinitions) {
    const seriesId = uniqueId();
    const rule = { repeat: 'weekly', endMode: 'date', until: addDays(base, 27), count: 8, weekdays: definition.weekdays };
    for (const date of recurrenceDates(base, rule)) events.push({ ...definition, date, id: uniqueId(), seriesId, rule });
  }
  const taskDefinitions = [
    { title: '수학 문제집 풀기', goal: '수학 2장', self: false },
    { title: '영어 단어 외우기', goal: '영어 단어 25개', self: false },
    { title: '독서 30분', goal: '책 30쪽 읽기', self: true },
    { title: '한자 복습하기', goal: '한자 10개 쓰고 읽기', self: true }
  ];
  const monthStart = today.slice(0, 8) + '01';
  for (const [index, definition] of taskDefinitions.entries()) {
    const seriesId = uniqueId();
    const rule = { repeat: 'daily', endMode: 'date', until: addDays(today, 30), count: 8, weekdays: [] };
    for (const date of recurrenceDates(monthStart, rule)) {
      const done = date === today ? index < 2 : date < today && (Number(date.slice(-2)) + index) % 5 !== 0;
      tasks.push({ ...definition, date, id: uniqueId(), seriesId, rule, done, note: date === today && index === 0 ? '2장 완료' : '' });
    }
  }
  return { events, tasks, messages: [], newMessage: true };
}

let state;
try { state = JSON.parse(localStorage.getItem(cacheKey)) || seed(); } catch { state = seed(); }
function saveCache() { try { localStorage.setItem(cacheKey, JSON.stringify(state)); } catch { /* preview remains usable in memory */ } }
let selectedDate = today;
let studyDate = today;
let monthDate = today.slice(0, 8) + '01';
let calendarMode = 'month';
let activePeriod = 'week';
let editor = null;

function emptyText(text) { const node = document.createElement('p'); node.className = 'empty'; node.textContent = text; return node; }
function renderTasks() {
  for (const [id, date] of [['todayTasks', today], ['studyTasks', studyDate]]) {
    const container = $(id);
    container.replaceChildren();
    const tasks = state.tasks.filter(task => task.date === date);
    if (!tasks.length) container.append(emptyText('이날 예정된 공부가 없어요.'));
    for (const task of tasks) {
      const row = document.createElement('div'); row.className = 'task' + (task.done ? ' done' : '');
      const check = document.createElement('input'); check.type = 'checkbox'; check.checked = task.done; check.setAttribute('aria-label', task.title + ' 완료');
      check.addEventListener('change', () => { task.done = check.checked; saveCache(); renderTasks(); });
      const copy = document.createElement('div'); copy.className = 'task-copy';
      const title = document.createElement('div'); title.className = 'task-title';
      const name = document.createElement('span'); name.className = 'title'; name.textContent = task.title; title.append(name);
      if (task.self) { const badge = document.createElement('span'); badge.className = 'badge'; badge.textContent = '내 계획'; title.append(badge); }
      const goal = document.createElement('small'); goal.textContent = task.goal; copy.append(title, goal);
      const note = document.createElement('textarea'); note.className = 'note'; note.rows = 2; note.placeholder = '어디까지 했는지 적어 볼까?'; note.value = task.note || ''; note.hidden = true;
      const button = document.createElement('button'); button.className = 'note-btn' + (task.note ? ' has-note' : ''); button.textContent = '✎'; button.setAttribute('aria-label', task.title + ' 메모');
      note.addEventListener('input', () => { task.note = note.value; button.classList.toggle('has-note', !!task.note); saveCache(); });
      button.onclick = () => { note.hidden = !note.hidden; if (!note.hidden) note.focus(); };
      copy.append(note); row.append(check, copy, button);
      if (id === 'studyTasks') { const edit = document.createElement('button'); edit.className = 'task-edit'; edit.textContent = '수정'; edit.onclick = () => openEditor('task', task.date, task.self, task); row.append(edit); }
      container.append(row);
    }
  }
  const todayTasks = state.tasks.filter(task => task.date === today);
  const completed = todayTasks.filter(task => task.done).length;
  const percent = todayTasks.length ? Math.round(completed / todayTasks.length * 100) : 0;
  $('percent').textContent = percent + '%'; $('ring').style.setProperty('--progress', percent + '%');
  $('ringCount').textContent = `${completed} / ${todayTasks.length} 완료`;
  $('taskCount').textContent = `${completed}개 완료 · ${todayTasks.length - completed}개 남음`;
  $('heroText').textContent = `오늘의 공부 ${todayTasks.length}개 중 ${completed}개를 완료했어요.`;
  $('heroTitle').textContent = percent === 100 ? '오늘의 공부를 모두 해냈어!' : percent >= 50 ? '절반이나 해냈어!' : '하나씩 해 볼까?';
  $('studyDate').value = studyDate; $('studyDateTitle').textContent = prettyDate(studyDate);
  renderProgress();
}

function eventClass(type) { return type === '학원' ? 'academy' : type === '가족' ? 'family' : ''; }
function eventsOn(date) { return state.events.filter(event => event.date === date).sort((a, b) => a.time.localeCompare(b.time)); }
function renderEvents(id, date) {
  const container = $(id); container.replaceChildren();
  const events = eventsOn(date);
  if (!events.length) container.append(emptyText('이날 예정된 일정이 없어요.'));
  for (const event of events) {
    const row = document.createElement('div'); row.className = 'event';
    const time = document.createElement('div'); time.className = 'time'; time.textContent = event.time;
    const end = document.createElement('small'); end.textContent = event.end; time.append(end);
    const box = document.createElement('div'); box.className = 'event-box ' + eventClass(event.type);
    if (id === 'calendarList') { const edit = document.createElement('button'); edit.className = 'edit-event'; edit.textContent = '수정'; edit.onclick = () => openEditor('event', event.date, false, event); box.append(edit); }
    const category = document.createElement('span'); category.className = 'category'; category.textContent = event.type + (event.seriesId ? ' · 반복' : '');
    const title = document.createElement('h3'); title.textContent = event.title;
    const detail = document.createElement('p'); detail.textContent = event.goal || '';
    box.append(category, title, detail); row.append(time, box); container.append(row);
  }
}

function renderWeek() {
  const strip = $('weekStrip'); strip.replaceChildren();
  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart(today), i);
    const button = document.createElement('button'); button.className = 'day' + (date === today ? ' selected is-today' : '');
    const day = document.createElement('small'); day.textContent = ['월', '화', '수', '목', '금', '토', '일'][i];
    const number = document.createElement('strong'); number.className = 'date-number'; number.textContent = Number(date.slice(-2));
    const dots = document.createElement('span'); dots.className = 'dots'; for (let n = 0; n < Math.min(3, eventsOn(date).length); n++) dots.append(document.createElement('i'));
    button.append(day, number, dots); button.onclick = () => { pickDate(date); showTab('calendar'); }; strip.append(button);
  }
}

function pickDate(date) { selectedDate = date; monthDate = date.slice(0, 8) + '01'; renderCalendar(); }
function renderCalendar() {
  const grid = $('monthGrid'); grid.replaceChildren();
  const year = Number(monthDate.slice(0, 4)), month = Number(monthDate.slice(5, 7));
  $('monthTitle').textContent = `${year}년 ${month}월`;
  for (const day of ['일', '월', '화', '수', '목', '금', '토']) { const header = document.createElement('div'); header.className = 'weekday'; header.textContent = day; grid.append(header); }
  const offset = weekDay(monthDate); const total = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const slots = Math.ceil((offset + total) / 7) * 7;
  for (let i = 0; i < slots; i++) {
    const day = i - offset + 1;
    if (day < 1 || day > total) { const blank = document.createElement('div'); blank.setAttribute('aria-hidden', 'true'); grid.append(blank); continue; }
    const date = monthDate.slice(0, 8) + String(day).padStart(2, '0');
    const cell = document.createElement('button'); cell.className = 'calendar-day' + (date === today ? ' is-today' : '') + (date === selectedDate ? ' is-selected' : '');
    cell.setAttribute('aria-label', prettyDate(date) + (date === today ? ' 오늘' : '')); cell.setAttribute('aria-pressed', String(date === selectedDate));
    const number = document.createElement('span'); number.className = 'date-number'; number.textContent = day; cell.append(number);
    if (date === today) { const badge = document.createElement('span'); badge.className = 'today-label'; badge.textContent = '오늘'; cell.append(badge); }
    const events = eventsOn(date);
    for (const event of events.slice(0, 2)) { const tag = document.createElement('span'); tag.className = 'event-tag ' + (eventClass(event.type) ? eventClass(event.type) + '-tag' : ''); tag.textContent = event.title; cell.append(tag); }
    if (events.length > 2) { const more = document.createElement('span'); more.className = 'event-tag more'; more.textContent = `+${events.length - 2}개`; cell.append(more); }
    cell.onclick = () => { pickDate(date); $('selectedDateTitle').scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }; grid.append(cell);
  }
  $('selectedDateTitle').textContent = prettyDate(selectedDate) + (selectedDate === today ? ' · 오늘' : '') + ` (${eventsOn(selectedDate).length}개 일정)`;
  $('monthGrid').hidden = calendarMode !== 'month'; $('dayListNav').hidden = calendarMode !== 'list';
  renderEvents('calendarList', selectedDate);
}

function changeMonth(delta) {
  const date = parseDate(monthDate); date.setUTCMonth(date.getUTCMonth() + delta); pickDate(dateKey(date));
}

function metrics(period) {
  const start = period === 'day' ? today : period === 'week' ? weekStart(today) : today.slice(0, 8) + '01';
  const tasks = state.tasks.filter(task => task.date >= start && task.date <= today);
  const groups = new Map();
  for (const task of tasks) { const group = groups.get(task.title) || { done: 0, total: 0 }; group.total++; group.done += task.done ? 1 : 0; groups.set(task.title, group); }
  return { start, total: tasks.length, done: tasks.filter(task => task.done).length, groups };
}
function makeBar(name, done, total) {
  const row = document.createElement('div'); row.className = 'bar-row';
  const title = document.createElement('span'); title.textContent = name;
  const bar = document.createElement('div'); bar.className = 'bar'; const fill = document.createElement('div'); fill.className = 'fill'; fill.style.width = (total ? done / total * 100 : 0) + '%'; bar.append(fill);
  const value = document.createElement('strong'); value.textContent = total ? Math.round(done / total * 100) + '%' : '—'; row.append(title, bar, value); return row;
}
function renderProgress() {
  const { start, total, done, groups } = metrics(activePeriod);
  $('periodLabel').textContent = (activePeriod === 'day' ? '오늘' : activePeriod === 'week' ? '이번 주' : '이번 달') + ' · ' + start.slice(5).replace('-', '.') + '–' + today.slice(5).replace('-', '.');
  $('periodValue').textContent = total ? Math.round(done / total * 100) + '%' : '—'; $('periodCount').textContent = `${done} / ${total}회 완료`;
  $('periodBars').replaceChildren(); for (const [name, value] of groups) $('periodBars').append(makeBar(name, value.done, value.total));
  const mini = document.querySelector('.mini-progress'); mini.querySelectorAll('.bar-row').forEach(node => node.remove());
  for (const [name, value] of metrics('week').groups) mini.append(makeBar(name, value.done, value.total));
}

function updateNewBadge() { document.querySelectorAll('.new').forEach(badge => badge.hidden = !state.newMessage); }
function showTab(tab) {
  document.querySelectorAll('.tab-panel').forEach(panel => panel.hidden = panel.id !== tab);
  document.querySelectorAll('nav [data-tab]').forEach(button => button.classList.toggle('active', button.dataset.tab === tab));
  $('currentLabel').textContent = labels[tab];
  if (tab === 'messages') { state.newMessage = false; saveCache(); updateNewBadge(); }
  window.scrollTo(0, 0);
}

const form = $('addForm');
function getRule() {
  return { repeat: form.elements.repeat.value, endMode: form.elements.endMode.value, count: Number(form.elements.count.value), until: form.elements.until.value, weekdays: [...form.querySelectorAll('[name=weekday]:checked')].map(box => Number(box.value)) };
}
function editorDates() {
  if (editor?.original?.seriesId && form.elements.scope.value === 'one') return [form.elements.date.value];
  return recurrenceDates(form.elements.date.value, getRule());
}
function updateForm() {
  const singleEdit = !!editor?.original?.seriesId && form.elements.scope.value === 'one';
  $('repeatFields').hidden = singleEdit;
  $('weekdaysField').hidden = form.elements.repeat.value !== 'weekly';
  $('endFields').hidden = form.elements.repeat.value === 'none';
  $('countField').hidden = form.elements.endMode.value !== 'count'; $('untilField').hidden = form.elements.endMode.value !== 'date';
  const dates = editorDates();
  $('repeatPreview').textContent = dates.length ? `${dates.length}회 등록 · 마지막 날짜 ${dates.at(-1)}` : '반복 요일 또는 종료 조건을 확인해 주세요.';
}
function openEditor(kind, date, self = false, original = null) {
  editor = { kind, self, original };
  form.reset(); $('editorTitle').textContent = (kind === 'event' ? '일정' : self ? '내 공부 계획' : '부모 학습 계획') + (original ? ' 수정' : ' 추가');
  $('eventFields').hidden = kind !== 'event'; $('goalField').hidden = kind === 'event'; $('scopeField').hidden = !original?.seriesId;
  form.elements.title.value = original?.title || ''; form.elements.date.value = date;
  form.elements.goal.value = original?.goal || ''; form.elements.type.value = original?.type || '학원'; form.elements.time.value = original?.time || '10:00'; form.elements.end.value = original?.end || '11:00';
  const rule = original?.rule || { repeat: 'none', endMode: 'count', count: 8, until: addDays(date, 30), weekdays: [weekDay(date)] };
  form.elements.repeat.value = rule.repeat; form.elements.endMode.value = rule.endMode; form.elements.count.value = rule.count || 8; form.elements.until.value = rule.until || addDays(date, 30);
  if (original?.seriesId && rule.endMode === 'count') form.elements.count.value = (kind === 'event' ? state.events : state.tasks).filter(item => item.seriesId === original.seriesId && item.date >= original.date).length;
  form.querySelectorAll('[name=weekday]').forEach(box => box.checked = rule.weekdays.includes(Number(box.value)));
  updateForm(); $('addDialog').showModal();
}
form.addEventListener('input', updateForm); form.addEventListener('change', updateForm);
form.onsubmit = event => {
  event.preventDefault();
  const title = form.elements.title.value.trim(); const dates = editorDates();
  if (!title || !dates.length) { $('repeatPreview').textContent = '제목, 날짜와 반복 조건을 확인해 주세요.'; return; }
  if (editor.kind === 'event' && (!form.elements.time.value || !form.elements.end.value || form.elements.end.value <= form.elements.time.value)) { alert('종료 시간은 시작 시간보다 늦어야 합니다.'); return; }
  const key = editor.kind === 'event' ? 'events' : 'tasks'; const items = state[key]; const original = editor.original;
  const values = editor.kind === 'event' ? { title, time: form.elements.time.value, end: form.elements.end.value, type: form.elements.type.value, goal: original?.goal || '' } : { title, goal: form.elements.goal.value.trim(), self: editor.self };
  if (original?.seriesId && form.elements.scope.value === 'one') { Object.assign(original, values, { date: dates[0] }); }
  else {
    const rule = getRule(); const seriesId = rule.repeat === 'none' ? null : uniqueId();
    const affected = original ? original.seriesId ? items.filter(item => item.seriesId === original.seriesId && item.date >= original.date) : [original] : [];
    const existing = new Map(affected.map(item => [item.date, item]));
    state[key] = items.filter(item => !affected.includes(item));
    for (const date of dates) {
      const prior = existing.get(date);
      state[key].push({ ...values, date, id: prior?.id || uniqueId(), seriesId, rule, ...(key === 'tasks' ? { done: prior?.done || false, note: prior?.note || '' } : {}) });
    }
    // Keep completed or annotated study occurrences even if the new repetition no longer covers them.
    if (key === 'tasks') for (const item of affected) if ((item.done || item.note) && !dates.includes(item.date)) state[key].push({ ...item, seriesId: null, rule: { repeat: 'none', weekdays: [] } });
  }
  saveCache(); $('addDialog').close();
  if (key === 'events') pickDate(dates[0]); else studyDate = dates[0];
  renderAll();
};

function renderAll() { renderTasks(); renderWeek(); renderCalendar(); renderEvents('todayEvents', today); updateNewBadge(); }
document.querySelectorAll('[data-tab]').forEach(button => button.onclick = () => showTab(button.dataset.tab));
document.querySelectorAll('[data-add]').forEach(button => button.onclick = () => openEditor('task', button.closest('#study') ? studyDate : today, true));
$('addEvent').onclick = () => openEditor('event', selectedDate);
$('adminStudyAdd').onclick = () => openEditor('task', studyDate, false);
$('cancelAdd').onclick = () => $('addDialog').close();
$('prevMonth').onclick = () => changeMonth(-1); $('nextMonth').onclick = () => changeMonth(1); $('goToday').onclick = () => pickDate(today);
$('prevDay').onclick = () => pickDate(addDays(selectedDate, -1)); $('nextDay').onclick = () => pickDate(addDays(selectedDate, 1));
$('studyDate').onchange = event => { if (event.target.value) { studyDate = event.target.value; renderTasks(); } };
document.querySelectorAll('[data-calendar]').forEach(button => button.onclick = () => { calendarMode = button.dataset.calendar; document.querySelectorAll('[data-calendar]').forEach(other => other.classList.toggle('active', other === button)); renderCalendar(); });
document.querySelectorAll('[data-period]').forEach(button => button.onclick = () => { activePeriod = button.dataset.period; document.querySelectorAll('[data-period]').forEach(other => other.classList.toggle('active', other === button)); renderProgress(); });
function addBubble(message) { const bubble = document.createElement('div'); bubble.className = 'bubble mine'; bubble.textContent = message; const time = document.createElement('small'); time.textContent = '직접 작성'; bubble.append(time); $('chat').append(bubble); }
for (const message of state.messages) addBubble(message);
$('messageForm').onsubmit = event => { event.preventDefault(); const input = event.target.elements.message; const message = input.value.trim(); if (!message) return; state.messages.push(message); saveCache(); addBubble(message); input.value = ''; };
$('refreshData').onclick = () => { saveCache(); renderAll(); $('syncStatus').textContent = '로컬 미리보기 갱신 · ' + new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }); };
$('todayDateChip').textContent = prettyDate(today); $('studyDate').value = today;
saveCache(); renderAll();
