import { escapeHtml } from '../../utils/helpers';
import { ICONS, iconSvg, type IconName } from '../../utils/icons';

export type ToastVariant = 'neutral' | 'success' | 'warning' | 'danger';

export interface ToastOptions {
  durationMs?: number;
  variant?: ToastVariant;
  actionLabel?: string;
  onAction?: () => void;
}

const VIEWPORT_ID = 'ui-toast-viewport';
let activeToastTimer: number | null = null;

export function ensureToastProvider(): HTMLElement {
  let viewport = document.getElementById(VIEWPORT_ID);
  if (!viewport) {
    viewport = document.createElement('div');
    viewport.id = VIEWPORT_ID;
    viewport.className = 'ui-toast-viewport';
    viewport.setAttribute('aria-live', 'polite');
    viewport.setAttribute('aria-atomic', 'true');
    document.body.appendChild(viewport);
  }
  return viewport;
}

function inferVariant(icon: string, explicit?: ToastVariant): ToastVariant {
  if (explicit) return explicit;
  if (icon === '❌' || icon === '🚨' || icon === 'alertCircle' || icon === 'xCircle') return 'danger';
  if (icon === '⚠️' || icon === 'alertTriangle' || icon === 'wifiOff' || icon === '📴') return 'warning';
  if (icon === '✅' || icon === '🎉' || icon === '🏆' || icon === 'checkCircle2' || icon === 'trophy' || icon === 'sparkles') {
    return 'success';
  }
  return 'neutral';
}

function resolveToastIcon(icon: string, variant: ToastVariant): IconName {
  if (icon in ICONS) return icon as IconName;
  const legacyMap: Record<string, IconName> = {
    '✅': 'checkCircle2',
    '🎉': 'sparkles',
    '🏆': 'trophy',
    '⚠️': 'alertTriangle',
    '❌': 'alertCircle',
    '🚨': 'alertCircle',
    '🗑️': 'trash2',
    '✨': 'sparkles',
    '🔊': 'volume2',
    '📋': 'copy',
    '🧪': 'flaskConical',
    '💾': 'save',
    '📤': 'upload',
    '📥': 'download',
    '⬆️': 'upload',
    '⬇️': 'download',
    '☁️': 'cloud',
    '🔌': 'unplug',
    '📴': 'wifiOff',
    '🔥': 'flame',
    '⚡': 'zap',
    '✍️': 'penLine',
    '🎙️': 'mic',
    '⏱️': 'clock',
    '⏰': 'clock',
    '📅': 'calendar',
    '📌': 'bookmark',
    '🔀': 'shuffle',
    '🃏': 'layers',
    '👋': 'user',
    '💪': 'zap'
  };
  if (icon in legacyMap) return legacyMap[icon];
  if (variant === 'danger') return 'alertCircle';
  if (variant === 'warning') return 'alertTriangle';
  if (variant === 'success') return 'checkCircle2';
  return 'info';
}

function getToastIconColorClass(variant: ToastVariant): string {
  switch (variant) {
    case 'success':
      return 'text-emerald-400';
    case 'warning':
      return 'text-amber-400';
    case 'danger':
      return 'text-rose-400';
    default:
      return 'text-indigo-400';
  }
}

export function showToast(msg: string, icon = 'checkCircle2', options: ToastOptions = {}): void {
  const viewport = ensureToastProvider();
  const variant = inferVariant(icon, options.variant);
  const iconName = resolveToastIcon(icon, variant);
  const iconColorCls = getToastIconColorClass(variant);

  // Keep legacy #toast hidden if present in DOM
  const legacyToast = document.getElementById('toast');
  if (legacyToast) {
    legacyToast.classList.add('hidden');
    legacyToast.classList.remove('flex');
  }

  viewport.innerHTML = '';

  const toastEl = document.createElement('div');
  toastEl.id = 'active-toast';
  toastEl.setAttribute('role', variant === 'danger' || variant === 'warning' ? 'alert' : 'status');
  toastEl.className = `ui-toast ui-toast-${variant} animate-fade-in`;

  const bodyHtml = `
    <div class="flex items-center gap-2.5 min-w-0">
      <span aria-hidden="true" class="shrink-0 ${iconColorCls}">${iconSvg(iconName, 'w-4 h-4')}</span>
      <span class="eb-break-safe">${escapeHtml(String(msg ?? ''))}</span>
    </div>
  `;
  toastEl.innerHTML = bodyHtml;

  if (options.actionLabel && typeof options.onAction === 'function') {
    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'ui-btn ui-btn-primary ui-btn-sm shrink-0';
    actionBtn.textContent = options.actionLabel;
    actionBtn.addEventListener('click', () => {
      hideToast();
      options.onAction?.();
    });
    toastEl.appendChild(actionBtn);
  }

  viewport.appendChild(toastEl);

  if (activeToastTimer !== null) clearTimeout(activeToastTimer);
  const duration =
    typeof options.durationMs === 'number'
      ? options.durationMs
      : options.actionLabel
        ? 6000
        : 3000;
  activeToastTimer = window.setTimeout(hideToast, duration);
}

export function hideToast(): void {
  const viewport = document.getElementById(VIEWPORT_ID);
  if (viewport) viewport.innerHTML = '';
  if (activeToastTimer !== null) {
    clearTimeout(activeToastTimer);
    activeToastTimer = null;
  }
}
