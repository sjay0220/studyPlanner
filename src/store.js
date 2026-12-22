import { doc, runTransaction, writeBatch, serverTimestamp, orderBy, limit } from 'firebase/firestore';
import { db, fetchDocuments, where, profile, members, familyDirectory, initializeDirectory } from './firebase.js';
import { loadCache, saveCache, clearCache } from './cache.js';
import { todayKey, addDays, addMonths, monthStart } from './dates.js';

export const newId = () => crypto.randomUUID();
export function sampleData() {
  const today = todayKey();
  const users = [
    { uid: 'demo-admin', name: '부모님', role: 'admin', active: true },
    { uid: 'demo-child-1', name: '서윤', role: 'child', active: true },
    { uid: 'demo-child-2', name: '서준', role: 'child', active: true }
  ];
  const events = [
    { id: 'school', title: '학교 수업', type: '학교', targets: ['demo-child-1', 'demo-child-2'], date: today, endDate: today, time: '08:30', end: '14:30', allDay: false, place: '학교', note: '', creatorUid: 'demo-admin' },
    { id: 'academy', title: '수학 학원', type: '학원', targets: ['demo-child-1'], date: today, endDate: today, time: '16:00', end: '17:30', allDay: false, place: '', note: '문제집 챙기기', creatorUid: 'demo-admin' },
    { id: 'family', title: '가족 저녁 식사', type: '가족', targets: users.map(user => user.uid), date: today, endDate: today, time: '18:30', end: '19:30', allDay: false, place: '집', note: '', creatorUid: 'demo-admin' }
  ];
  const tasks = [];
  for (const child of users.filter(user => user.role === 'child')) {
    for (const [index, subject, title, goal] of [[0, '수학', '수학 문제집 풀기', '2장'], [1, '영어', '영어 단어 외우기', '25개'], [2, '독서', '독서 30분', '30분']]) {
      for (let offset = -6; offset <= 7; offset++) {
        const date = addDays(today, offset);
        tasks.push({ id: child.uid + '-' + index + '-' + date, planId: child.uid + '-' + index, childUid: child.uid, itemId: child.uid + '-' + index, subject, title, goal, date, done: offset <= 0 && index === 0, note: '', cancelled: false, creatorUid: index === 2 ? child.uid : 'demo-admin', creatorRole: index === 2 ? 'child' : 'admin' });
      }
    }
  }
  return { users, events, studyTasks: tasks, studyPlans: [], studyItems: [], eventSeries: [], conversations: [], messages: {}, allowances: [], pending: [], from: '0000-01-01', to: '9999-12-31' };
}
export class Store {
  constructor(user, demo) {
    this.user = user;
    this.demo = demo;
    this.key = demo ? 'demo-family' : user.uid;
    this.data = null;
  }
  async initialize() {
    this.data = await loadCache(this.key);
    if (this.demo) {
      this.data ||= sampleData();
      this.data.allowances ||= [];
      await this.persist();
    } else {
      await this.sync();
    }
  }
  persist() { return saveCache(this.key, this.data); }
  async clear() {
    if (!this.demo) await clearCache(this.key);
    this.data = null;
  }
  async sync(date = todayKey()) {
    if (this.demo) return;
    const user = await profile(this.user.uid);
    this.user = user;
    const admin = user.role === 'admin';
    const from = addMonths(monthStart(date), -1);
    const to = addDays(addMonths(monthStart(date), 2), -1);
    const own = admin ? [] : [where('childUid', '==', user.uid)];
    const range = [where('date', '>=', from), where('date', '<=', to)];
    const users = admin ? await members() : await familyDirectory().then(list => list.length ? list : [user]);
    const childUids = users.filter(member => member.role === 'child' && member.active).map(member => member.uid);
    const eventRange = [where('date', '<=', to), where('endDate', '>=', from), orderBy('endDate'), orderBy('date')];
    const fetchChildren = async (collection, field, operator, constraints) => {
      if (admin) return fetchDocuments(collection, constraints);
      const found = new Map();
      for (let start = 0; start < childUids.length; start += 30) {
        const group = childUids.slice(start, start + 30);
        for (const item of await fetchDocuments(collection, [where(field, operator, group), ...constraints])) {
          found.set(item.id, item);
        }
      }
      return [...found.values()];
    };
    const [events, studyTasks, studyPlans, studyItems, eventSeries, conversations, allowances] = await Promise.all([
      fetchChildren('events', 'targets', 'array-contains-any', eventRange),
      fetchChildren('studyTasks', 'childUid', 'in', range),
      fetchDocuments('studyPlans', own),
      fetchDocuments('studyItems', own),
      fetchDocuments('eventSeries', admin ? [] : [where('creatorUid', '==', user.uid)]),
      fetchDocuments('conversations', [where('participants', 'array-contains', user.uid)]),
      fetchDocuments('allowances', own)
    ]);
    if (admin) await initializeDirectory(users);
    const entries = await Promise.all(conversations.map(async conversation => [
      conversation.id, (await fetchDocuments('conversations/' + conversation.id + '/messages', [orderBy('sentAt', 'desc'), limit(50)])).reverse()
    ]));
    const pending = this.data?.pending || [];
    this.data = { users, events, studyTasks, studyPlans, studyItems, eventSeries, conversations, messages: Object.fromEntries(entries), allowances, pending, from, to, syncedAt: Date.now() };
    for (const group of pending) this.apply(group);
    await this.persist();
    await this.flush();
  }
  apply(operations) {
    for (const op of operations) {
      const list = this.data[op.collection];
      const index = list.findIndex(item => item.id === op.id);
      if (op.delete) {
        if (index !== -1) list.splice(index, 1);
      } else if (index !== -1) {
        if (!op.createOnly) {
          const merged = { ...list[index], ...op.value };
          if (op.collection === 'events' && op.value.occurrenceNotes) {
            merged.occurrenceNotes = { ...list[index].occurrenceNotes, ...op.value.occurrenceNotes };
          }
          list[index] = merged;
        }
      } else {
        list.push({ ...op.value, id: op.id });
      }
    }
  }
  async write(operations) {
    this.apply(operations);
    if (!this.demo) {
      // Keep each group within Firestore's atomic write and rules-access limits.
      for (let i = 0; i < operations.length; i += 10) this.data.pending.push(operations.slice(i, i + 10));
    }
    await this.persist();
    if (!this.demo) {
      try { await this.flush(); }
      catch (error) {
        this.data.syncError = error.message;
        await this.persist();
      }
    }
  }
  async series(collection, field, id) {
    if (this.demo) return this.data[collection].filter(item => item[field] === id);
    const own = this.user.role === 'admin' ? [] : collection === 'events'
      ? [where('targets', 'array-contains', this.user.uid)]
      : [where('childUid', '==', this.user.uid)];
    const documents = await fetchDocuments(collection, [...own, where(field, '==', id)]);
    const byId = new Map(documents.map(item => [item.id, item]));
    for (const group of this.data.pending) for (const op of group) {
      if (op.collection !== collection) continue;
      if (op.delete) byId.delete(op.id);
      else if (byId.has(op.id) || op.value[field] === id) byId.set(op.id, { ...byId.get(op.id), ...op.value, id: op.id });
    }
    return [...byId.values()];
  }
  async flush() {
    if (this.flushing) return this.flushing;
    this.flushing = this.flushPending();
    try { await this.flushing; } finally { this.flushing = null; }
  }
  async flushPending() {
    while (this.data.pending.length && navigator.onLine) {
      const operations = this.data.pending[0];
      if (operations.some(op => op.createOnly)) {
        await runTransaction(db, async transaction => {
          const existing = new Set();
          for (const op of operations) {
            if (op.createOnly && (await transaction.get(doc(db, op.collection, op.id))).exists()) existing.add(op.collection + '/' + op.id);
          }
          for (const op of operations) {
            if (op.createOnly && existing.has(op.collection + '/' + op.id)) continue;
            const ref = doc(db, op.collection, op.id);
            if (op.delete) transaction.delete(ref);
            else transaction.set(ref, op.value, { merge: true });
          }
        });
      } else {
        const batch = writeBatch(db);
        for (const op of operations) {
          const ref = doc(db, op.collection, op.id);
          if (op.delete) batch.delete(ref);
          else {
            const value = { ...op.value };
            if ('done' in value) value.completedAt = value.done ? serverTimestamp() : null;
            batch.set(ref, value, { merge: true });
          }
        }
        await batch.commit();
      }
      this.data.pending.shift();
      delete this.data.syncError;
      await this.persist();
    }
  }
}
