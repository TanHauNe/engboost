import { escapeHtml } from '../../utils/helpers';
import { iconSvg } from '../../utils/icons';
import { Button } from './button';

const PORTAL_ROOT_ID = 'modal-portal';
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([type="hidden"]):not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

const openModalStack: string[] = [];
const previousFocusMap = new Map<string, Element | null>();
const closeHandlers = new Map<string, () => void>();
let modalListenersBound = false;

export function ensureModalPortal(): HTMLElement {
  let portal = document.getElementById(PORTAL_ROOT_ID);
  if (!portal) {
    portal = document.createElement('div');
    portal.id = PORTAL_ROOT_ID;
    document.body.appendChild(portal);
  }
  return portal;
}

/**
 * Mount all static `[role="dialog"]` modals into the `#modal-portal` Portal root
 * and initialize Escape, backdrop click, and Tab focus-trapping.
 */
export function initModalPortal(): void {
  const portal = ensureModalPortal();

  document.querySelectorAll<HTMLElement>('.ui-modal-backdrop[role="dialog"]').forEach((dialog) => {
    if (dialog.parentElement !== portal) {
      portal.appendChild(dialog);
    }
    if (!dialog.dataset.backdropBound) {
      dialog.dataset.backdropBound = '1';
      dialog.addEventListener('click', (e) => {
        if (e.target === dialog && dialog.id) {
          closeModal(dialog.id);
        }
      });
    }
  });

  if (modalListenersBound) return;
  modalListenersBound = true;

  document.addEventListener('keydown', (e) => {
    if (openModalStack.length === 0) return;
    const topModalId = openModalStack[openModalStack.length - 1];
    const modalEl = document.getElementById(topModalId);
    if (!modalEl) return;

    if (e.key === 'Escape') {
      e.preventDefault();
      closeModal(topModalId);
      return;
    }

    if (e.key === 'Tab') {
      const focusables = Array.from(modalEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (el) => el.offsetParent !== null
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first || !modalEl.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !modalEl.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }
  });
}

export function openModal(modalId: string, onClose?: () => void): void {
  initModalPortal();
  const el = document.getElementById(modalId);
  if (!el) return;

  if (!openModalStack.includes(modalId)) {
    previousFocusMap.set(modalId, document.activeElement);
    openModalStack.push(modalId);
  }
  if (onClose) closeHandlers.set(modalId, onClose);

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

  const onClose = closeHandlers.get(modalId);
  closeHandlers.delete(modalId);
  if (onClose) onClose();

  const prev = previousFocusMap.get(modalId);
  previousFocusMap.delete(modalId);
  if (prev instanceof HTMLElement && document.contains(prev)) {
    prev.focus({ preventScroll: true });
  }
}

export function isAnyModalOpen(): boolean {
  return openModalStack.length > 0;
}

export interface ConfirmModalOptions {
  id?: string;
  title: string;
  description: string;
  detailHtml?: string;
  confirmLabel: string;
  cancelLabel?: string;
  secondaryLabel?: string;
  confirmVariant?: 'primary' | 'danger' | 'accent';
}

export type ConfirmModalResult = 'confirm' | 'secondary' | 'cancel';

/**
 * Dynamic Portal-mounted Confirmation / Warning Modal (mobile bottom sheet / desktop dialog).
 */
export function openConfirmModal(options: ConfirmModalOptions): Promise<ConfirmModalResult> {
  const modalId = options.id || 'eb-confirm-modal';
  const portal = ensureModalPortal();

  const existing = document.getElementById(modalId);
  if (existing) existing.remove();

  return new Promise<ConfirmModalResult>((resolve) => {
    let settled = false;
    const finish = (result: ConfirmModalResult): void => {
      if (settled) return;
      settled = true;
      closeModal(modalId);
      document.getElementById(modalId)?.remove();
      resolve(result);
    };

    const wrapper = document.createElement('div');
    wrapper.id = modalId;
    wrapper.setAttribute('role', 'dialog');
    wrapper.setAttribute('aria-modal', 'true');
    wrapper.setAttribute('aria-labelledby', `${modalId}-title`);
    wrapper.className = 'ui-modal-backdrop hidden';

    wrapper.innerHTML = `
      <div class="ui-modal-panel max-w-md p-5 sm:p-6 animate-fade-in space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-start gap-2.5 min-w-0">
            <span class="w-9 h-9 rounded-xl bg-[var(--semantic-warning-soft)] text-[var(--semantic-warning-text)] border border-[var(--semantic-warning-border)] flex items-center justify-center shrink-0">
              ${iconSvg('alertTriangle', 'w-4 h-4')}
            </span>
            <div class="min-w-0">
              <h3 id="${modalId}-title" class="type-h3 eb-break-safe">${escapeHtml(options.title)}</h3>
              <p class="type-caption mt-1 eb-break-safe">${escapeHtml(options.description)}</p>
            </div>
          </div>
          <button type="button" data-confirm-action="cancel" class="ui-btn ui-btn-ghost ui-btn-icon ui-btn-sm shrink-0" aria-label="Đóng hộp thoại cảnh báo">
            ${iconSvg('x', 'w-4 h-4')}
          </button>
        </div>
        ${options.detailHtml ? `<div class="text-xs space-y-2">${options.detailHtml}</div>` : ''}
        <div class="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
          ${Button({
            label: options.cancelLabel || 'Hủy',
            variant: 'secondary',
            size: 'md',
            dataAttrs: { 'confirm-action': 'cancel' }
          })}
          ${
            options.secondaryLabel
              ? Button({
                  label: options.secondaryLabel,
                  variant: 'primary',
                  size: 'md',
                  dataAttrs: { 'confirm-action': 'secondary' }
                })
              : ''
          }
          ${Button({
            label: options.confirmLabel,
            variant: options.confirmVariant || 'danger',
            size: 'md',
            dataAttrs: { 'confirm-action': 'confirm' }
          })}
        </div>
      </div>
    `;

    wrapper.addEventListener('click', (e) => {
      if (e.target === wrapper) {
        finish('cancel');
        return;
      }
      const actionEl = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-confirm-action]');
      const action = actionEl?.dataset.confirmAction as ConfirmModalResult | undefined;
      if (action) finish(action);
    });

    portal.appendChild(wrapper);
    openModal(modalId, () => {
      if (!settled) {
        settled = true;
        document.getElementById(modalId)?.remove();
        resolve('cancel');
      }
    });
  });
}
