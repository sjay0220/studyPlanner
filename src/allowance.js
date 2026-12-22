import { todayKey, parseDate, dateKey, displayDate } from './dates.js';
import { dateField } from './date-input.js';
import { newId } from './store.js';
import { escapeHtml } from './ui.js';

const categories = { income: ['용돈', '기타'], expense: ['간식', '장난감', '헌금', '기타'] };
const won = amount => amount.toLocaleString('ko-KR') + '원';
const tableWon = amount => `${amount.toLocaleString('ko-KR')}<span class="allowance-unit">원</span>`;
function availableCategories(type, existing) {
  if (!Object.hasOwn(categories, type)) return [];
  const choices = categories[type];
  return existing?.type === type && existing.category && !choices.includes(existing.category)
    ? [...choices, existing.category] : choices;
}
const options = (type, existing) => availableCategories(type, existing).map(category =>
  `<option value="${escapeHtml(category)}" ${category === existing?.category ? 'selected' : ''}>${escapeHtml(category)}</option>`).join('');

export class Allowance {
  constructor(store) {
    this.store = store;
    this.month = todayKey().slice(0, 7);
    this.editId = null;
  }

  ownEntries() {
    return this.store.data.allowances.filter(entry => entry.childUid === this.store.user.uid);
  }

  render(selected) {
    const admin = this.store.user.role === 'admin';
    const uid = admin ? selected : this.store.user.uid;
    const entries = this.store.data.allowances.filter(entry => entry.childUid === uid)
      .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0) || a.id.localeCompare(b.id));
    let balance = 0;
    const monthly = entries.map(entry => {
      balance += entry.type === 'income' ? entry.amount : -entry.amount;
      return { ...entry, balance };
    }).filter(entry => entry.date.startsWith(this.month + '-')).reverse();
    const income = monthly.filter(entry => entry.type === 'income').reduce((sum, entry) => sum + entry.amount, 0);
    const expense = monthly.filter(entry => entry.type === 'expense').reduce((sum, entry) => sum + entry.amount, 0);
    const child = this.store.data.users.find(user => user.uid === uid);
    const editing = admin ? null : this.ownEntries().find(entry => entry.id === this.editId);
    const type = editing?.type || 'income';
    return `<div class="panel-title"><h1>용돈기입장</h1><p class="muted">${admin ? escapeHtml(child?.name) + '의 용돈 기록' : '내 수입과 지출을 기록해요.'}</p></div>
      <div class="allowance-summary">
        <section class="card allowance-balance"><small>현재 잔액</small><strong>${won(balance)}</strong></section>
        <section class="card"><small>선택 월 수입</small><strong class="allowance-income">${won(income)}</strong></section>
        <section class="card"><small>선택 월 지출</small><strong class="allowance-expense">${won(expense)}</strong></section>
      </div>
      <div class="allowance-layout">
      ${admin ? '' : `<section class="card" id="allowanceEditor"><h2 id="allowanceEditorHeading" tabindex="-1">${editing ? '기록 수정' : '새 기록'}</h2>
        <form id="allowanceForm" class="add-form${editing ? ' is-editing' : ''}">
          <label>날짜${dateField({ name: 'date', value: editing?.date || todayKey(), required: true })}</label>
          <label>구분<select id="allowanceType" name="type"><option value="income" ${type === 'income' ? 'selected' : ''}>수입</option><option value="expense" ${type === 'expense' ? 'selected' : ''}>지출</option></select></label>
          <label>항목<select id="allowanceCategory" name="category">${options(type, editing)}</select></label>
          <label>금액 (원)<input name="amount" type="number" inputmode="numeric" min="1" max="1000000000" step="1" required value="${editing?.amount ?? ''}" placeholder="0"></label>
          <label class="allowance-comment-field">비고<textarea name="comment" rows="2" maxlength="1000" placeholder="예: 친구 선물 구입">${escapeHtml(editing?.comment)}</textarea></label>
          <footer>${editing ? `<button type="button" class="text-btn allowance-form-action" id="cancelAllowanceEdit">취소</button><button type="submit" class="primary">수정</button><button type="button" class="text-btn danger allowance-form-action" data-delete-allowance="${escapeHtml(editing.id)}">삭제</button>` : '<button class="primary">기록하기</button>'}</footer>
        </form></section>`}
      <section class="card"><div class="card-head"><h2>거래 내역</h2><label class="allowance-month">조회 월 ${dateField({ id: 'allowanceMonth', type: 'month', value: this.month, required: true })}</label></div>
        <p class="allowance-unit-note">단위: 원</p>
        <div class="allowance-table-wrap"><table class="allowance-table">
          <colgroup><col class="allowance-col-date"><col class="allowance-col-category"><col class="allowance-col-comment"><col class="allowance-col-amount"><col class="allowance-col-balance"></colgroup>
          <thead><tr><th scope="col">날짜</th><th scope="col">항목</th><th scope="col">비고</th><th scope="col">금액</th><th scope="col">잔고</th></tr></thead>
          <tbody>${monthly.length ? monthly.map(entry => `<tr${admin ? '' : ` data-edit-allowance="${escapeHtml(entry.id)}"${editing?.id === entry.id ? ' class="is-selected" aria-current="true"' : ''}`}>
            <td class="allowance-date"><time datetime="${escapeHtml(entry.date)}" title="${escapeHtml(displayDate(entry.date))}"><span class="allowance-date-year">${escapeHtml(displayDate(entry.date.slice(0, 5)))}</span>${escapeHtml(displayDate(entry.date.slice(5)))}</time></td>
            <td>${admin ? '' : `<button type="button" class="allowance-select" aria-label="${escapeHtml(displayDate(entry.date))} ${escapeHtml(entry.category)} ${won(entry.amount)} 기록 선택">`}${escapeHtml(entry.category)} <span class="allowance-kind ${entry.type === 'income' ? 'allowance-income' : 'allowance-expense'}">${entry.type === 'income' ? '수입' : '지출'}</span>${admin ? '' : '</button>'}</td>
            <td class="allowance-comment">${escapeHtml(entry.comment) || '—'}</td>
            <td class="allowance-money ${entry.type === 'income' ? 'allowance-income' : 'allowance-expense'}">${entry.type === 'income' ? '+' : '-'}${tableWon(entry.amount)}</td>
            <td class="allowance-money ${entry.balance < 0 ? 'allowance-expense' : ''}">${tableWon(entry.balance)}</td></tr>`).join('') : '<tr><td colspan="5" class="empty">이 달의 용돈 기록이 없습니다.</td></tr>'}</tbody>
        </table></div>
      </section></div>`;
  }

  changeType(type) {
    const editing = this.ownEntries().find(entry => entry.id === this.editId);
    document.getElementById('allowanceCategory').innerHTML = options(type, editing);
  }

  edit(id) {
    if (this.store.user.role !== 'child' || !this.ownEntries().some(entry => entry.id === id)) return false;
    this.editId = id;
    return true;
  }

  async save(fields) {
    if (this.store.user.role !== 'child') throw new Error('본인의 용돈 기록만 작성할 수 있습니다.');
    const date = fields.get('date');
    const type = fields.get('type');
    const category = fields.get('category');
    const amount = Number(fields.get('amount'));
    const comment = fields.get('comment').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parseDate(date).getTime()) || dateKey(parseDate(date)) !== date) throw new Error('날짜를 확인해주세요.');
    const editing = this.ownEntries().find(entry => entry.id === this.editId);
    if (this.editId && !editing) throw new Error('수정할 기록이 없습니다.');
    if (!availableCategories(type, editing).includes(category) || category.length > 200) throw new Error('항목을 확인해주세요.');
    if (!Number.isInteger(amount) || amount < 1 || amount > 1000000000) throw new Error('금액을 1원 이상 입력해주세요.');
    if (comment.length > 1000) throw new Error('비고는 1,000자까지 입력할 수 있습니다.');
    const value = { childUid: this.store.user.uid, date, type, category, amount, comment };
    if (!this.editId) value.createdAt = Date.now();
    await this.store.write([{ collection: 'allowances', id: this.editId || newId(), value }]);
    this.editId = null;
    this.month = date.slice(0, 7);
  }

  async remove(id) {
    if (this.store.user.role !== 'child' || !this.ownEntries().some(entry => entry.id === id)) throw new Error('본인의 용돈 기록만 삭제할 수 있습니다.');
    await this.store.write([{ collection: 'allowances', id, delete: true }]);
    if (this.editId === id) this.editId = null;
  }
}
