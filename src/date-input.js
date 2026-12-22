import { displayDate } from './dates.js';
import { escapeHtml as h } from './ui.js';

export function dateField({ name = '', id = '', value = '', type = 'date', required = false, max = '' }) {
  const format = type === 'month' ? 'YYYY/MM' : 'YYYY/MM/DD';
  return `<span class="date-field">
    <input type="text" class="date-display" inputmode="numeric" placeholder="${format}" maxlength="${format.length}" value="${h(displayDate(value))}" ${required ? 'required' : ''}>
    <span class="date-picker"><span class="date-picker-icon" aria-hidden="true"></span><input type="${type}" ${name ? `name="${h(name)}"` : ''} ${id ? `id="${h(id)}"` : ''} value="${h(value)}" ${max ? `max="${h(max)}"` : ''} ${required ? 'required' : ''} aria-label="${type === 'month' ? '월 선택' : '날짜 선택'}"></span>
  </span>`;
}

function displayInput(input) {
  return input.closest('.date-field').querySelector('.date-display');
}

export function setDateFieldValue(input, value) {
  input.value = value;
  const text = displayInput(input);
  text.value = displayDate(input.value);
  text.setCustomValidity('');
}

export function setDateFieldRequired(input, enabled) {
  const text = displayInput(input);
  input.disabled = text.disabled = !enabled;
  input.required = text.required = enabled;
  if (!enabled) text.setCustomValidity('');
}

export function bindDateFields(container) {
  container.querySelectorAll('.date-field').forEach(field => {
    const text = field.querySelector('.date-display');
    const input = field.querySelector('.date-picker input');
    const month = input.type === 'month';
    const pattern = month ? /^(\d{4})[-/]?(\d{2})$/ : /^(\d{4})[-/]?(\d{2})[-/]?(\d{2})$/;
    const updateNative = () => {
      const match = text.value.trim().match(pattern);
      const value = match ? match.slice(1).join('-') : '';
      input.value = value;
      const valid = (text.value.trim() === '' && !input.required) || (match && input.value === value && input.validity.valid);
      text.setCustomValidity(valid ? '' : `${month ? '조회 월' : '날짜'}을 올바르게 입력해주세요.`);
    };
    const updateDisplay = () => setDateFieldValue(input, input.value);
    text.addEventListener('input', updateNative);
    text.addEventListener('change', () => {
      updateNative();
      if (!text.reportValidity()) return;
      updateDisplay();
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    input.addEventListener('input', updateDisplay);
    input.addEventListener('change', updateDisplay);
    input.addEventListener('click', () => {
      try { input.showPicker?.(); } catch { /* The browser can handle the picker directly. */ }
    });
  });
}
