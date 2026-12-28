import { escapeHtml } from '../../utils/helpers';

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
  if (icon === '❌' || icon === '🚨') return 'danger';
  if (icon === '⚠️') return 'warning';
  if (icon === '✅' || icon === '🎉' || icon === '🏆') return 'success';
  return 'neutral';
}

export function showToast(msg: string, icon = '✅', options: ToastOptions = {}): void {
  const viewport = ensureToastProvider();
  const variant = inferVariant(icon, options.variant);

  // Also keep legacy #toast hidden if present in DOM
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
      <span aria-hidden="true" class="shrink-0">${escapeHtml(icon)}</span>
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
