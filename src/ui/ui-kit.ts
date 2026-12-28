/**
 * Backwards-compatible facade re-exporting unified Phase 1 UI Primitives.
 */
export {
  showToast,
  hideToast,
  openModal,
  closeModal,
  isAnyModalOpen,
  openConfirmModal,
  setButtonLoading,
  initModalPortal as initModalAccessibility,
  type ToastOptions,
  type ToastVariant,
  type ConfirmModalOptions,
  type ConfirmModalResult
} from '../components/ui';
