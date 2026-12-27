// @ts-check
/**
 * Shared UI primitives: accessible Toast notifications (with optional action/retry button)
 * and Modal lifecycle manager (Escape key, backdrop click, body scroll lock, focus restoration).
 */
(function initEngBoostUI(root) {
  'use strict';

  /** @type {number | null} */
  let toastTimer = null;

  /** @type {string[]} */
  const openModalStack = [];

  /** @type {Map<string, Element | null>} */
  const previousFocusMap = new Map();

  /**
   * Display an accessible toast notification with optional action button (e.g. Retry).
   * @param {string} msg
   * @param {string} [icon]
   * @param {{ durationMs?: number, actionLabel?: string, onAction?: () => void }} [options]
   */
  function showToast(msg, icon = '✅', options = {}) {
    const el = document.getElementById('toast');
    const msgEl = document.getElementById('toast-message');
    const iconEl = document.getElementById('toast-icon');
    const actionBtn = document.getElementById('toast-action-btn');
    if (!el || !msgEl || !iconEl) return;

    msgEl.textContent = String(msg ?? '');
    iconEl.textContent = icon;

    if (actionBtn) {
      if (options.actionLabel && typeof options.onAction === 'function') {
        actionBtn.textContent = options.actionLabel;
        actionBtn.classList.remove('hidden');
        actionBtn.onclick = () => {
          hideToast();
          options.onAction();
        };
      } else {
        actionBtn.classList.add('hidden');
        actionBtn.onclick = null;
      }
    }

    el.classList.remove('hidden');
    el.classList.add('flex');

    if (toastTimer !== null) clearTimeout(toastTimer);
    const duration = typeof options.durationMs === 'number'
      ? options.durationMs
      : (options.actionLabel ? 5500 : 2800);
    toastTimer = window.setTimeout(hideToast, duration);
  }

  function hideToast() {
    const el = document.getElementById('toast');
    if (!el) return;
    el.classList.add('hidden');
    el.classList.remove('flex');
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
  }

  /**
   * Open a modal by ID with scroll lock and focus management.
   * @param {string} modalId
   */
  function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (!el) return;
    if (!openModalStack.includes(modalId)) {
      previousFocusMap.set(modalId, document.activeElement);
      openModalStack.push(modalId);
    }
    el.classList.remove('hidden');
    el.classList.add('flex');
    document.body.classList.add('modal-open');

    // Focus first interactive element inside the dialog for keyboard accessibility
    const focusable = el.querySelector('input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), button:not([disabled])');
    if (focusable instanceof HTMLElement) {
      window.requestAnimationFrame(() => focusable.focus({ preventScroll: true }));
    }
  }

  /**
   * Close a modal by ID and restore focus when stack empties.
   * @param {string} modalId
   */
  function closeModal(modalId) {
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

  function isAnyModalOpen() {
    return openModalStack.length > 0;
  }

  /**
   * Bind Escape key & backdrop clicks for all dialogs cleanly once on startup.
   */
  function initModalAccessibility() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && openModalStack.length > 0) {
        const topModalId = openModalStack[openModalStack.length - 1];
        e.preventDefault();
        closeModal(topModalId);
      }
    });

    document.querySelectorAll('[role="dialog"]').forEach(dialog => {
      dialog.addEventListener('click', (e) => {
        if (e.target === dialog && dialog.id) {
          closeModal(dialog.id);
        }
      });
    });
  }

  /**
   * Toggle loading spinner state on an action button cleanly.
   * @param {HTMLButtonElement | null} btn
   * @param {boolean} loading
   * @param {string} [loadingText]
   */
  function setButtonLoading(btn, loading, loadingText = 'Đang xử lý...') {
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

  root.EngBoostUI = {
    showToast,
    hideToast,
    openModal,
    closeModal,
    isAnyModalOpen,
    initModalAccessibility,
    setButtonLoading
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
