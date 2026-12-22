export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
export const tabs = [
  ['today', '⌂', '오늘'], ['calendar', '▦', '캘린더'], ['study', '✓', '공부'],
  ['progress', '▥', '진행상황'], ['allowance', '₩', '용돈기입장'], ['messages', '✉', '메시지']
];
export function navigation(active, isAdmin, mobile = false) {
  const entries = isAdmin ? [...tabs, ['members', '♙', '회원']] : tabs;
  return entries.map(([id, icon, label]) => `<button type="button" data-tab="${id}" class="${active === id ? 'active' : ''}" ${active === id ? 'aria-current="page"' : ''}><span class="nav-icon">${icon}</span>${label}</button>`).join('');
}
export function shell(user, active, content, family, selected, status, demo) {
  const admin = user.role === 'admin';
  const privateTab = ['messages', 'allowance'].includes(active);
  const showPicker = active !== 'members' && (!privateTab || admin);
  const picker = showPicker ? `<label class="child-picker">${privateTab ? '아이 선택' : '가족 선택'} <select id="childPicker">${family.map(member => `<option value="${escapeHtml(member.uid)}" ${member.uid === selected ? 'selected' : ''}>${escapeHtml(member.name)}${member.uid === user.uid ? ' (나)' : ''}</option>`).join('')}</select></label>` : '';
  return `<div class="app">
    <aside class="sidebar">
      <div class="brand"><span class="brand-icon">📖</span><div><strong>Study Planner</strong><small>우리 가족 공부 다이어리</small></div></div>
      <nav class="nav" aria-label="메뉴">${navigation(active, admin)}</nav>
      <div class="profile"><span class="avatar">🌱</span><div><strong>${escapeHtml(user.name)}</strong><small>${admin ? '부모 관리자' : '내 공부 다이어리'}</small></div></div>
    </aside>
    <main class="main">
      <header class="topbar"><div class="page-brand"><span class="mobile-brand"><span class="brand-icon">📖</span>Study Planner</span><span class="crumb">Study Planner / ${active === 'members' ? '회원' : tabs.find(tab => tab[0] === active)?.[2]}</span>${picker}</div>
      <div><div class="top-actions"><button class="refresh-btn" id="refresh">↻ 새로고침</button><button class="refresh-btn" id="logout">로그아웃</button></div><div class="status-line">${escapeHtml(status)}</div></div></header>
      ${demo ? '<p class="demo-notice">샘플 데이터 체험 모드</p>' : ''}
      ${showPicker && !admin && selected !== user.uid ? '<p class="demo-notice">다른 가족 기록 · 조회 전용</p>' : ''}
      <section id="page">${content}</section>
    </main><nav class="mobile-nav" aria-label="하단 메뉴">${navigation(active, admin, true)}</nav>
    </div>`;
}
export function loginScreen(configured, rememberedEmail = '', keepSignedIn = false) {
  return `<main class="login-layout"><section class="card login-card">
    <div class="brand"><span class="brand-icon">📖</span><div><strong>Study Planner</strong><small>우리 가족 공부 다이어리</small></div></div>
    <h1>로그인</h1>
    ${configured ? `<form id="loginForm" class="add-form">
      <label>이메일<input type="email" name="email" value="${escapeHtml(rememberedEmail)}" autocomplete="username" required></label>
      <label>비밀번호<input type="password" name="password" autocomplete="current-password" required></label>
      <label class="inline"><input type="checkbox" name="keepSignedIn" ${keepSignedIn ? 'checked' : ''}> 로그인 상태 유지</label>
      <button class="primary">로그인</button>
    </form>` : '<p class="muted">Firebase 연결 설정이 필요합니다. README.md의 설정 방법을 참고해주세요.</p>'}
    <p id="loginError" class="error-text" role="alert"></p>
    <div class="demo-options"><p>샘플 데이터로 체험하기</p><button class="text-btn" data-demo="admin">부모 화면</button><button class="text-btn" data-demo="child">아이 화면</button></div>
  </section></main>`;
}
export function membersView(members) {
  return `<div class="panel-title"><h1>회원 관리</h1><p class="muted">Firebase Authentication에서 생성한 아이 계정을 등록해주세요.</p></div>
    <div class="grid"><section class="card"><h2>아이 회원 등록</h2><form id="memberForm" class="add-form">
    <label>인증 계정 UID<input name="uid" required maxlength="128" pattern="[^/]+" autocomplete="off"></label>
    <label>표시 이름<input name="name" required maxlength="60"></label>
    <button class="primary">등록하기</button></form></section>
    <section class="card"><h2>회원 목록</h2><div class="member-list">${members.map(member => `<div class="member-row"><div><strong>${escapeHtml(member.name)}</strong><small>${member.role === 'admin' ? '부모 관리자' : '아이'} · ${member.active ? '이용 중' : '이용 중지'}</small></div>${member.role === 'child' ? `<button class="text-btn" data-member="${escapeHtml(member.uid)}" data-active="${!member.active}">${member.active ? '이용 중지' : '다시 활성화'}</button>` : ''}</div>`).join('')}</div></section></div>`;
}
