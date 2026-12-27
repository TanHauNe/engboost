/**
 * Shared UI primitives: accessible Toast notifications (with optional action/retry)
 * and Modal lifecycle manager (Escape key, backdrop click, scroll lock, focus restoration).
 */

let toastTimer: number | null = null;
const openModalStack: string[] = [];
const previousFocusMap = new Map<string, Element | null>();

export interface ToastOptions {
  durationMs?: number;
  actionLabel?: string;
  onAction?: () => void;
}

export function showToast(msg: string, icon = '✅', options: ToastOptions = {}): void {
  const el = document.getElementById('toast');
  const msgEl = document.getElementById('toast-message');
  const iconEl = document.getElementById('toast-icon');
  const actionBtn = document.getElementById('toast-action-btn') as HTMLButtonElement | null;
  if (!el || !msgEl || !iconEl) return;

  msgEl.textContent = String(msg ?? '');
  iconEl.textContent = icon;

  if (actionBtn) {
    if (options.actionLabel && typeof options.onAction === 'function') {
      actionBtn.textContent = options.actionLabel;
      actionBtn.classList.remove('hidden');
      actionBtn.onclick = () => {
        hideToast();
        options.onAction?.();
      };
    } else {
      actionBtn.classList.add('hidden');
      actionBtn.onclick = null;
    }
  }

  el.classList.remove('hidden');
  el.classList.add('flex');

  if (toastTimer !== null) clearTimeout(toastTimer);
  const duration =
    typeof options.durationMs === 'number'
      ? options.durationMs
      : options.actionLabel
        ? 5500
        : 2800;
  toastTimer = window.setTimeout(hideToast, duration);
}

export function hideToast(): void {
  const el = document.getElementById('toast');
  if (!el) return;
  el.classList.add('hidden');
  el.classList.remove('flex');
  if (toastTimer !== null) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
}

export function openModal(modalId: string): void {
  const el = document.getElementById(modalId);
  if (!el) return;
  if (!openModalStack.includes(modalId)) {
    previousFocusMap.set(modalId, document.activeElement);
    openModalStack.push(modalId);
  }
  el.classList.remove('hidden');
  el.classList.add('flex');
  document.body.classList.add('modal-open');

  const focusable = el.querySelector<HTMLElement>(
    'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), button:not([disabled])'
  );
  if (focusable) {
    window.requestAnimationFrame(() => focusable.focus({ preventScroll: true }));
  }
}

export function closeModal(modalId: string): void {
  const el = document.getElementById(modalId);
  if (el) {
    el.classList.add('hidden');
    el.classList.remove('flex');
  }
  const idx = openModalStack.indexOf(modalId);
  if (idx !== -1) openModalStack.splice(idx, 1);

  if (openModalStack.length === 0) {
    document.body.classList.remove('modal-open');
  }

  const prev = previousFocusMap.get(modalId);
  previousFocusMap.delete(modalId);
  if (prev instanceof HTMLElement && document.contains(prev)) {
    prev.focus({ preventScroll: true });
  }
}

export function isAnyModalOpen(): boolean {
  return openModalStack.length > 0;
}

export function initModalAccessibility(): void {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openModalStack.length > 0) {
      const topModalId = openModalStack[openModalStack.length - 1];
      e.preventDefault();
      closeModal(topModalId);
    }
  });

  document.querySelectorAll<HTMLElement>('[role="dialog"]').forEach((dialog) => {
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog && dialog.id) {
        closeModal(dialog.id);
      }
    });
  });
}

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
    btn.innerHTML = `<span class="eb-spinner" aria-hidden="true"></span> <span>${loadingText}</span>`;
  } else {
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    if (btn.dataset.origHtml) {
      btn.innerHTML = btn.dataset.origHtml;
      delete btn.dataset.origHtml;
    }
  }
}
