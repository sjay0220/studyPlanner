import { Calendar } from '@fullcalendar/core';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import koLocale from '@fullcalendar/core/locales/ko';
import { escapeHtml as h } from './ui.js';
import { todayKey, dateKey, displayDate, weekdayLabel, prettyDate, addDays, weekStart, monthStart, statistics, recurrenceDates, parseDate } from './dates.js';
import { dateField, bindDateFields, setDateFieldValue, setDateFieldRequired } from './date-input.js';
import { newId } from './store.js';

const categoryColor = { 학교: '#7295c4', 학원: '#9476c4', 가족: '#cc8b73', 기타: '#6da58e' };
const eventColor = type => Object.hasOwn(categoryColor, type) ? categoryColor[type] : categoryColor.기타;
const eventTypes = (...existingTypes) => [...new Set([...Object.keys(categoryColor), ...existingTypes.filter(type => typeof type === 'string' && type.length > 0)])];
const empty = text => `<p class="empty">${h(text)}</p>`;
export class Planner {
  constructor(store, selected, refresh) {
    this.store = store;
    this.selected = selected;
    this.refresh = refresh;
    this.date = todayKey();
    this.period = 'week';
    this.calendarMode = 'dayGridMonth';
    this.filter = '';
  }
  get admin() { return this.store.user.role === 'admin'; }
  get writable() { return this.admin || this.selected === this.store.user.uid; }
  get canAddTask() {
    return this.writable && this.store.data.users.some(user => user.uid === this.selected && user.role === 'child' && user.active);
  }
  canEditTask(task) {
    return !!task && task.childUid === this.selected && this.writable &&
      (this.admin || task.creatorUid === this.store.user.uid && task.date >= todayKey());
  }
  canEditEvent(event) {
    return !!event && this.writable && event.targets.includes(this.selected) &&
      (this.admin || event.creatorUid === this.store.user.uid);
  }
  get tasks() { return this.store.data.studyTasks.filter(task => task.childUid === this.selected); }
  get events() { return this.store.data.events.filter(event => event.targets.includes(this.selected)); }
  get name() { return this.store.data.users.find(user => user.uid === this.selected)?.name || this.store.user.name; }
  taskList(date) {
    const tasks = this.tasks.filter(task => task.date === date && !task.cancelled);
    return tasks.map(task => `<div class="task ${task.done ? 'done' : ''}"><input type="checkbox" data-done="${h(task.id)}" aria-label="${h(task.title)} 완료" ${task.done ? 'checked' : ''} ${this.writable ? '' : 'disabled'}>
      <div class="task-copy"><div class="task-title"><span class="title">${h(task.title)}</span>${task.creatorRole === 'child' ? `<span class="badge">${task.creatorUid === this.store.user.uid ? '내 계획' : '자기 계획'}</span>` : ''}</div>${task.subject || task.goal ? `<small>${h([task.subject, task.goal].filter(Boolean).join(' · '))}</small>` : ''}<textarea class="note" rows="2" data-note="${h(task.id)}" placeholder="학습 메모" ${this.writable ? '' : 'readonly'}>${h(task.note)}</textarea></div>
      ${this.canEditTask(task) ? `<button class="task-edit" data-edit-task="${h(task.id)}">수정</button>` : ''}</div>`).join('') || empty('예정된 학습이 없어요.');
  }
  eventList(date) {
    return this.events.filter(event => event.date <= date && event.endDate >= date && (!this.filter || event.type === this.filter))
      .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.time.localeCompare(b.time))
      .map(event => `<div class="event"><div class="time">${event.allDay ? '종일' : h(event.time)}<small>${event.allDay ? '' : h(event.end)}</small></div><div class="event-box" style="border-left-color:${eventColor(event.type)}">
      ${this.canEditEvent(event) ? `<button class="edit-event" data-edit-event="${h(event.id)}">수정</button>` : ''}<span class="category">${h(event.type)}</span><h3>${h(event.title)}</h3><p>${h([event.place, event.note].filter(Boolean).join(' · '))}</p>
      ${this.writable ? `<label class="event-note-label">일정 메모<textarea class="note" rows="2" maxlength="4000" data-event-note="${h(event.id)}" data-member-uid="${h(this.selected)}" placeholder="이번 일정에 대한 메모">${h(event.occurrenceNotes?.[this.selected])}</textarea></label>` : event.occurrenceNotes?.[this.selected] ? `<p class="event-note-readonly">일정 메모 · ${h(event.occurrenceNotes[this.selected])}</p>` : ''}
      </div></div>`).join('') || empty('예정된 일정이 없어요.');
  }
  bars(tasks, from, to, field) {
    const groups = Map.groupBy(tasks.filter(task => !task.cancelled && task.date >= from && task.date <= to && task.date <= todayKey()), task => field === 'subject' ? task.subject || '과목 미지정' : task[field]);
    return [...groups].map(([name, group]) => {
      const stat = statistics(group, from, to);
      return `<div class="bar-row"><span>${h(name)}</span><div class="bar"><div class="fill" style="width:${stat.percent}%"></div></div><strong>${stat.percent}%</strong><small class="bar-count">${stat.completed}/${stat.total}회</small></div>`;
    }).join('') || empty('예정된 학습 없음');
  }
  render(tab) {
    const today = todayKey();
    const covered = this.date >= this.store.data.from && this.date <= this.store.data.to;
    const rangeNotice = covered ? '' : '<p class="demo-notice">저장된 조회 범위 밖입니다. 새로고침하여 데이터를 조회해주세요.</p>';
    if (tab === 'today') {
      const stat = statistics(this.tasks, today, today);
      const hasToday = today >= this.store.data.from && today <= this.store.data.to;
      const days = Array.from({ length: 7 }, (_, index) => addDays(weekStart(today), index));
      return `<div class="hello"><div><h1>${h(this.name)}${this.admin || !this.writable ? '의 오늘' : '아, 좋은 하루! ☀️'}</h1><p>${prettyDate(today)}</p></div><span class="avatar">🌱</span></div>
      <div class="hero"><div class="hero-copy"><small>오늘의 학습 달성률</small><h2>${!hasToday ? '새로고침이 필요해요' : stat.percent === 100 ? '오늘 공부를 모두 해냈어요!' : stat.total ? '오늘도 하나씩 해볼까요?' : '예정된 학습 없음'}</h2><p>${hasToday ? `${stat.completed} / ${stat.total}회 완료` : ''}</p></div><div class="ring" style="--progress:${stat.percent || 0}%"><div class="ring-inner"><strong>${hasToday && stat.percent !== null ? stat.percent + '%' : '—'}</strong><small>완료율</small></div></div></div>
      <div class="week">${days.map(day => `<button class="day ${day === today ? 'is-today selected' : ''}" data-day="${day}"><small>${weekdayLabel(day)}</small><strong>${Number(day.slice(-2))}</strong><span class="dots"><i></i></span></button>`).join('')}</div>
      <div class="grid"><section class="card"><div class="card-head"><h2>오늘의 공부</h2>${this.canAddTask ? `<button class="text-btn" data-add-task>+ ${this.admin ? '학습 계획' : '내 계획'}</button>` : ''}</div><div class="tasks">${this.taskList(today)}</div></section><div><section class="card"><div class="card-head"><h2>오늘의 일정</h2><button class="text-btn" data-tab="calendar">캘린더 →</button></div><div class="events">${this.eventList(today)}</div></section><section class="card mini-progress"><h2>이번 주 공부</h2>${weekStart(today) >= this.store.data.from && hasToday ? this.bars(this.tasks, weekStart(today), today, 'subject') : empty('새로고침이 필요합니다.')}</section></div></div>`;
    }
    if (tab === 'calendar') return `<div class="hello"><div><h1>캘린더</h1><p>날짜별 일정을 확인하세요.</p></div>${this.writable ? '<button class="primary" data-add-event>+ 일정 추가</button>' : ''}</div>${rangeNotice}<section class="card"><label>일정 유형 <select id="eventFilter"><option value="">전체</option>${eventTypes(...this.events.map(event => event.type)).map(type => `<option value="${h(type)}" ${type === this.filter ? 'selected' : ''}>${h(type)}</option>`).join('')}</select></label><div id="calendarView"></div><h2 class="selected-day-title">${prettyDate(this.date)}</h2><div class="events" id="selectedEvents">${this.eventList(this.date)}</div></section>`;
    if (tab === 'study') return `<div class="hello"><div><h1>공부 계획</h1><p>${this.writable ? '완료 체크와 메모를 기록해요.' : '학습 완료 상태와 메모를 확인해요.'}</p></div>${this.canAddTask ? `<button class="primary" data-add-task>+ ${this.admin ? '학습 계획' : '내 계획'}</button>` : ''}</div>${rangeNotice}<section class="card"><div class="card-head"><h2>${prettyDate(this.date)}</h2>${dateField({ id: 'studyDate', value: this.date, required: true })}</div><div class="tasks">${this.taskList(this.date)}</div></section>`;
    if (tab === 'progress') {
      const end = this.date > today ? today : this.date;
      const from = this.period === 'week' ? weekStart(end) : this.period === 'month' ? monthStart(end) : end;
      const stat = statistics(this.tasks, from, end);
      const complete = from >= this.store.data.from && end <= this.store.data.to;
      return `<div class="panel-title"><h1>학습 진행상황</h1><p class="muted">오늘까지 예정된 학습을 기준으로 계산해요.</p></div><div class="progress-layout"><section class="card"><div class="card-head"><h2>달성률</h2><div class="seg">${[['day','일간'],['week','주간'],['month','월간']].map(([id,label]) => `<button class="${this.period === id ? 'active' : ''}" data-period="${id}">${label}</button>`).join('')}</div></div><label>기준일 ${dateField({ id: 'studyDate', value: end, max: today, required: true })}</label><div class="stat"><span>${displayDate(from)} ~ ${displayDate(end)}</span><strong>${complete && stat.percent !== null ? stat.percent + '%' : '—'}</strong><span>${complete ? stat.total ? stat.completed + ' / ' + stat.total + '회 완료' : '예정된 학습 없음' : '조회 범위가 부족합니다. 새로고침하세요.'}</span></div></section><section class="card"><h2>과목별 달성률</h2>${complete ? this.bars(this.tasks, from, end, 'subject') : ''}<h2 class="selected-day-title">학습 항목별 달성률</h2>${complete ? this.bars(this.tasks, from, end, 'title') : ''}</section></div>`;
    }
    return '';
  }
  mountCalendar() {
    const container = document.getElementById('calendarView');
    if (!container) return;
    this.calendar?.destroy();
    this.calendar = new Calendar(container, {
      plugins: [dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin], locale: koLocale,
      initialView: this.calendarMode, initialDate: this.date, firstDay: 1, height: 'auto',
      timeZone: 'UTC', now: todayKey(),
      headerToolbar: { left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,listWeek' },
      views: {
        dayGridMonth: { titleFormat: arg => displayDate(dateKey(arg.start.marker).slice(0, 7)) },
        timeGridWeek: { titleFormat: arg => `${displayDate(dateKey(arg.start.marker))} ~ ${displayDate(dateKey(arg.end.marker))}` },
        listWeek: { titleFormat: arg => `${displayDate(dateKey(arg.start.marker))} ~ ${displayDate(dateKey(arg.end.marker))}`, listDayFormat: arg => prettyDate(dateKey(arg.date.marker)), listDaySideFormat: false }
      },
      events: this.events.filter(event => !this.filter || event.type === this.filter).map(event => ({
        id: event.id, title: event.title, allDay: event.allDay,
        start: event.allDay ? event.date : event.date + 'T' + event.time,
        end: event.allDay ? addDays(event.endDate, 1) : event.endDate + 'T' + event.end,
        color: eventColor(event.type)
      })),
      dayCellClassNames: arg => arg.date.toISOString().slice(0, 10) === this.date ? ['is-selected-day'] : [],
      dateClick: arg => { this.date = arg.dateStr.slice(0, 10); this.refresh(); },
      eventClick: arg => { this.date = arg.event.startStr.slice(0, 10); this.refresh(); },
      datesSet: arg => {
        this.calendarMode = arg.view.type;
        const first = arg.view.currentStart.toISOString().slice(0, 10);
        const last = arg.view.currentEnd.toISOString().slice(0, 10);
        if (this.date < first || this.date >= last) {
          this.date = first;
          document.querySelector('.selected-day-title').textContent = prettyDate(first);
          document.getElementById('selectedEvents').innerHTML = this.eventList(first);
        }
      }
    });
    this.calendar.render();
  }
  async updateTask(id, value) {
    const task = this.store.data.studyTasks.find(item => item.id === id);
    if (!this.writable || task?.childUid !== this.selected) throw new Error('다른 가족의 기록은 수정할 수 없습니다.');
    await this.store.write([{ collection: 'studyTasks', id, value }]);
  }
  async updateEventNote(id, uid, note) {
    const event = this.store.data.events.find(item => item.id === id);
    if (!this.admin && uid !== this.store.user.uid || !event?.targets.includes(uid)) throw new Error('다른 가족의 일정 메모는 수정할 수 없습니다.');
    if (note === (event.occurrenceNotes?.[uid] || '')) return;
    if (note.length > 4000) throw new Error('메모는 4000자까지 입력할 수 있습니다.');
    await this.store.write([{ collection: 'events', id, value: { occurrenceNotes: { [uid]: note } } }]);
  }
  editor(kind, existing = null) {
    const event = kind === 'event';
    if (existing ? event ? !this.canEditEvent(existing) : !this.canEditTask(existing) : event ? !this.writable : !this.canAddTask) return;
    const dialog = document.createElement('dialog');
    const date = existing?.date || this.date;
    const original = existing && this.store.data[event ? 'eventSeries' : 'studyPlans'].find(item => item.id === existing[event ? 'seriesId' : 'planId']);
    const oldRule = original?.rule;
    const input = (name, label, value = '', type = 'text', required = false) => `<label>${label}${type === 'date' ? dateField({ name, value, required }) : `<input name="${name}" type="${type}" value="${h(value)}" ${required ? 'required' : ''}>`}</label>`;
    dialog.innerHTML = `<form class="add-form"><h2>${event ? '일정' : '학습 계획'} ${existing ? '수정' : '추가'}</h2>
      ${input('title', '제목', existing?.title, 'text', true)}
      ${event ? `<label>일정 유형<select name="type">${eventTypes(existing?.type).map(type => `<option value="${h(type)}" ${existing?.type === type || !existing && !this.admin && type === '가족' ? 'selected' : ''}>${h(type)}</option>`).join('')}</select></label><label class="inline"><input type="checkbox" name="allDay" ${existing?.allDay ? 'checked' : ''}> 종일 일정</label>` : input('subject', '과목 (선택)', existing?.subject) + input('goal', '목표 분량 (선택)', existing?.goal)}
      ${input('date', '시작 날짜', date, 'date', true)}
      ${event ? '<div class="form-row">' + input('time', '시작 시간', existing?.time || '16:00', 'time') + input('end', '종료 시간', existing?.end || '17:00', 'time') + '</div>' + input('place', '장소', existing?.place) + input('note', '일정 설명', existing?.note) : ''}
      ${event && this.admin ? `<fieldset><legend>일정 대상</legend>${this.store.data.users.filter(user => user.active).map(user => `<label class="inline"><input type="checkbox" name="target" value="${h(user.uid)}" ${(existing?.targets || [this.selected]).includes(user.uid) ? 'checked' : ''}>${h(user.name)}</label>`).join('')}</fieldset>` : ''}
      <div class="recurrence-fields" ${existing ? 'hidden' : ''}><label>반복<select name="repeat"><option value="none">반복 없음</option><option value="daily">매일</option><option value="weekly">매주</option><option value="monthly">매월</option></select></label>
      <div class="days-choice" hidden>${['일','월','화','수','목','금','토'].map((day,index) => `<label><input type="checkbox" name="weekday" value="${index}">${day}</label>`).join('')}</div>
      <label hidden>반복 종료 조건<select name="endMode"><option value="count">반복 횟수</option><option value="date">종료 날짜</option></select></label>
      <label hidden>반복 횟수<input name="count" type="number" min="1" max="2000" value="8"></label></div>
      <label ${event ? '' : 'hidden'}><span id="endDateLabel">종료 날짜</span>${dateField({ name: 'until', value: event ? existing?.endDate || date : date })}</label>
      <p id="repeatSummary" class="editor-preview" hidden></p>
      ${existing ? '<label>변경 범위<select name="scope"><option value="one">이 항목만</option><option value="future">이 항목 및 이후 반복 전체</option></select></label>' : ''}
      <p class="error-text" role="alert"></p><footer>${existing ? '<button type="button" id="deleteItem" class="danger">삭제/취소</button>' : ''}<button type="button" id="cancelEdit">취소</button><button class="primary">저장하기</button></footer></form>`;
    document.body.append(dialog);
    bindDateFields(dialog);
    dialog.showModal();
    const form = dialog.querySelector('form');
    if (oldRule) {
      form.repeat.value = oldRule.repeat;
      form.endMode.value = oldRule.endMode;
      form.count.value = oldRule.count || 8;
      form.querySelectorAll('[name="weekday"]').forEach(input => input.checked = oldRule.weekdays.includes(Number(input.value)));
    }
    const error = dialog.querySelector('.error-text');
    const editsSeries = () => !existing || form.scope.value === 'future';
    const repeating = () => editsSeries() && form.repeat.value !== 'none';
    const rule = () => ({ repeat: form.repeat.value, endMode: form.endMode.value, count: Number(form.count.value), until: form.endMode.value === 'date' ? form.until.value : '', weekdays: form.repeat.value === 'weekly' ? new FormData(form).getAll('weekday').map(Number) : [] });
    const updateRepeatFields = () => {
      dialog.querySelector('.recurrence-fields').hidden = !editsSeries();
      dialog.querySelector('.days-choice').hidden = !repeating() || form.repeat.value !== 'weekly';
      form.endMode.closest('label').hidden = !repeating();
      const countMode = repeating() && form.endMode.value === 'count';
      const dateMode = repeating() ? form.endMode.value === 'date' : event;
      form.count.closest('label').hidden = !countMode;
      form.count.disabled = !countMode;
      form.until.closest('label').hidden = !dateMode;
      setDateFieldRequired(form.until, dateMode);
      dialog.querySelector('#endDateLabel').textContent = repeating() ? '반복 종료 날짜' : '종료 날짜';
      dialog.querySelector('#repeatSummary').hidden = !repeating();
    };
    const preview = () => {
      updateRepeatFields();
      if (!repeating()) return;
      try {
        const dates = recurrenceDates(form.date.value, rule());
        dialog.querySelector('#repeatSummary').textContent = `${dates.length}회 · 마지막 날짜 ${displayDate(dates.at(-1))}`;
      } catch (err) { dialog.querySelector('#repeatSummary').textContent = err.message; }
    };
    form.addEventListener('input', preview);
    let previousRepeat = form.repeat.value;
    form.repeat.addEventListener('change', () => {
      if (event && previousRepeat === 'none' && repeating() && form.until.value > form.date.value) {
        form.endMode.value = 'date';
      }
      previousRepeat = form.repeat.value;
      preview();
    });
    if (existing) form.scope.addEventListener('change', () => {
      setDateFieldValue(form.until, editsSeries() && oldRule?.repeat !== 'none' ? oldRule?.until || date : existing.endDate || date);
      preview();
    });
    preview();
    dialog.addEventListener('close', () => dialog.remove());
    dialog.querySelector('#cancelEdit').onclick = () => dialog.close();
    const save = async remove => {
      try {
        const data = new FormData(form);
        const value = Object.fromEntries(data);
        const collection = event ? 'events' : 'studyTasks';
        const seriesField = event ? 'seriesId' : 'planId';
        const changes = [];
        const fields = event ? { title: value.title.trim(), type: value.type, allDay: data.has('allDay'), time: value.time, end: value.end, place: value.place, note: value.note } :
          { title: value.title.trim(), subject: value.subject.trim(), goal: value.goal.trim() };
        if (!remove && !fields.title) throw new Error('제목을 입력해주세요.');
        if (!remove && event && (!eventTypes(existing?.type).includes(fields.type) || fields.type.length > 200)) throw new Error('일정 유형을 확인해주세요.');
        const span = event && !repeating() ? Math.round((parseDate(value.until) - parseDate(value.date)) / 86400000) : 0;
        if (!remove && event && (span < 0 || (!fields.allDay && (!fields.time || !fields.end || span === 0 && fields.end <= fields.time)))) throw new Error('일정 시작과 종료 시간을 확인해주세요.');
        if (!remove && existing && value.scope === 'future' && value.date < existing.date) throw new Error('이후 반복의 시작일은 선택한 발생일보다 빠를 수 없습니다.');
        if (!remove && !event && !this.admin && value.date < todayKey()) throw new Error('이전 날짜의 학습 계획은 변경할 수 없습니다.');
        if (event) {
          fields.targets = this.admin ? data.getAll('target') : existing?.targets || [this.store.user.uid];
          if (!fields.targets.length) throw new Error('일정 대상을 선택해주세요.');
        }
        if (existing) {
          const selected = value.scope === 'future' && existing[seriesField] ?
            (await this.store.series(collection, seriesField, existing[seriesField])).filter(item => item.date >= existing.date) : [existing];
          if (!remove && value.scope === 'future' && existing[seriesField]) {
            const dates = recurrenceDates(value.date, rule());
            const wanted = new Set(dates);
            const byDate = new Map(selected.map(item => [item.date, item]));
            const seriesId = existing[seriesField];
            const seriesFields = event && !this.admin ? { ...fields, targets: original?.targets || [this.store.user.uid] } : fields;
            if (original) changes.push({ collection: event ? 'eventSeries' : 'studyPlans', id: seriesId, value: { ...seriesFields, date: value.date, rule: rule() } });
            for (const item of selected) {
              if (wanted.has(item.date)) continue;
              changes.push(event ? { collection, id: item.id, delete: true } : { collection, id: item.id, value: { cancelled: true } });
            }
            for (const date of dates) {
              const item = byDate.get(date);
              if (item) changes.push({ collection, id: item.id, value: { ...fields, ...(event ? { endDate: addDays(date, span), targets: this.admin ? fields.targets : item.targets } : { cancelled: false }) } });
              else {
                const specifics = event ? { endDate: addDays(date, span), seriesId } : { childUid: existing.childUid, planId: seriesId, itemId: existing.itemId, done: false, note: '', cancelled: false };
                changes.push({ collection, id: seriesId + '_' + date, createOnly: true, value: { ...seriesFields, ...specifics, date, creatorUid: existing.creatorUid, creatorRole: existing.creatorRole || this.store.user.role } });
              }
            }
          } else {
          const shift = Math.round((parseDate(value.date) - parseDate(existing.date)) / 86400000);
          for (const item of selected) {
            if (remove) {
              changes.push(event ? { collection, id: item.id, delete: true } : { collection, id: item.id, value: { cancelled: true } });
            } else {
              const nextDate = addDays(item.date, shift);
              changes.push({ collection, id: item.id, value: { ...fields, date: nextDate, ...(event ? { endDate: addDays(nextDate, span) } : {}) } });
            }
          }
          }
        } else {
          const dates = recurrenceDates(value.date, rule());
          const seriesId = newId();
          const creator = { creatorUid: this.store.user.uid, creatorRole: this.store.user.role };
          if (event) {
            changes.push({ collection: 'eventSeries', id: seriesId, createOnly: true, value: { ...fields, ...creator, date: value.date, rule: rule() } });
          } else {
            changes.push({ collection: 'studyItems', id: seriesId, createOnly: true, value: { childUid: this.selected, subject: fields.subject, title: fields.title, active: true, ...creator } },
              { collection: 'studyPlans', id: seriesId, createOnly: true, value: { ...fields, childUid: this.selected, itemId: seriesId, date: value.date, rule: rule(), ...creator } });
          }
          for (const date of dates) {
            const specifics = event ? { endDate: addDays(date, span), seriesId } : { childUid: this.selected, planId: seriesId, itemId: seriesId, done: false, note: '', cancelled: false };
            changes.push({ collection, id: seriesId + '_' + date, createOnly: true, value: { ...fields, ...creator, ...specifics, date } });
          }
        }
        form.querySelectorAll('button').forEach(button => button.disabled = true);
        await this.store.write(changes);
        dialog.close();
        this.refresh();
      } catch (err) {
        error.textContent = err.message;
        form.querySelectorAll('button').forEach(button => button.disabled = false);
      }
    };
    form.onsubmit = e => { e.preventDefault(); save(false); };
    if (existing) dialog.querySelector('#deleteItem').onclick = () => save(true);
  }
}
