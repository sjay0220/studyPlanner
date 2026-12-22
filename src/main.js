import './style.css';
import { configured, login, logout, observeLogin, profile, registerChild, setMemberActive } from './firebase.js';
import { Store, sampleData } from './store.js';
import { Planner } from './planner.js';
import { Messages } from './messages.js';
import { Allowance } from './allowance.js';
import { loginScreen, shell, membersView } from './ui.js';
import { todayKey } from './dates.js';
import { bindDateFields } from './date-input.js';

const root = document.getElementById('app');
let store, planner, messages, allowance, tab = 'today', selected, messageSelected, allowanceSelected, busy = false;
let session = 0;
const loginEmailKey = 'study-planner-last-login-email';
const keepSignedInKey = 'study-planner-keep-signed-in';
let rememberedEmail = '';
let keepSignedIn = false;
try {
  rememberedEmail = localStorage.getItem(loginEmailKey) || '';
  keepSignedIn = localStorage.getItem(keepSignedInKey) === 'true';
} catch {
  // 로그인은 브라우저의 저장소 접근 설정과 관계없이 이용할 수 있다.
}
function rememberEmail(email) {
  rememberedEmail = email;
  try {
    localStorage.setItem(loginEmailKey, email);
  } catch {
    // 현재 실행 중에는 입력한 이메일을 메모리에 유지한다.
  }
}
const report = error => {
  const status = document.querySelector('.status-line') || document.querySelector('#loginError');
  if (status) status.textContent = error.message || String(error);
};
function showLogin() {
  root.innerHTML = loginScreen(configured, rememberedEmail, keepSignedIn);
  document.querySelector('#loginForm input[name="email"]')?.addEventListener('input', event => {
    rememberEmail(event.target.value);
  });
  document.querySelector('#loginForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    form.querySelector('button').disabled = true;
    rememberEmail(data.get('email').trim());
    keepSignedIn = data.has('keepSignedIn');
    try {
      localStorage.setItem(keepSignedInKey, String(keepSignedIn));
    } catch {
      // 저장이 제한되더라도 현재 로그인에서 선택한 유지 방식은 적용한다.
    }
    try { await login(rememberedEmail, data.get('password'), keepSignedIn); }
    catch (error) { report(error); form.querySelector('button').disabled = false; }
  });
  root.querySelectorAll('[data-demo]').forEach(button => button.onclick = () => {
    const user = sampleData().users.find(item => item.role === button.dataset.demo);
    start(user, true).catch(error => { showLogin(); report(error); });
  });
}
async function start(user, demo) {
  const token = ++session;
  root.innerHTML = '<main class="login-layout"><p>데이터를 불러오는 중입니다…</p></main>';
  const next = new Store(user, demo);
  await next.initialize();
  if (token !== session) return;
  store = next;
  tab = 'today';
  const children = store.data.users.filter(item => item.role === 'child' && item.active);
  selected = user.role === 'admin' ? children[0]?.uid || '' : user.uid;
  messageSelected = children[0]?.uid || '';
  allowanceSelected = children[0]?.uid || '';
  planner = new Planner(store, selected, render);
  messages = new Messages(store);
  allowance = new Allowance(store);
  render();
}
function render() {
  if (!store) return;
  planner.calendar?.destroy();
  const children = store.data.users.filter(item => item.role === 'child' && item.active);
  const admin = store.user.role === 'admin';
  const family = store.data.users.filter(item => item.active && (admin || item.role === 'child'));
  if (!family.some(item => item.uid === selected)) selected = admin ? children[0]?.uid || store.user.uid : store.user.uid;
  if (!children.some(item => item.uid === messageSelected)) messageSelected = children[0]?.uid || '';
  if (!children.some(item => item.uid === allowanceSelected)) allowanceSelected = children[0]?.uid || '';
  planner.selected = selected;
  const privateTab = ['messages', 'allowance'].includes(tab);
  const viewSelected = privateTab ? (admin ? (tab === 'messages' ? messageSelected : allowanceSelected) : store.user.uid) : selected;
  const status = store.demo ? '로컬 샘플 데이터' : store.data.pending.length ? '저장 대기 중 · ' + store.data.pending.length + '개 작업' + (store.data.syncError ? ' (재시도 필요)' : '') : '마지막 동기화 ' + new Date(store.data.syncedAt).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul' });
  let content;
  if (tab === 'members' && admin) content = membersView(store.data.users);
  else if (!viewSelected) content = '<section class="card"><h2>아이 회원을 등록해주세요.</h2><button class="primary" data-tab="members">회원 관리</button></section>';
  else if (tab === 'messages') content = messages.render(admin ? messageSelected : store.user.uid);
  else if (tab === 'allowance') content = allowance.render(viewSelected);
  else content = planner.render(tab);
  root.innerHTML = shell(store.user, tab, content, privateTab ? children : family, viewSelected, status, store.demo);
  bindDateFields(root);
  if (store.data.conversations.some(conversation => messages.unread(conversation))) {
    root.querySelectorAll('[data-tab="messages"]').forEach(button => {
      const badge = document.createElement('span');
      badge.className = 'new'; badge.textContent = 'New'; button.append(badge);
    });
  }
  if (tab === 'calendar') planner.mountCalendar();
}
async function action(callback) {
  if (busy) return;
  busy = true;
  try { await callback(); render(); }
  catch (error) { report(error); }
  finally { busy = false; }
}
root.addEventListener('click', event => {
  if (!store) return;
  const allowanceRow = event.target.closest('tr[data-edit-allowance]');
  if (allowanceRow && tab === 'allowance') {
    if (!busy && allowance.edit(allowanceRow.dataset.editAllowance)) {
      render();
      document.getElementById('allowanceEditorHeading')?.focus({ preventScroll: true });
      document.getElementById('allowanceEditor')?.scrollIntoView({ block: 'start' });
    }
    return;
  }
  const button = event.target.closest('button');
  if (!button) return;
  const { dataset, id } = button;
  if (dataset.tab) {
    tab = dataset.tab;
    if (tab === 'members' && store.user.role !== 'admin') tab = 'today';
    render();
    if (tab === 'messages') messages.markRead(messageSelected).then(() => { if (store && tab === 'messages' && !busy) render(); }).catch(report);
  } else if (id === 'logout') {
    action(async () => {
      ++session;
      const demo = store.demo;
      await store.clear();
      store = null;
      planner.calendar?.destroy();
      if (!demo) await logout();
      showLogin();
    });
  } else if (id === 'refresh') {
    action(async () => {
      try {
        await store.sync(tab === 'today' ? todayKey() : planner.date);
        if (tab === 'messages') await messages.markRead(messageSelected);
      } catch (error) {
        if (error.code === 'permission-denied' || error.message.includes('활성 회원')) {
          await store.clear();
          store = null;
          await logout();
          showLogin();
        }
        throw error;
      }
    });
  } else if (dataset.day) {
    planner.date = dataset.day;
    tab = 'study'; render();
  } else if (dataset.period) {
    planner.period = dataset.period; render();
  } else if (dataset.member && store.user.role === 'admin') {
    action(async () => {
      const active = dataset.active === 'true';
      if (!active && !confirm('이 회원의 앱 이용을 중지할까요?')) return;
      if (!store.demo) await setMemberActive(dataset.member, active);
      store.data.users.find(item => item.uid === dataset.member).active = active;
      if (!active && selected === dataset.member) selected = store.data.users.find(item => item.role === 'child' && item.active)?.uid || '';
      await store.persist();
    });
  } else if ('addTask' in dataset) planner.editor('task');
  else if ('addEvent' in dataset) planner.editor('event');
  else if (dataset.editTask) planner.editor('task', store.data.studyTasks.find(item => item.id === dataset.editTask));
  else if (dataset.editEvent) planner.editor('event', store.data.events.find(item => item.id === dataset.editEvent));
  else if (id === 'olderMessages') action(() => messages.older(messageSelected));
  else if (id === 'cancelAllowanceEdit' && !busy) { allowance.editId = null; render(); }
  else if (dataset.deleteAllowance && tab === 'allowance' && !busy && confirm('이 용돈 기록을 삭제할까요?')) action(() => allowance.remove(dataset.deleteAllowance));
});
root.addEventListener('change', event => {
  if (!store) return;
  const input = event.target;
  if (input.id === 'childPicker') {
    const member = store.data.users.find(item => item.uid === input.value && item.active);
    if (!member || (store.user.role !== 'admin' && member.role !== 'child')) return;
    if (tab === 'messages') {
      if (store.user.role !== 'admin' || member.role !== 'child') return;
      messageSelected = member.uid;
    } else if (tab === 'allowance') {
      if (store.user.role !== 'admin' || member.role !== 'child') return;
      allowanceSelected = member.uid;
    } else selected = member.uid;
    render();
    if (tab === 'messages') messages.markRead(messageSelected).then(() => { if (!busy) render(); }).catch(report);
  }
  else if (input.id === 'studyDate') { if (input.value) { planner.date = input.value; render(); } }
  else if (input.id === 'eventFilter') { planner.filter = input.value; render(); }
  else if (input.id === 'allowanceMonth') { if (input.value) { allowance.month = input.value; allowance.editId = null; } render(); }
  else if (input.id === 'allowanceType') allowance.changeType(input.value);
  else if (input.dataset.done) action(() => planner.updateTask(input.dataset.done, { done: input.checked }));
  else if (input.dataset.note) {
    const task = store.data.studyTasks.find(item => item.id === input.dataset.note);
    if (task.note !== input.value) planner.updateTask(task.id, { note: input.value }).catch(report);
  }
  else if (input.dataset.eventNote) {
    planner.updateEventNote(input.dataset.eventNote, input.dataset.memberUid, input.value).catch(report);
  }
});
root.addEventListener('submit', event => {
  if (!store) return;
  const form = event.target;
  if (form.id === 'memberForm') {
    event.preventDefault();
    const fields = new FormData(form);
    action(async () => {
      const uid = fields.get('uid').trim(), name = fields.get('name').trim();
      if (!uid || !name || store.data.users.some(user => user.uid === uid)) throw new Error('회원 정보를 확인해주세요.');
      if (!store.demo) await registerChild(uid, name);
      store.data.users.push({ uid, name, role: 'child', active: true });
      selected ||= uid;
      await store.persist();
    });
  } else if (form.id === 'messageForm') {
    event.preventDefault();
    const body = new FormData(form).get('body').trim();
    if (body) action(() => messages.send(messageSelected, body));
  } else if (form.id === 'allowanceForm') {
    event.preventDefault();
    const fields = new FormData(form);
    action(() => allowance.save(fields));
  }
});
window.addEventListener('online', () => {
  if (store && !store.demo) action(() => store.flush());
});
if (!configured) showLogin();
else {
  root.innerHTML = '<main class="login-layout"><p>로그인 상태를 확인하는 중입니다…</p></main>';
  observeLogin(async account => {
  if (account) {
    if (account.email) rememberEmail(account.email);
    try { await start(await profile(account.uid), false); }
    catch (error) { await logout(); showLogin(); report(error); }
  } else if (!store?.demo) {
    ++session;
    const previous = store;
    store = null;
    planner?.calendar?.destroy();
    showLogin();
    if (previous) await previous.clear().catch(report);
  }
  });
}
