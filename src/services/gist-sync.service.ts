import { sanitizeState, type AppState } from '../schemas/app.schema';
import { areStatesEqualIgnoringTimestamp, mergeAppStates } from '../core/state-ops';
import { cleanCredential, copyToClipboard, escapeHtml } from '../utils/helpers';
import { iconSvg } from '../utils/icons';
import { closeModal, openModal, setButtonLoading, showToast } from '../ui/ui-kit';

const GIST_CONFIG_KEY = 'engboost_gist_config';
const GIST_FILENAME = 'engboost_sync_data.json';
const DEBOUNCE_MS = 5000;
const FETCH_TIMEOUT_MS = 15000;
const RATE_LIMIT_COOLDOWN_MS = 60000;

export interface GistConfig {
  token: string;
  gistId: string;
  autoSync: boolean;
  lastSyncedAt: string | null;
}

interface GistStoreBridge {
  getState: () => AppState;
  replaceStateFromCloud: (merged: AppState) => void;
  isFirebaseLoggedIn: () => boolean;
}

let gistConfig: GistConfig = { token: '', gistId: '', autoSync: true, lastSyncedAt: null };
let cloudPushTimer: number | null = null;
let isCloudSyncing = false;
let pendingCloudPush = false;
let hasUnsyncedChanges = false;
let rateLimitCooldownUntil = 0;
let storeBridge: GistStoreBridge | null = null;

export function bindGistStore(bridge: GistStoreBridge): void {
  storeBridge = bridge;
}

export function loadGistConfig(): GistConfig {
  try {
    const raw = localStorage.getItem(GIST_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<GistConfig>;
      gistConfig = {
        token: cleanCredential(parsed.token),
        gistId: cleanCredential(parsed.gistId),
        autoSync: parsed.autoSync !== undefined ? Boolean(parsed.autoSync) : true,
        lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null
      };
    }
  } catch (err) {
    console.warn('loadGistConfig error:', err);
  }
  return gistConfig;
}

function saveGistConfig(): void {
  try {
    localStorage.setItem(GIST_CONFIG_KEY, JSON.stringify(gistConfig));
  } catch (err) {
    console.warn('saveGistConfig error:', err);
  }
}

function getGitHubHeaders(token: string, includeJson = false): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${cleanCredential(token)}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28'
  };
  if (includeJson) headers['Content-Type'] = 'application/json';
  return headers;
}

async function fetchWithTimeout(url: string, options: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Hết thời gian kết nối GitHub (timeout 15s). Vui lòng thử lại.');
    }
    if (!navigator.onLine) {
      throw new Error('Mất kết nối mạng.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function setCloudSyncStatus(status: 'disconnected' | 'synced' | 'syncing' | 'error'): void {
  const modalDot = document.getElementById('cloud-modal-dot');
  const headerBtn = document.getElementById('cloud-sync-header-btn');
  const labelMap: Record<typeof status, string> = {
    disconnected: 'Cloud Sync: Chưa kết nối',
    synced: 'Cloud Sync: Đã đồng bộ',
    syncing: 'Cloud Sync: Đang đồng bộ...',
    error: 'Cloud Sync: Có lỗi đồng bộ'
  };
  const clsMap: Record<typeof status, string> = {
    disconnected: 'bg-slate-400',
    synced: 'bg-emerald-500',
    syncing: 'bg-amber-400 animate-pulse',
    error: 'bg-rose-500'
  };
  const colorCls = clsMap[status];
  document.querySelectorAll('#cloud-sync-dot, .cloud-sync-dot-mirror').forEach((el) => {
    el.className = `w-2 h-2 rounded-full shrink-0 ${colorCls}`;
  });
  if (modalDot) modalDot.className = `w-2.5 h-2.5 rounded-full shrink-0 ${colorCls}`;
  if (headerBtn) headerBtn.setAttribute('aria-label', labelMap[status]);
}

function setCloudActionButtonsBusy(busy: boolean, activeBtnId = ''): void {
  const ids = ['cloud-connect-btn', 'cloud-pull-btn', 'cloud-push-btn', 'cloud-check-btn'];
  ids.forEach((id) => {
    const btn = document.getElementById(id) as HTMLButtonElement | null;
    if (!btn) return;
    if (id === activeBtnId) {
      setButtonLoading(btn, busy, 'Đang đồng bộ...');
    } else {
      btn.disabled = busy;
    }
  });
}

function showModalError(message: string): void {
  const box = document.getElementById('cloud-error-banner');
  if (!box) return;
  if (!message) {
    box.classList.add('hidden');
    box.textContent = '';
    return;
  }
  box.innerHTML = `<span class="shrink-0 mt-0.5">${iconSvg('alertCircle', 'w-4 h-4')}</span><span>${escapeHtml(message)}</span>`;
  box.classList.remove('hidden');
}

export function updateCloudModalUI(): void {
  const tokenEl = document.getElementById('cloud-token-input') as HTMLInputElement | null;
  const gistEl = document.getElementById('cloud-gist-id-input') as HTMLInputElement | null;
  const autoEl = document.getElementById('cloud-auto-sync-toggle') as HTMLInputElement | null;
  const lastEl = document.getElementById('cloud-last-synced-text');
  if (tokenEl) tokenEl.value = gistConfig.token || '';
  if (gistEl) gistEl.value = gistConfig.gistId || '';
  if (autoEl) autoEl.checked = gistConfig.autoSync !== false;
  if (lastEl) {
    lastEl.textContent = gistConfig.lastSyncedAt
      ? `Đồng bộ Gist gần nhất: ${new Date(gistConfig.lastSyncedAt).toLocaleString('vi-VN')}`
      : 'Chưa đồng bộ Gist lần nào';
  }
  if (!storeBridge?.isFirebaseLoggedIn()) {
    if (!gistConfig.token || !gistConfig.gistId) {
      setCloudSyncStatus('disconnected');
    } else if (!isCloudSyncing) {
      setCloudSyncStatus('synced');
    }
  }
}

export function openCloudSyncModal(): void {
  loadGistConfig();
  showModalError('');
  updateCloudModalUI();
  openModal('cloud-sync-modal');
}

export function closeCloudSyncModal(): void {
  closeModal('cloud-sync-modal');
}

export function toggleCloudTokenVisibility(): void {
  const input = document.getElementById('cloud-token-input') as HTMLInputElement | null;
  const btn = document.getElementById('cloud-token-toggle-btn');
  if (!input || !btn) return;
  const showing = input.type === 'text';
  input.type = showing ? 'password' : 'text';
  btn.textContent = showing ? 'Hiện' : 'Ẩn';
  btn.setAttribute('aria-pressed', String(!showing));
}

export async function copyCloudGistId(): Promise<void> {
  const input = document.getElementById('cloud-gist-id-input') as HTMLInputElement | null;
  const val = cleanCredential(input?.value || gistConfig.gistId);
  if (!val) {
    showToast('Chưa có Gist ID để copy!', '⚠️');
    return;
  }
  const ok = await copyToClipboard(val);
  showToast(ok ? 'Đã copy Gist ID!' : 'Không thể copy tự động, hãy bôi đen copy thủ công.', ok ? '📋' : '⚠️');
}

export function onCloudAutoSyncToggle(): void {
  const autoEl = document.getElementById('cloud-auto-sync-toggle') as HTMLInputElement | null;
  const checked = Boolean(autoEl?.checked);
  gistConfig.autoSync = checked;
  saveGistConfig();
  showToast(checked ? 'Đã bật Tự động đồng bộ Gist' : 'Đã tắt Tự động đồng bộ Gist', '☁️');
}

export function disconnectCloudSync(): void {
  if (cloudPushTimer !== null) {
    clearTimeout(cloudPushTimer);
    cloudPushTimer = null;
  }
  pendingCloudPush = false;
  hasUnsyncedChanges = false;
  gistConfig = { token: '', gistId: '', autoSync: true, lastSyncedAt: null };
  saveGistConfig();
  showModalError('');
  const checkEl = document.getElementById('cloud-token-check-result');
  if (checkEl) checkEl.classList.add('hidden');
  updateCloudModalUI();
  showToast('Đã ngắt kết nối GitHub Gist!', '🔌');
}

export function markGistDirtyAndSchedulePush(): void {
  if (!gistConfig.token || !gistConfig.gistId || !gistConfig.autoSync) return;
  hasUnsyncedChanges = true;
  if (Date.now() < rateLimitCooldownUntil) return;
  if (cloudPushTimer !== null) clearTimeout(cloudPushTimer);
  cloudPushTimer = window.setTimeout(() => {
    cloudPushTimer = null;
    void pushToCloud(false);
  }, DEBOUNCE_MS);
}

function buildGistPayload() {
  const current = storeBridge ? storeBridge.getState() : sanitizeState({});
  const sanitized = sanitizeState(current);
  return {
    description: 'EngBoost Cloud Sync Data (Auto-managed)',
    public: false,
    files: {
      [GIST_FILENAME]: {
        content: JSON.stringify(sanitized, null, 2)
      }
    }
  };
}

async function parseGitHubError(res: Response): Promise<string> {
  if (!navigator.onLine) return 'Mất kết nối mạng.';
  const body = (await res.json().catch(() => ({}))) as { message?: unknown };
  const msg = typeof body.message === 'string' ? body.message : '';
  const remaining = res.headers.get('x-ratelimit-remaining');

  if (res.status === 401) {
    return 'Token sai, thiếu ký tự hoặc đã bị thu hồi (401).';
  }
  if (res.status === 403) {
    if (msg.toLowerCase().includes('rate limit') || remaining === '0') {
      rateLimitCooldownUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
      return 'GitHub tạm giới hạn tần suất (403 Rate Limit). Tạm dừng auto-sync 60s...';
    }
    return 'Token thiếu quyền ghi Gist (403) — cần scope gist / Gists: Read and write.';
  }
  if (res.status === 404) return 'Không tìm thấy Gist ID này (404).';
  if (res.status === 422) return `Dữ liệu Gist không hợp lệ (422)${msg ? `: ${msg}` : ''}`;
  return `Lỗi ${res.status}${msg ? `: ${msg}` : ''}`;
}

export async function checkCloudToken(): Promise<void> {
  const input = document.getElementById('cloud-token-input') as HTMLInputElement | null;
  const token = cleanCredential(input?.value || gistConfig.token);
  const resultEl = document.getElementById('cloud-token-check-result');
  if (!token) {
    showToast('Vui lòng nhập Token trước khi kiểm tra!', '⚠️');
    return;
  }
  showModalError('');
  setCloudActionButtonsBusy(true, 'cloud-check-btn');
  if (resultEl) {
    resultEl.classList.remove('hidden');
    resultEl.innerHTML = `<span class="inline-flex items-center gap-1.5 text-[var(--text-muted)]">${iconSvg('refreshCw', 'w-3.5 h-3.5 animate-spin')}<span>Đang kiểm tra Token...</span></span>`;
  }
  try {
    const res = await fetchWithTimeout('https://api.github.com/user', {
      method: 'GET',
      cache: 'no-store',
      headers: getGitHubHeaders(token)
    });
    if (!res.ok) {
      const errMsg = await parseGitHubError(res);
      if (resultEl) resultEl.innerHTML = `<span class="inline-flex items-center gap-1.5 text-[var(--semantic-danger-text)] font-semibold">${iconSvg('alertCircle', 'w-3.5 h-3.5 shrink-0')}<span>${escapeHtml(errMsg)}</span></span>`;
      return;
    }
    const user = (await res.json()) as { login?: string };
    const loginSafe = escapeHtml(user?.login || 'GitHub User');
    const scopes = res.headers.get('x-oauth-scopes');
    const hasGist =
      scopes === null
        ? true
        : scopes
            .split(',')
            .map((s) => s.trim())
            .includes('gist');
    if (resultEl) {
      if (hasGist) {
        resultEl.innerHTML = `<span class="inline-flex items-center gap-1.5 text-[var(--semantic-success-text)] font-semibold">${iconSvg('checkCircle2', 'w-3.5 h-3.5 shrink-0')}<span>Tài khoản: <strong>${loginSafe}</strong> • Quyền: ${escapeHtml(scopes || 'Fine-grained')}</span></span>`;
      } else {
        resultEl.innerHTML = `<span class="inline-flex items-center gap-1.5 text-[var(--semantic-warning-text)] font-semibold">${iconSvg('alertTriangle', 'w-3.5 h-3.5 shrink-0')}<span>Tài khoản: <strong>${loginSafe}</strong> nhưng thiếu quyền <code>gist</code> (hiện có: ${escapeHtml(scopes || 'không')})</span></span>`;
      }
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Lỗi mạng';
    if (resultEl) resultEl.innerHTML = `<span class="inline-flex items-center gap-1.5 text-[var(--semantic-danger-text)] font-semibold">${iconSvg('alertCircle', 'w-3.5 h-3.5 shrink-0')}<span>Không thể kết nối GitHub (${escapeHtml(errMsg)})</span></span>`;
  } finally {
    setCloudActionButtonsBusy(false, 'cloud-check-btn');
  }
}

export async function connectAndSyncCloud(): Promise<void> {
  const tokenInput = document.getElementById('cloud-token-input') as HTMLInputElement | null;
  const gistInput = document.getElementById('cloud-gist-id-input') as HTMLInputElement | null;
  const autoInput = document.getElementById('cloud-auto-sync-toggle') as HTMLInputElement | null;

  const token = cleanCredential(tokenInput?.value);
  const gistId = cleanCredential(gistInput?.value);
  const autoSync = Boolean(autoInput?.checked);

  if (!token) {
    showToast('Vui lòng nhập GitHub Personal Access Token!', '⚠️');
    return;
  }

  showModalError('');
  gistConfig.token = token;
  gistConfig.gistId = gistId;
  gistConfig.autoSync = autoSync;
  saveGistConfig();
  updateCloudModalUI();

  if (!gistId) {
    if (isCloudSyncing) return;
    isCloudSyncing = true;
    setCloudSyncStatus('syncing');
    setCloudActionButtonsBusy(true, 'cloud-connect-btn');
    try {
      const res = await fetchWithTimeout('https://api.github.com/gists', {
        method: 'POST',
        headers: getGitHubHeaders(token, true),
        body: JSON.stringify(buildGistPayload())
      });
      if (!res.ok) throw new Error(await parseGitHubError(res));
      const data = (await res.json()) as { id?: string };
      gistConfig.gistId = cleanCredential(data.id);
      gistConfig.lastSyncedAt = new Date().toISOString();
      hasUnsyncedChanges = false;
      saveGistConfig();
      updateCloudModalUI();
      setCloudSyncStatus('synced');
      showToast('Đã tạo Secret Gist mới & đồng bộ thành công!', '🎉');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không xác định';
      setCloudSyncStatus('error');
      showModalError(msg);
      showToast(`Lỗi kết nối: ${msg}`, '❌', {
        actionLabel: 'Thử lại',
        onAction: () => void connectAndSyncCloud()
      });
    } finally {
      isCloudSyncing = false;
      setCloudActionButtonsBusy(false, 'cloud-connect-btn');
    }
  } else {
    await pullFromCloud(true, 'cloud-connect-btn');
  }
}

export async function pushToCloud(manual = false): Promise<void> {
  const token = cleanCredential(gistConfig.token);
  const gistId = cleanCredential(gistConfig.gistId);
  if (!token || !gistId) {
    if (manual) showToast('Vui lòng kết nối Token và Gist ID trước!', '⚠️');
    return;
  }
  if (!manual && Date.now() < rateLimitCooldownUntil) return;
  if (isCloudSyncing) {
    pendingCloudPush = true;
    return;
  }

  isCloudSyncing = true;
  showModalError('');
  setCloudSyncStatus('syncing');
  if (manual) setCloudActionButtonsBusy(true, 'cloud-push-btn');
  try {
    const res = await fetchWithTimeout(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      method: 'PATCH',
      headers: getGitHubHeaders(token, true),
      body: JSON.stringify(buildGistPayload())
    });
    if (!res.ok) throw new Error(await parseGitHubError(res));
    gistConfig.lastSyncedAt = new Date().toISOString();
    hasUnsyncedChanges = false;
    saveGistConfig();
    updateCloudModalUI();
    setCloudSyncStatus('synced');
    if (manual) showToast('Đã đẩy dữ liệu lên GitHub Gist thành công!', '⬆️');
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Không xác định';
    setCloudSyncStatus('error');
    showModalError(msg);
    showToast(`Lỗi đẩy Gist: ${msg}`, '❌', {
      actionLabel: 'Kiểm tra Sync',
      onAction: () => openCloudSyncModal()
    });
  } finally {
    isCloudSyncing = false;
    if (manual) setCloudActionButtonsBusy(false, 'cloud-push-btn');
    if (pendingCloudPush) {
      pendingCloudPush = false;
      markGistDirtyAndSchedulePush();
    }
  }
}

export async function pullFromCloud(manual = false, busyBtnId = 'cloud-pull-btn'): Promise<void> {
  const token = cleanCredential(gistConfig.token);
  const gistId = cleanCredential(gistConfig.gistId);
  if (!token || !gistId) {
    if (manual) showToast('Vui lòng kết nối Token và Gist ID trước!', '⚠️');
    return;
  }
  if (isCloudSyncing) return;

  isCloudSyncing = true;
  showModalError('');
  setCloudSyncStatus('syncing');
  if (manual) setCloudActionButtonsBusy(true, busyBtnId);
  let shouldPushMergedBack = false;

  try {
    const res = await fetchWithTimeout(`https://api.github.com/gists/${encodeURIComponent(gistId)}`, {
      method: 'GET',
      cache: 'no-store',
      headers: getGitHubHeaders(token)
    });
    if (!res.ok) throw new Error(await parseGitHubError(res));
    const data = (await res.json()) as { files?: Record<string, { content?: string }> };
    const fileObj = data.files?.[GIST_FILENAME];
    if (fileObj && typeof fileObj.content === 'string' && fileObj.content.trim()) {
      const remoteState = sanitizeState(JSON.parse(fileObj.content));
      const localState = storeBridge ? storeBridge.getState() : sanitizeState({});
      const merged = mergeAppStates(localState, remoteState);
      shouldPushMergedBack = !areStatesEqualIgnoringTimestamp(merged, remoteState);
      storeBridge?.replaceStateFromCloud(merged);
    } else {
      shouldPushMergedBack = true;
    }

    gistConfig.lastSyncedAt = new Date().toISOString();
    hasUnsyncedChanges = shouldPushMergedBack;
    saveGistConfig();
    updateCloudModalUI();
    setCloudSyncStatus('synced');
    if (manual) showToast('Đã kéo & gộp dữ liệu từ GitHub Gist thành công!', '⬇️');
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Không xác định';
    setCloudSyncStatus('error');
    showModalError(msg);
    if (manual) {
      showToast(`Lỗi kéo Gist: ${msg}`, '❌', {
        actionLabel: 'Thử lại',
        onAction: () => void pullFromCloud(true)
      });
    }
  } finally {
    isCloudSyncing = false;
    if (manual) setCloudActionButtonsBusy(false, busyBtnId);
    if (pendingCloudPush || (shouldPushMergedBack && gistConfig.autoSync)) {
      pendingCloudPush = false;
      markGistDirtyAndSchedulePush();
    }
  }
}

export function isGistConnectedAndAuto(): boolean {
  return Boolean(gistConfig.token && gistConfig.gistId && gistConfig.autoSync);
}

export function flushGistIfDirty(): void {
  if (!isGistConnectedAndAuto() || !hasUnsyncedChanges) return;
  if (cloudPushTimer !== null) {
    clearTimeout(cloudPushTimer);
    cloudPushTimer = null;
  }
  void pushToCloud(false);
}
