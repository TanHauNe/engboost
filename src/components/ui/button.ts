import { escapeAttr, escapeHtml } from '../../utils/helpers';
import { iconSvg, type IconName } from '../../utils/icons';
import { cn } from './cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'accent' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps {
  label?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  type?: 'button' | 'submit' | 'reset';
  loading?: boolean;
  loadingText?: string;
  disabled?: boolean;
  icon?: IconName;
  iconRight?: IconName;
  id?: string;
  ariaLabel?: string;
  ariaPressed?: boolean;
  title?: string;
  className?: string;
  onClickAttr?: string;
  dataAttrs?: Record<string, string>;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'ui-btn-primary',
  secondary: 'ui-btn-secondary',
  ghost: 'ui-btn-ghost',
  accent: 'ui-btn-accent',
  danger: 'ui-btn-danger'
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'ui-btn-sm',
  md: 'ui-btn-md',
  lg: 'ui-btn-lg',
  icon: 'ui-btn-icon'
};

export function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string): string {
  return cn('ui-btn eb-btn-touch', VARIANT_CLASSES[variant], SIZE_CLASSES[size], className);
}

/**
 * Render an accessible Button HTML string (defaults to `type="button"`, auto-locks when `loading`).
 */
export function Button(props: ButtonProps): string {
  const {
    label = '',
    variant = 'primary',
    size = 'md',
    type = 'button',
    loading = false,
    loadingText = 'Đang xử lý...',
    disabled = false,
    icon,
    iconRight,
    id,
    ariaLabel,
    ariaPressed,
    title,
    className,
    onClickAttr,
    dataAttrs
  } = props;

  const isDisabled = disabled || loading;
  const attrs: string[] = [
    `type="${type}"`,
    `class="${escapeAttr(buttonClasses(variant, size, className))}"`
  ];
  if (id) attrs.push(`id="${escapeAttr(id)}"`);
  if (isDisabled) attrs.push('disabled');
  if (loading) attrs.push('aria-busy="true"');
  if (ariaLabel) attrs.push(`aria-label="${escapeAttr(ariaLabel)}"`);
  if (typeof ariaPressed === 'boolean') attrs.push(`aria-pressed="${String(ariaPressed)}"`);
  if (title) attrs.push(`title="${escapeAttr(title)}"`);
  if (onClickAttr) attrs.push(`onclick="${onClickAttr}"`);
  if (dataAttrs) {
    for (const [k, v] of Object.entries(dataAttrs)) {
      attrs.push(`data-${escapeAttr(k)}="${escapeAttr(v)}"`);
    }
  }

  const content = loading
    ? `<span class="eb-spinner" aria-hidden="true"></span><span>${escapeHtml(loadingText)}</span>`
    : `${icon ? iconSvg(icon, 'w-4 h-4 shrink-0') : ''}${label ? `<span>${escapeHtml(label)}</span>` : ''}${iconRight ? iconSvg(iconRight, 'w-4 h-4 shrink-0') : ''}`;

  return `<button ${attrs.join(' ')}>${content}</button>`;
}

/**
 * Imperatively toggle button loading state & prevent double-submit.
 */
export function setButtonLoading(
  btn: HTMLButtonElement | null,
  loading: boolean,
  loadingText = 'Đang xử lý...'
): void {
  if (!btn) return;
  if (loading) {
    if (!btn.dataset.origHtml) btn.dataset.origHtml = btn.innerHTML;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.innerHTML = `<span class="eb-spinner" aria-hidden="true"></span><span>${escapeHtml(loadingText)}</span>`;
  } else {
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    if (btn.dataset.origHtml) {
      btn.innerHTML = btn.dataset.origHtml;
      delete btn.dataset.origHtml;
    }
  }
}
