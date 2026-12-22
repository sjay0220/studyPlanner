import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db, fetchDocuments } from './firebase.js';
import { orderBy, limit, startAfter, Timestamp } from 'firebase/firestore';
import { escapeHtml as h } from './ui.js';
import { newId } from './store.js';
import { displayTimestamp } from './dates.js';

const millis = value => typeof value === 'number' ? value : value?.seconds * 1000 + value?.nanoseconds / 1000000 || 0;
export class Messages {
  constructor(store) { this.store = store; }
  conversation(selected) {
    const user = this.store.user;
    return this.store.data.conversations.find(item => item.participants.includes(user.uid) && (user.role === 'child' || item.participants.includes(selected)));
  }
  unread(conversation) {
    const uid = this.store.user.uid;
    return conversation.participants.includes(uid) && millis(conversation.latest?.[uid]) > millis(conversation.seen?.[uid]);
  }
  render(selected) {
    const conversation = this.conversation(selected);
    const messages = this.store.data.messages[conversation?.id] || [];
    return `<div class="panel-title"><h1>메시지</h1><p class="muted">가족과 나누는 이야기</p></div><section class="card"><div class="card-head"><h2>${this.store.user.role === 'admin' ? h(this.store.data.users.find(user => user.uid === selected)?.name || '아이') : '부모님'}</h2>${messages.length >= 50 ? '<button id="olderMessages" class="text-btn">이전 메시지</button>' : ''}</div><div class="chat">${messages.map(message => `<div class="bubble ${message.senderUid === this.store.user.uid ? 'mine' : ''}">${h(message.body)}<small>${displayTimestamp(millis(message.sentAt))}</small></div>`).join('') || '<p class="empty">아직 메시지가 없어요.</p>'}</div><form id="messageForm" class="compose"><input name="body" required maxlength="2000" placeholder="메시지를 입력하세요" aria-label="메시지"><button class="primary">보내기</button></form></section>`;
  }
  async send(selected, body) {
    const user = this.store.user;
    let conversation = this.conversation(selected);
    if (!conversation) {
      const parent = user.role === 'admin' ? user.uid : user.parentUid || this.store.data.users.find(member => member.role === 'admin')?.uid;
      const child = user.role === 'child' ? user.uid : selected;
      if (!parent || !child) throw new Error('부모가 먼저 대화를 시작해주세요.');
      conversation = { id: parent + '_' + child, parentUid: parent, childUid: child, participants: [parent, child], latest: {}, seen: {} };
    }
    const recipient = conversation.participants.find(uid => uid !== user.uid);
    const id = newId();
    const message = { id, body, senderUid: user.uid, sentAt: Date.now() };
    if (!this.store.demo) {
      const ref = doc(db, 'conversations', conversation.id);
      const messageRef = doc(db, 'conversations', conversation.id, 'messages', id);
      await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(ref);
        const current = snapshot.exists() ? snapshot.data() : conversation;
        transaction.set(messageRef, { body, senderUid: user.uid, sentAt: serverTimestamp() });
        const { id: ignored, ...data } = current;
        transaction.set(ref, { ...data, latest: { ...data.latest, [recipient]: serverTimestamp() }, lastMessageId: id });
      });
    }
    conversation.latest[recipient] = message.sentAt;
    if (!this.store.data.conversations.some(item => item.id === conversation.id)) this.store.data.conversations.push(conversation);
    (this.store.data.messages[conversation.id] ||= []).push(message);
    await this.store.persist();
  }
  async markRead(selected) {
    const conversation = this.conversation(selected);
    if (!conversation || !this.unread(conversation)) return;
    const uid = this.store.user.uid;
    const received = (this.store.data.messages[conversation.id] || []).filter(message => message.senderUid !== uid);
    const latest = received.at(-1)?.sentAt;
    if (!latest || millis(latest) <= millis(conversation.seen?.[uid])) return;
    if (!this.store.demo) {
      const ref = doc(db, 'conversations', conversation.id);
      const timestamp = new Timestamp(latest.seconds, latest.nanoseconds);
      await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(ref);
        if (millis(snapshot.data().seen?.[uid]) < millis(latest)) transaction.update(ref, { ['seen.' + uid]: timestamp });
      });
    }
    (conversation.seen ||= {})[uid] = latest;
    await this.store.persist();
  }
  async older(selected) {
    if (this.store.demo) return;
    const conversation = this.conversation(selected);
    const messages = this.store.data.messages[conversation.id];
    const oldest = messages[0]?.sentAt;
    if (!oldest?.seconds) return;
    const page = await fetchDocuments('conversations/' + conversation.id + '/messages', [
      orderBy('sentAt', 'desc'), startAfter(new Timestamp(oldest.seconds, oldest.nanoseconds)), limit(50)
    ]);
    messages.unshift(...page.reverse());
    await this.store.persist();
  }
}
