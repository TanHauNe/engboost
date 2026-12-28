import { escapeAttr, escapeHtml } from '../../utils/helpers';
import { cn, useId } from './cn';

export type ControlSize = 'sm' | 'md' | 'lg';

export interface InputProps {
  id?: string;
  label?: string;
  type?: 'text' | 'email' | 'password' | 'search' | 'time' | 'number';
  value?: string;
  placeholder?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  size?: ControlSize;
  tabularNums?: boolean;
  autocomplete?: string;
  className?: string;
  onInputAttr?: string;
}

export interface SelectOption {
  value: string;
  label: string;
  selected?: boolean;
}

export interface SelectProps {
  id?: string;
  label?: string;
  options: readonly SelectOption[];
  hint?: string;
  error?: string;
  disabled?: boolean;
  size?: ControlSize;
  tabularNums?: boolean;
  ariaLabel?: string;
  className?: string;
  onChangeAttr?: string;
}

function sizeClass(prefix: 'ui-input' | 'ui-select', size: ControlSize): string {
  if (size === 'sm') return `${prefix}-sm`;
  if (size === 'lg') return `${prefix}-lg`;
  return '';
}

/**
 * Accessible Input primitive linking `label`, `hint`, and `error` with `useId()`
 * (`htmlFor`, `aria-invalid`, `aria-describedby`). Matches Button locked heights.
 */
export function Input(props: InputProps): string {
  const {
    id = useId('input'),
    label,
    type = 'text',
    value = '',
    placeholder = '',
    hint,
    error,
    required = false,
    disabled = false,
    size = 'md',
    tabularNums = false,
    autocomplete,
    className,
    onInputAttr
  } = props;

  const hintId = hint ? `${id}-hint` : '';
  const errorId = error ? `${id}-error` : '';
  const describedBy = [errorId, hintId].filter(Boolean).join(' ');

  const attrs: string[] = [
    `id="${escapeAttr(id)}"`,
    `type="${type}"`,
    `class="${escapeAttr(cn('ui-input', sizeClass('ui-input', size), tabularNums && 'num', className))}"`
  ];
  if (value) attrs.push(`value="${escapeAttr(value)}"`);
  if (placeholder) attrs.push(`placeholder="${escapeAttr(placeholder)}"`);
  if (required) attrs.push('required');
  if (disabled) attrs.push('disabled');
  if (autocomplete) attrs.push(`autocomplete="${escapeAttr(autocomplete)}"`);
  if (error) attrs.push('aria-invalid="true"');
  if (describedBy) attrs.push(`aria-describedby="${escapeAttr(describedBy)}"`);
  if (onInputAttr) attrs.push(`oninput="${onInputAttr}"`);

  return `
    <div class="ui-field">
      ${label ? `<label for="${escapeAttr(id)}" class="ui-label">${escapeHtml(label)}${required ? ' <span class="text-rose-500" aria-hidden="true">*</span>' : ''}</label>` : ''}
      <input ${attrs.join(' ')} />
      ${error ? `<p id="${escapeAttr(errorId)}" role="alert" class="ui-error-text">${escapeHtml(error)}</p>` : ''}
      ${hint ? `<p id="${escapeAttr(hintId)}" class="ui-hint">${escapeHtml(hint)}</p>` : ''}
    </div>
  `;
}

/**
 * Accessible Select primitive matching Button locked heights and `useId()` field bindings.
 */
export function Select(props: SelectProps): string {
  const {
    id = useId('select'),
    label,
    options,
    hint,
    error,
    disabled = false,
    size = 'md',
    tabularNums = false,
    ariaLabel,
    className,
    onChangeAttr
  } = props;

  const hintId = hint ? `${id}-hint` : '';
  const errorId = error ? `${id}-error` : '';
  const describedBy = [errorId, hintId].filter(Boolean).join(' ');

  const attrs: string[] = [
    `id="${escapeAttr(id)}"`,
    `class="${escapeAttr(cn('ui-select', sizeClass('ui-select', size), tabularNums && 'num', className))}"`
  ];
  if (disabled) attrs.push('disabled');
  if (ariaLabel && !label) attrs.push(`aria-label="${escapeAttr(ariaLabel)}"`);
  if (error) attrs.push('aria-invalid="true"');
  if (describedBy) attrs.push(`aria-describedby="${escapeAttr(describedBy)}"`);
  if (onChangeAttr) attrs.push(`onchange="${onChangeAttr}"`);

  const optionsHtml = options
    .map(
      (opt) =>
        `<option value="${escapeAttr(opt.value)}"${opt.selected ? ' selected' : ''}>${escapeHtml(opt.label)}</option>`
    )
    .join('');

  return `
    <div class="ui-field">
      ${label ? `<label for="${escapeAttr(id)}" class="ui-label">${escapeHtml(label)}</label>` : ''}
      <select ${attrs.join(' ')}>${optionsHtml}</select>
      ${error ? `<p id="${escapeAttr(errorId)}" role="alert" class="ui-error-text">${escapeHtml(error)}</p>` : ''}
      ${hint ? `<p id="${escapeAttr(hintId)}" class="ui-hint">${escapeHtml(hint)}</p>` : ''}
    </div>
  `;
}

/**
 * Imperatively attach/clear field error state with synchronized `aria-invalid` & `aria-describedby`.
 */
export function setFieldError(inputEl: HTMLElement | null, message: string | null): void {
  if (!inputEl || !inputEl.id) return;
  const errorId = `${inputEl.id}-error`;
  let errEl = document.getElementById(errorId);

  if (!message) {
    inputEl.removeAttribute('aria-invalid');
    if (errEl) {
      errEl.textContent = '';
      errEl.classList.add('hidden');
    }
    return;
  }

  inputEl.setAttribute('aria-invalid', 'true');
  if (!errEl) {
    errEl = document.createElement('p');
    errEl.id = errorId;
    errEl.setAttribute('role', 'alert');
    errEl.className = 'ui-error-text mt-1';
    inputEl.insertAdjacentElement('afterend', errEl);
  }
  errEl.textContent = message;
  errEl.classList.remove('hidden');

  const existingDesc = inputEl.getAttribute('aria-describedby') || '';
  if (!existingDesc.split(/\s+/).includes(errorId)) {
    inputEl.setAttribute('aria-describedby', [existingDesc, errorId].filter(Boolean).join(' '));
  }
}
