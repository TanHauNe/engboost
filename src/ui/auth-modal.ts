import {
  isFirebaseConfigured,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
  type AuthUser
} from '../services/auth.service';
import { appStore } from '../store/app.store';
import { escapeAttr, escapeHtml } from '../utils/helpers';
import { iconSvg } from '../utils/icons';
import { closeModal, openConfirmModal, openModal, setButtonLoading, showToast } from './ui-kit';

type AuthMode = 'login' | 'register' | 'reset';
type HeaderMenuId = 'desktop' | 'mobile';

let currentAuthMode: AuthMode = 'login';
let openHeaderMenu: HeaderMenuId | null = null;
let headerMenuListenersBound = false;

function syncHeaderDropdownDom(): void {
  (['desktop', 'mobile'] as const).forEach((slot) => {
    const trigger = document.getElementById(`header-menu-trigger-${slot}`);
    const panel = document.getElementById(`header-menu-panel-${slot}`);
    const isOpen = openHeaderMenu === slot;
    if (trigger) trigger.setAttribute('aria-expanded', String(isOpen));
    if (panel) panel.classList.toggle('hidden', !isOpen);
  });
}

export function closeHeaderMenu(restoreFocus = false): void {
  const prev = openHeaderMenu;
  if (!prev) return;
  openHeaderMenu = null;
  syncHeaderDropdownDom();
  if (restoreFocus) {
    const trigger = document.getElementById(`header-menu-trigger-${prev}`);
    if (trigger instanceof HTMLElement) {
      trigger.focus({ preventScroll: true });
    }
  }
}

export function toggleHeaderMenu(slot: HeaderMenuId): void {
  ensureHeaderMenuListeners();
  openHeaderMenu = openHeaderMenu === slot ? null : slot;
  syncHeaderDropdownDom();
}

function ensureHeaderMenuListeners(): void {
  if (headerMenuListenersBound) return;
  headerMenuListenersBound = true;

  document.addEventListener('click', (e) => {
    if (!openHeaderMenu) return;
    const target = e.target as Node | null;
    const wrap = document.getElementById(`header-menu-wrap-${openHeaderMenu}`);
    if (wrap && target && !wrap.contains(target)) {
      closeHeaderMenu(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && openHeaderMenu) {
      e.preventDefault();
      e.stopPropagation();
      closeHeaderMenu(true);
    }
  });
}

function setAuthError(message: string): void {
  const errEl = document.getElementById('auth-error-box');
  if (!errEl) return;
  if (!message) {
    errEl.classList.add('hidden');
    errEl.textContent = '';
    return;
  }
  errEl.innerHTML = `<div class="flex items-start gap-2">${iconSvg('alertCircle', 'w-4 h-4 shrink-0 mt-0.5')}<span>${escapeHtml(message)}</span></div>`;
  errEl.classList.remove('hidden');
}

function setAuthInfo(message: string): void {
  const infoEl = document.getElementById('auth-info-box');
  if (!infoEl) return;
  if (!message) {
    infoEl.classList.add('hidden');
    infoEl.textContent = '';
    return;
  }
  infoEl.textContent = message;
  infoEl.classList.remove('hidden');
}

export function switchAuthMode(mode: AuthMode): void {
  currentAuthMode = mode;
  setAuthError('');
  setAuthInfo('');

  const loginPanel = document.getElementById('auth-panel-login');
  const regPanel = document.getElementById('auth-panel-register');
  const resetPanel = document.getElementById('auth-panel-reset');
  const googleWrap = document.getElementById('auth-google-wrap');

  loginPanel?.classList.toggle('hidden', mode !== 'login');
  regPanel?.classList.toggle('hidden', mode !== 'register');
  resetPanel?.classList.toggle('hidden', mode !== 'reset');
  googleWrap?.classList.toggle('hidden', mode === 'reset');

  (['login', 'register'] as const).forEach((tab) => {
    const btn = document.getElementById(`auth-tab-${tab}`);
    if (!btn) return;
    const active = mode === tab;
    btn.setAttribute('aria-pressed', String(active));
    btn.className = active
      ? 'nested-inner eb-btn-touch flex-1 h-8 bg-[var(--bg-surface)] text-[var(--accent-brand)] shadow-xs transition font-bold'
      : 'nested-inner eb-btn-touch flex-1 h-8 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition font-semibold';
  });
}

export function openAuthModal(mode: AuthMode = 'login'): void {
  closeHeaderMenu(false);
  const { authUser, sessionExpired } = appStore.getState();
  if (authUser && !sessionExpired) {
    openAccountModal();
    return;
  }
  const notConfiguredBanner = document.getElementById('auth-unconfigured-banner');
  if (notConfiguredBanner) {
    notConfiguredBanner.classList.toggle('hidden', isFirebaseConfigured());
  }
  switchAuthMode(mode);
  openModal('auth-modal');
}

export function closeAuthModal(): void {
  closeModal('auth-modal');
}

export function openAccountModal(): void {
  closeHeaderMenu(false);
  renderAccountModalContent();
  openModal('account-modal');
}

export function closeAccountModal(): void {
  closeModal('account-modal');
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function renderAvatarHtml(user: AuthUser, sizeCls = 'w-8 h-8 text-xs'): string {
  if (user.photoURL) {
    return `<img src="${escapeHtml(user.photoURL)}" alt="${escapeHtml(user.displayName)}" referrerpolicy="no-referrer" class="${sizeCls} rounded-full object-cover border border-indigo-200 dark:border-indigo-800 shrink-0" />`;
  }
  return `<span class="${sizeCls} rounded-full bg-gradient-to-br from-indigo-600 to-emerald-500 text-white font-extrabold flex items-center justify-center shrink-0">${escapeHtml(getInitials(user.displayName))}</span>`;
}

function renderUtilityMenuItems(slot: HeaderMenuId): string {
  const dotIdAttr = slot === 'desktop' ? 'id="cloud-sync-dot"' : '';
  return `
    <button type="button" role="menuitem" onclick="closeHeaderMenu(); openBackupModal()" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] transition text-left">
      <span class="text-[var(--text-muted)] shrink-0">${iconSvg('save', 'w-4 h-4')}</span>
      <span class="flex-1 truncate">Sao lưu / Khôi phục (.json)</span>
    </button>
    <button type="button" role="menuitem" ${slot === 'desktop' ? 'id="cloud-sync-header-btn"' : ''} onclick="closeHeaderMenu(); openCloudSyncModal()" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] transition text-left">
      <span class="text-[var(--text-muted)] shrink-0">${iconSvg('cloud', 'w-4 h-4')}</span>
      <span class="flex-1 truncate">GitHub Gist Sync</span>
      <span ${dotIdAttr} class="cloud-sync-dot-mirror w-2 h-2 rounded-full bg-slate-400 shrink-0" aria-hidden="true"></span>
    </button>
  `;
}

/**
 * Render User Account / Sign-In + Settings dropdown controls in both Mobile & Desktop header slots.
 */
export function renderHeaderAuthUI(): void {
  ensureHeaderMenuListeners();
  const { authUser, authLoading, syncStatus, outboxItems } = appStore.getState();

  const statusColor: Record<typeof syncStatus, string> = {
    idle: 'bg-slate-400',
    syncing: 'bg-amber-400 animate-pulse',
    synced: 'bg-emerald-500',
    error: 'bg-rose-500',
    offline: 'bg-amber-500',
    auth_expired: 'bg-rose-500',
    conflict: 'bg-amber-500'
  };

  const statusLabel: Record<typeof syncStatus, string> = {
    idle: 'Sẵn sàng đồng bộ',
    syncing: 'Đang đồng bộ...',
    synced: 'Đã đồng bộ Cloud',
    error: 'Lỗi đồng bộ',
    offline: 'Ngoại tuyến',
    auth_expired: 'Hết phiên (401)',
    conflict: 'Có xung đột'
  };

  const desktopSlot = document.getElementById('header-auth-desktop');
  const mobileSlot = document.getElementById('header-auth-mobile');

  if (authLoading) {
    const skeleton = `<div class="ui-control-md px-3 rounded-[var(--radius-md)] bg-[var(--bg-surface-subtle)] inline-flex items-center gap-2 text-xs text-[var(--text-muted)]"><span class="eb-spinner"></span><span class="hidden lg:inline">Đang tải...</span></div>`;
    if (desktopSlot) desktopSlot.innerHTML = skeleton;
    if (mobileSlot) mobileSlot.innerHTML = `<div class="ui-btn ui-btn-secondary ui-btn-icon text-[var(--text-muted)]"><span class="eb-spinner"></span></div>`;
    return;
  }

  const renderSlot = (slot: HeaderMenuId): string => {
    const isDesktop = slot === 'desktop';
    const isOpen = openHeaderMenu === slot;

    if (authUser) {
      const dot = `<span class="w-2 h-2 rounded-full ${statusColor[syncStatus]} shrink-0" aria-hidden="true"></span>`;
      const pendingPill =
        outboxItems.length > 0
          ? `<span class="eb-badge eb-badge-sm eb-badge-warning num">${outboxItems.length} chờ</span>`
          : '';

      const triggerHtml = isDesktop
        ? `
          <button type="button" id="header-menu-trigger-desktop" onclick="toggleHeaderMenu('desktop')" aria-haspopup="dialog" aria-expanded="${String(isOpen)}" aria-controls="header-menu-panel-desktop" class="ui-btn ui-btn-secondary ui-btn-md pl-1.5 pr-2.5 bg-[var(--accent-brand-soft)] border-[var(--accent-brand-border)] text-[var(--text-primary)] font-semibold max-w-[200px]" aria-label="Tài khoản ${escapeAttr(authUser.displayName)}">
            ${renderAvatarHtml(authUser, 'w-6 h-6 text-[10px]')}
            <span class="truncate hidden lg:inline">${escapeHtml(authUser.displayName)}</span>
            ${dot}
            <span class="text-[var(--text-muted)] shrink-0">${iconSvg('chevronDown', 'w-3.5 h-3.5')}</span>
          </button>
        `
        : `
          <button type="button" id="header-menu-trigger-mobile" onclick="toggleHeaderMenu('mobile')" aria-haspopup="dialog" aria-expanded="${String(isOpen)}" aria-controls="header-menu-panel-mobile" class="ui-btn ui-btn-secondary ui-btn-sm ui-control-md pl-1.5 pr-2 bg-[var(--accent-brand-soft)] border-[var(--accent-brand-border)]" aria-label="Tài khoản ${escapeAttr(authUser.displayName)}">
            ${renderAvatarHtml(authUser, 'w-6 h-6 text-[10px]')}
            ${dot}
          </button>
        `;

      return `
        <div id="header-menu-wrap-${slot}" class="relative">
          ${triggerHtml}
          <div id="header-menu-panel-${slot}" role="dialog" aria-label="Tài khoản của bạn" class="${isOpen ? '' : 'hidden'} ui-dropdown-panel absolute right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] z-40 p-1.5 animate-fade-in">
            <div class="px-3 py-2.5 rounded-lg bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] mb-1">
              <div class="flex items-center gap-2.5">
                ${renderAvatarHtml(authUser, 'w-9 h-9 text-xs')}
                <div class="min-w-0 flex-1">
                  <div class="text-xs font-bold text-[var(--text-primary)] truncate">${escapeHtml(authUser.displayName)}</div>
                  <div class="text-[11px] text-[var(--text-muted)] truncate">${escapeHtml(authUser.email)}</div>
                </div>
              </div>
              <div class="mt-2 pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2 text-[11px]">
                <span class="inline-flex items-center gap-1.5 text-[var(--text-secondary)] font-medium">
                  ${dot}
                  <span>${escapeHtml(statusLabel[syncStatus])}</span>
                </span>
                ${pendingPill}
              </div>
            </div>

            <button type="button" onclick="openAccountModal()" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)] transition text-left">
              <span class="text-[var(--text-muted)] shrink-0">${iconSvg('user', 'w-4 h-4')}</span>
              <span class="flex-1 truncate">Chi tiết tài khoản &amp; Đồng bộ</span>
            </button>

            <div class="my-1 border-t border-[var(--border-hairline)]"></div>
            <div class="px-3 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Tiện ích dữ liệu</div>
            ${renderUtilityMenuItems(slot)}

            <div class="my-1 border-t border-[var(--border-hairline)]"></div>
            <button type="button" onclick="closeHeaderMenu(); handleLogoutClick()" class="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold text-[var(--semantic-danger-text)] hover:bg-[var(--semantic-danger-soft)] transition text-left">
              <span class="shrink-0">${iconSvg('logOut', 'w-4 h-4')}</span>
              <span>Đăng xuất tài khoản</span>
            </button>
          </div>
        </div>
      `;
    }

    // Guest mode: compact Settings dropdown + Sign-in CTA
    return `
      <div class="flex items-center gap-1.5">
        <div id="header-menu-wrap-${slot}" class="relative">
          <button type="button" id="header-menu-trigger-${slot}" onclick="toggleHeaderMenu('${slot}')" aria-haspopup="menu" aria-expanded="${String(isOpen)}" aria-controls="header-menu-panel-${slot}" class="ui-btn ui-btn-secondary ui-btn-icon relative" aria-label="Cài đặt & Đồng bộ" title="Cài đặt & Đồng bộ">
            ${iconSvg('settings', 'w-4 h-4')}
          </button>
          <div id="header-menu-panel-${slot}" role="menu" aria-label="Cài đặt và đồng bộ" class="${isOpen ? '' : 'hidden'} ui-dropdown-panel absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] z-40 p-1.5 animate-fade-in">
            <div class="px-3 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Cài đặt &amp; Đồng bộ</div>
            ${renderUtilityMenuItems(slot)}
          </div>
        </div>
        <button type="button" onclick="openAuthModal('login')" class="ui-btn ui-btn-primary ${isDesktop ? 'ui-btn-md' : 'ui-btn-sm ui-control-md px-3'} font-semibold shrink-0" aria-label="Đăng nhập tài khoản">
          ${iconSvg('logIn', 'w-4 h-4')}
          <span>Đăng nhập</span>
        </button>
      </div>
    `;
  };

  if (desktopSlot) desktopSlot.innerHTML = renderSlot('desktop');
  if (mobileSlot) mobileSlot.innerHTML = renderSlot('mobile');
}

export function renderAccountModalContent(): void {
  const wrap = document.getElementById('account-modal-body');
  if (!wrap) return;
  const { authUser, syncStatus, syncError, lastSyncedAt, appState, outboxItems } = appStore.getState();

  if (!authUser) {
    wrap.innerHTML = `<p class="text-xs text-[var(--text-muted)] text-center py-4">Bạn chưa đăng nhập.</p>`;
    return;
  }

  const statusTextMap: Record<typeof syncStatus, string> = {
    idle: 'Sẵn sàng đồng bộ',
    syncing: 'Đang đồng bộ với Cloud...',
    synced: 'Đã đồng bộ an toàn trên Cloud',
    error: `Lỗi đồng bộ: ${syncError || 'Vui lòng thử lại'}`,
    offline: 'Đang ngoại tuyến — dữ liệu sẽ tự đồng bộ khi có mạng',
    auth_expired: 'Phiên đăng nhập đã hết hạn (401) — vui lòng đăng nhập lại',
    conflict: 'Có xung đột dữ liệu — mở hàng đợi đồng bộ để xử lý'
  };

  const badgeCls =
    syncStatus === 'synced'
      ? 'ui-alert ui-alert-success block'
      : syncStatus === 'error' || syncStatus === 'auth_expired'
        ? 'ui-alert ui-alert-danger block'
        : 'ui-alert ui-alert-warning block';

  const pendingBadgeHtml =
    outboxItems.length > 0
      ? `<div class="ui-alert ui-alert-warning"><div class="text-xs">Hiện có <strong class="num">${outboxItems.length}</strong> thay đổi trong hàng đợi đồng bộ của tài khoản này.</div></div>`
      : '';

  const masteredCount = Object.values(appState.statusMap).filter((v) => v === 'mastered').length;
  const vocabCount = appState.customVocab.length;
  const daysCompleted = Object.values(appState.dailyHistory).filter((d) => d.completed).length;

  wrap.innerHTML = `
    <div class="flex items-center gap-3.5 p-4 rounded-2xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)]">
      ${renderAvatarHtml(authUser, 'w-12 h-12 text-base')}
      <div class="min-w-0 flex-1">
        <div class="text-sm font-extrabold truncate">${escapeHtml(authUser.displayName)}</div>
        <div class="text-xs text-[var(--text-muted)] truncate">${escapeHtml(authUser.email)}</div>
        <div class="eb-badge eb-badge-sm eb-badge-brand mt-1.5">
          ${iconSvg('shieldCheck', 'w-3 h-3 shrink-0')}
          <span>Tách dữ liệu riêng theo tài khoản</span>
        </div>
      </div>
    </div>

    <div class="${badgeCls}">
      <div class="font-bold">${escapeHtml(statusTextMap[syncStatus])}</div>
      <div class="text-[11px] opacity-80 mt-0.5 num">
        ${lastSyncedAt ? `Cập nhật gần nhất: ${new Date(lastSyncedAt).toLocaleString('vi-VN')}` : 'Chưa có mốc đồng bộ'}
      </div>
    </div>
    ${pendingBadgeHtml}

    <div class="grid grid-cols-3 gap-2 text-center">
      <div class="p-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)]">
        <div class="text-base font-extrabold num text-[var(--accent-brand-text)]">${vocabCount}</div>
        <div class="text-[11px] text-[var(--text-muted)]">Từ trong DB</div>
      </div>
      <div class="p-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)]">
        <div class="text-base font-extrabold num text-[var(--semantic-success-text)]">${masteredCount}</div>
        <div class="text-[11px] text-[var(--text-muted)]">Từ đã thuộc</div>
      </div>
      <div class="p-3 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)]">
        <div class="text-base font-extrabold num text-[var(--semantic-warning-text)]">${daysCompleted}</div>
        <div class="text-[11px] text-[var(--text-muted)]">Ngày kỷ luật</div>
      </div>
    </div>

    <div class="text-[11px] text-[var(--text-muted)] text-center num">
      Firestore hiện lưu: <strong>${appState.customVocab.length} từ</strong> • <strong>${appState.customMistakes.length} lỗi</strong> • <strong>${appState.customGrammar.length} ngữ pháp</strong> • <strong>${appState.customSpeaking.length} bài nói</strong>
    </div>

    <div class="flex flex-col gap-2 pt-1">
      ${
        !appState.personalPackImported
          ? `
        <button type="button" id="account-import-pack-btn" onclick="handleImportPersonalPack()" class="ui-btn ui-btn-accent ui-btn-lg w-full font-bold">
          ${iconSvg('download', 'w-4 h-4')}
          <span>Nạp bộ dữ liệu cá nhân (132 từ + 10 bài nói)</span>
        </button>
      `
          : ''
      }
      <button type="button" id="account-sync-now-btn" onclick="handleAccountSyncNow()" class="ui-btn ui-btn-primary ui-btn-lg w-full font-bold">
        ${iconSvg('refreshCw', 'w-4 h-4')}
        <span>Đồng bộ lên Cloud ngay</span>
      </button>
      <button type="button" id="account-logout-btn" onclick="handleLogoutClick()" class="ui-btn ui-btn-danger ui-btn-lg w-full font-bold">
        ${iconSvg('logOut', 'w-4 h-4')}
        <span>Đăng xuất tài khoản</span>
      </button>
    </div>
  `;
}

export async function handleEmailLoginSubmit(e: Event): Promise<void> {
  e.preventDefault();
  setAuthError('');
  setAuthInfo('');
  const emailEl = document.getElementById('auth-login-email') as HTMLInputElement | null;
  const passEl = document.getElementById('auth-login-password') as HTMLInputElement | null;
  const btn = document.getElementById('auth-login-submit') as HTMLButtonElement | null;

  setButtonLoading(btn, true, 'Đang đăng nhập...');
  try {
    const user = await signInWithEmail(emailEl?.value || '', passEl?.value || '');
    closeAuthModal();
    showToast(`Chào mừng trở lại, ${user.displayName}!`, 'user', { variant: 'success' });
  } catch (err) {
    setAuthError(err instanceof Error ? err.message : 'Đăng nhập thất bại.');
  } finally {
    setButtonLoading(btn, false);
  }
}

export async function handleEmailRegisterSubmit(e: Event): Promise<void> {
  e.preventDefault();
  setAuthError('');
  setAuthInfo('');
  const nameEl = document.getElementById('auth-reg-name') as HTMLInputElement | null;
  const emailEl = document.getElementById('auth-reg-email') as HTMLInputElement | null;
  const passEl = document.getElementById('auth-reg-password') as HTMLInputElement | null;
  const confirmEl = document.getElementById('auth-reg-confirm') as HTMLInputElement | null;
  const btn = document.getElementById('auth-reg-submit') as HTMLButtonElement | null;

  setButtonLoading(btn, true, 'Đang tạo tài khoản...');
  try {
    const user = await signUpWithEmail(
      nameEl?.value || '',
      emailEl?.value || '',
      passEl?.value || '',
      confirmEl?.value || ''
    );
    closeAuthModal();
    showToast(`Tạo tài khoản thành công! Chào ${user.displayName}!`, 'sparkles', { variant: 'success' });
  } catch (err) {
    setAuthError(err instanceof Error ? err.message : 'Đăng ký thất bại.');
  } finally {
    setButtonLoading(btn, false);
  }
}

export async function handleGoogleSignInClick(): Promise<void> {
  setAuthError('');
  setAuthInfo('');
  const btn = document.getElementById('auth-google-btn') as HTMLButtonElement | null;
  setButtonLoading(btn, true, 'Đang mở Google...');
  try {
    const user = await signInWithGoogle();
    if (user) {
      closeAuthModal();
      showToast(`Đăng nhập Google thành công: ${user.displayName}!`, 'sparkles', { variant: 'success' });
    }
  } catch (err) {
    setAuthError(err instanceof Error ? err.message : 'Đăng nhập Google thất bại.');
  } finally {
    setButtonLoading(btn, false);
  }
}

export async function handlePasswordResetSubmit(e: Event): Promise<void> {
  e.preventDefault();
  setAuthError('');
  setAuthInfo('');
  const emailEl = document.getElementById('auth-reset-email') as HTMLInputElement | null;
  const btn = document.getElementById('auth-reset-submit') as HTMLButtonElement | null;
  setButtonLoading(btn, true, 'Đang gửi email...');
  try {
    await sendPasswordReset(emailEl?.value || '');
    setAuthInfo('Đã gửi liên kết đặt lại mật khẩu. Hãy kiểm tra hộp thư (kể cả thư rác/Spam).');
  } catch (err) {
    setAuthError(err instanceof Error ? err.message : 'Không thể gửi email đặt lại mật khẩu.');
  } finally {
    setButtonLoading(btn, false);
  }
}

export async function handleAccountSyncNow(): Promise<void> {
  const btn = document.getElementById('account-sync-now-btn') as HTMLButtonElement | null;
  setButtonLoading(btn, true, 'Đang đồng bộ...');
  try {
    await appStore.getState().forceFirestoreSyncNow();
    renderAccountModalContent();
  } finally {
    setButtonLoading(btn, false);
  }
}

export async function handleImportPersonalPack(): Promise<void> {
  const btn = document.getElementById('account-import-pack-btn') as HTMLButtonElement | null;
  setButtonLoading(btn, true, 'Đang nạp dữ liệu...');
  try {
    await appStore.getState().importPersonalCurriculumPack();
    renderAccountModalContent();
  } finally {
    setButtonLoading(btn, false);
  }
}

export async function handleLogoutClick(): Promise<void> {
  closeHeaderMenu(false);
  const { outboxItems, isOnline, sessionExpired, authUser } = appStore.getState();

  if (appStore.getState().hasPendingOutboxWork()) {
    const count = outboxItems.length;
    const choice = await openConfirmModal({
      id: 'logout-pending-warning-modal',
      title: 'Còn thay đổi chưa đồng bộ',
      description: `Tài khoản ${authUser?.email || ''} hiện còn ${count} thay đổi đang chờ hoặc lỗi đồng bộ.`,
      detailHtml: `
        <div class="ui-alert ui-alert-warning">
          <div>Nếu đăng xuất lúc này, hàng đợi sẽ được <strong>giữ nguyên an toàn trong phân vùng riêng của tài khoản này</strong> và tuyệt đối không gửi sang tài khoản khác.</div>
        </div>
      `,
      cancelLabel: 'Ở lại',
      secondaryLabel: isOnline && !sessionExpired ? 'Đồng bộ ngay' : undefined,
      confirmLabel: 'Vẫn đăng xuất',
      confirmVariant: 'danger'
    });

    if (choice === 'cancel') return;
    if (choice === 'secondary') {
      await appStore.getState().flushOutboxNow({ manual: true, forceIgnoreBackoff: true });
      renderAccountModalContent();
      return;
    }
  }

  const btn = document.getElementById('account-logout-btn') as HTMLButtonElement | null;
  setButtonLoading(btn, true, 'Đang đăng xuất...');
  try {
    await appStore.getState().logoutAccount();
    closeAccountModal();
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Lỗi khi đăng xuất.', 'alertCircle', { variant: 'danger' });
  } finally {
    setButtonLoading(btn, false);
  }
}

export function getCurrentAuthMode(): AuthMode {
  return currentAuthMode;
}
