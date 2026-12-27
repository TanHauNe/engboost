// @ts-check
/**
 * GitHub Secret Gist Cloud Sync engine.
 * - Credentials stored strictly in localStorage ('engboost_gist_config'), NEVER in appState or backup files
 * - Dirty flag prevents unnecessary PATCH calls on tab hide
 * - 5s debounce + mutex + pendingPush queue + 60s Rate Limit cooldown + 15s network timeout
 * - Exact GitHub API error reporting + Token/Scope checker + convergence pushback after merge
 */
(function initEngBoostCloudSync(root) {
  'use strict';

  const GIST_CONFIG_KEY = 'engboost_gist_config';
  const GIST_FILENAME = 'engboost_sync_data.json';
  const DEBOUNCE_MS = 5000;
  const FETCH_TIMEOUT_MS = 15000;
  const RATE_LIMIT_COOLDOWN_MS = 60000;

  let gistConfig = { token: '', gistId: '', autoSync: true, lastSyncedAt: null };
  /** @type {number | null} */
  let cloudPushTimer = null;
  let isCloudSyncing = false;
  let pendingCloudPush = false;
  let hasUnsyncedChanges = false;
  let rateLimitCooldownUntil = 0;

  /** @type {{ getState: () => any, replaceStateFromCloud: (next: any) => void } | null} */
  let storeBridge = null;

  function utils() { return root.EngBoostUtils; }
  function stateMod() { return root.EngBoostState; }
  function ui() { return root.EngBoostUI; }

  function bindStore(bridge) {
    storeBridge = bridge;
  }

  function loadGistConfig() {
    try {
      const raw = localStorage.getItem(GIST_CONFIG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        gistConfig = {
          token: utils().cleanCredential(parsed.token),
          gistId: utils().cleanCredential(parsed.gistId),
          autoSync: parsed.autoSync !== undefined ? Boolean(parsed.autoSync) : true,
          lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null
        };
      }
    } catch (err) {
      console.warn('loadGistConfig error:', err);
    }
    return gistConfig;
  }

  function saveGistConfig() {
    try {
      localStorage.setItem(GIST_CONFIG_KEY, JSON.stringify(gistConfig));
    } catch (err) {
      console.warn('saveGistConfig error:', err);
    }
  }

  function getGitHubHeaders(token, includeJson = false) {
    /** @type {Record<string, string>} */
    const headers = {
      'Authorization': `Bearer ${utils().cleanCredential(token)}`,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (includeJson) headers['Content-Type'] = 'application/json';
    return headers;
  }

  async function fetchWithTimeout(url, options = {}) {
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

  function setCloudSyncStatus(status) {
    const modalDot = document.getElementById('cloud-modal-dot');
    const headerBtn = document.getElementById('cloud-sync-header-btn');
    const labelMap = {
      disconnected: 'Cloud Sync: Chưa kết nối',
      synced: 'Cloud Sync: Đã đồng bộ',
      syncing: 'Cloud Sync: Đang đồng bộ...',
      error: 'Cloud Sync: Có lỗi đồng bộ'
    };
    const clsMap = {
      disconnected: 'bg-slate-400',
      synced: 'bg-emerald-500',
      syncing: 'bg-amber-400 animate-pulse',
      error: 'bg-rose-500'
    };
    const colorCls = clsMap[status] || clsMap.disconnected;
    document.querySelectorAll('#cloud-sync-dot, .cloud-sync-dot-mirror').forEach(el => {
      el.className = `w-2 h-2 rounded-full shrink-0 ${colorCls}`;
    });
    if (modalDot) modalDot.className = `w-2.5 h-2.5 rounded-full shrink-0 ${colorCls}`;
    if (headerBtn) headerBtn.setAttribute('aria-label', labelMap[status] || labelMap.disconnected);
  }

  function setCloudActionButtonsBusy(busy, activeBtnId = '') {
    const ids = ['cloud-connect-btn', 'cloud-pull-btn', 'cloud-push-btn', 'cloud-check-btn'];
    ids.forEach(id => {
      const btn = /** @type {HTMLButtonElement | null} */ (document.getElementById(id));
      if (!btn) return;
      if (id === activeBtnId) {
        ui().setButtonLoading(btn, busy, 'Đang đồng bộ...');
      } else {
        btn.disabled = busy;
      }
    });
  }

  function showModalError(message) {
    const box = document.getElementById('cloud-error-banner');
    if (!box) return;
    if (!message) {
      box.classList.add('hidden');
      box.textContent = '';
      return;
    }
    box.textContent = `❌ ${message}`;
    box.classList.remove('hidden');
  }

  function updateCloudModalUI() {
    const tokenEl = /** @type {HTMLInputElement | null} */ (document.getElementById('cloud-token-input'));
    const gistEl = /** @type {HTMLInputElement | null} */ (document.getElementById('cloud-gist-id-input'));
    const autoEl = /** @type {HTMLInputElement | null} */ (document.getElementById('cloud-auto-sync-toggle'));
    const lastEl = document.getElementById('cloud-last-synced-text');
    if (tokenEl) tokenEl.value = gistConfig.token || '';
    if (gistEl) gistEl.value = gistConfig.gistId || '';
    if (autoEl) autoEl.checked = gistConfig.autoSync !== false;
    if (lastEl) {
      lastEl.textContent = gistConfig.lastSyncedAt
        ? `Đồng bộ gần nhất: ${new Date(gistConfig.lastSyncedAt).toLocaleString('vi-VN')}`
        : 'Chưa đồng bộ lần nào';
    }
    if (!gistConfig.token || !gistConfig.gistId) {
      setCloudSyncStatus('disconnected');
    } else if (!isCloudSyncing) {
      setCloudSyncStatus('synced');
    }
  }

  function openCloudSyncModal() {
    loadGistConfig();
    showModalError('');
    updateCloudModalUI();
    ui().openModal('cloud-sync-modal');
  }

  function closeCloudSyncModal() {
    ui().closeModal('cloud-sync-modal');
  }

  function toggleCloudTokenVisibility() {
    const input = /** @type {HTMLInputElement | null} */ (document.getElementById('cloud-token-input'));
    const btn = document.getElementById('cloud-token-toggle-btn');
    if (!input || !btn) return;
    const showing = input.type === 'text';
    input.type = showing ? 'password' : 'text';
    btn.textContent = showing ? 'Hiện' : 'Ẩn';
    btn.setAttribute('aria-pressed', String(!showing));
  }

  async function copyCloudGistId() {
    const input = /** @type {HTMLInputElement | null} */ (document.getElementById('cloud-gist-id-input'));
    const val = utils().cleanCredential(input?.value || gistConfig.gistId);
    if (!val) {
      ui().showToast('Chưa có Gist ID để copy!', '⚠️');
      return;
    }
    const ok = await utils().copyToClipboard(val);
    ui().showToast(ok ? 'Đã copy Gist ID!' : 'Không thể copy tự động, hãy bôi đen copy thủ công.', ok ? '📋' : '⚠️');
  }

  function onCloudAutoSyncToggle() {
    const autoEl = /** @type {HTMLInputElement | null} */ (document.getElementById('cloud-auto-sync-toggle'));
    const checked = Boolean(autoEl?.checked);
    gistConfig.autoSync = checked;
    saveGistConfig();
    ui().showToast(checked ? 'Đã bật Tự động đồng bộ' : 'Đã tắt Tự động đồng bộ', '☁️');
  }

  function disconnectCloudSync() {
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
    ui().showToast('Đã ngắt kết nối Cloud Sync!', '🔌');
  }

  function markDirtyAndSchedulePush() {
    hasUnsyncedChanges = true;
    if (!gistConfig.token || !gistConfig.gistId || !gistConfig.autoSync) return;
    if (Date.now() < rateLimitCooldownUntil) return;
    if (cloudPushTimer !== null) clearTimeout(cloudPushTimer);
    cloudPushTimer = window.setTimeout(() => {
      cloudPushTimer = null;
      pushToCloud(false);
    }, DEBOUNCE_MS);
  }

  function buildGistPayload() {
    const current = storeBridge ? storeBridge.getState() : stateMod().createDefaultState();
    const sanitized = stateMod().sanitizeState(current);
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

  async function parseGitHubError(res) {
    if (!navigator.onLine) return 'Mất kết nối mạng.';
    const body = await res.json().catch(() => ({}));
    const msg = body && typeof body.message === 'string' ? body.message : '';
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
    if (res.status === 404) {
      return 'Không tìm thấy Gist ID này (404).';
    }
    if (res.status === 422) {
      return `Dữ liệu Gist không hợp lệ (422)${msg ? `: ${msg}` : ''}`;
    }
    return `Lỗi ${res.status}${msg ? `: ${msg}` : ''}`;
  }

  async function checkCloudToken() {
    const input = /** @type {HTMLInputElement | null} */ (document.getElementById('cloud-token-input'));
    const token = utils().cleanCredential(input?.value || gistConfig.token);
    const resultEl = document.getElementById('cloud-token-check-result');
    if (!token) {
      ui().showToast('Vui lòng nhập Token trước khi kiểm tra!', '⚠️');
      return;
    }
    showModalError('');
    setCloudActionButtonsBusy(true, 'cloud-check-btn');
    if (resultEl) {
      resultEl.classList.remove('hidden');
      resultEl.textContent = '⏳ Đang kiểm tra Token...';
    }
    try {
      const res = await fetchWithTimeout('https://api.github.com/user', {
        method: 'GET',
        cache: 'no-store',
        headers: getGitHubHeaders(token)
      });
      if (!res.ok) {
        const errMsg = await parseGitHubError(res);
        if (resultEl) resultEl.innerHTML = `<span class="text-rose-500 font-semibold">❌ ${utils().escapeHtml(errMsg)}</span>`;
        return;
      }
      const user = await res.json();
      const loginSafe = utils().escapeHtml(user?.login || 'GitHub User');
      const scopes = res.headers.get('x-oauth-scopes');
      const hasGist = scopes === null
        ? true
        : scopes.split(',').map(s => s.trim()).includes('gist');
      if (resultEl) {
        if (hasGist) {
          const scopeLabel = utils().escapeHtml(scopes || 'Fine-grained');
          resultEl.innerHTML = `<span class="text-emerald-600 dark:text-emerald-400 font-semibold">✅ Tài khoản: <strong>${loginSafe}</strong> • Quyền: ${scopeLabel}</span>`;
        } else {
          const scopeLabel = utils().escapeHtml(scopes || 'không');
          resultEl.innerHTML = `<span class="text-amber-600 dark:text-amber-400 font-semibold">⚠️ Tài khoản: <strong>${loginSafe}</strong> nhưng thiếu quyền <code>gist</code> (hiện có: ${scopeLabel})</span>`;
        }
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Lỗi mạng';
      if (resultEl) resultEl.innerHTML = `<span class="text-rose-500 font-semibold">❌ Không thể kết nối GitHub (${utils().escapeHtml(errMsg)})</span>`;
    } finally {
      setCloudActionButtonsBusy(false, 'cloud-check-btn');
    }
  }

  async function connectAndSyncCloud() {
    const tokenInput = /** @type {HTMLInputElement | null} */ (document.getElementById('cloud-token-input'));
    const gistInput = /** @type {HTMLInputElement | null} */ (document.getElementById('cloud-gist-id-input'));
    const autoInput = /** @type {HTMLInputElement | null} */ (document.getElementById('cloud-auto-sync-toggle'));

    const token = utils().cleanCredential(tokenInput?.value);
    const gistId = utils().cleanCredential(gistInput?.value);
    const autoSync = Boolean(autoInput?.checked);

    if (!token) {
      ui().showToast('Vui lòng nhập GitHub Personal Access Token!', '⚠️');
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
        const data = await res.json();
        gistConfig.gistId = utils().cleanCredential(data.id);
        gistConfig.lastSyncedAt = new Date().toISOString();
        hasUnsyncedChanges = false;
        saveGistConfig();
        updateCloudModalUI();
        setCloudSyncStatus('synced');
        ui().showToast('Đã tạo Secret Gist mới & đồng bộ thành công!', '🎉');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Không xác định';
        setCloudSyncStatus('error');
        showModalError(msg);
        ui().showToast(`Lỗi kết nối: ${msg}`, '❌', {
          actionLabel: 'Thử lại',
          onAction: () => connectAndSyncCloud()
        });
      } finally {
        isCloudSyncing = false;
        setCloudActionButtonsBusy(false, 'cloud-connect-btn');
      }
    } else {
      await pullFromCloud(true, 'cloud-connect-btn');
    }
  }

  async function pushToCloud(manual = false) {
    const token = utils().cleanCredential(gistConfig.token);
    const gistId = utils().cleanCredential(gistConfig.gistId);
    if (!token || !gistId) {
      if (manual) ui().showToast('Vui lòng kết nối Token và Gist ID trước!', '⚠️');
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
      if (manual) ui().showToast('Đã đẩy dữ liệu lên Cloud thành công!', '⬆️');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không xác định';
      setCloudSyncStatus('error');
      showModalError(msg);
      ui().showToast(`Lỗi đẩy Cloud: ${msg}`, '❌', {
        actionLabel: 'Kiểm tra Sync',
        onAction: () => openCloudSyncModal()
      });
    } finally {
      isCloudSyncing = false;
      if (manual) setCloudActionButtonsBusy(false, 'cloud-push-btn');
      if (pendingCloudPush) {
        pendingCloudPush = false;
        markDirtyAndSchedulePush();
      }
    }
  }

  async function pullFromCloud(manual = false, busyBtnId = 'cloud-pull-btn') {
    const token = utils().cleanCredential(gistConfig.token);
    const gistId = utils().cleanCredential(gistConfig.gistId);
    if (!token || !gistId) {
      if (manual) ui().showToast('Vui lòng kết nối Token và Gist ID trước!', '⚠️');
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
      const data = await res.json();
      const fileObj = data.files && data.files[GIST_FILENAME];
      if (fileObj && typeof fileObj.content === 'string' && fileObj.content.trim()) {
        const remoteState = stateMod().sanitizeState(JSON.parse(fileObj.content));
        const localState = storeBridge ? storeBridge.getState() : stateMod().createDefaultState();
        const merged = stateMod().mergeAppStates(localState, remoteState);
        shouldPushMergedBack = !stateMod().areStatesEqualIgnoringTimestamp(merged, remoteState);
        if (storeBridge) storeBridge.replaceStateFromCloud(merged);
      } else {
        shouldPushMergedBack = true;
      }

      gistConfig.lastSyncedAt = new Date().toISOString();
      hasUnsyncedChanges = shouldPushMergedBack;
      saveGistConfig();
      updateCloudModalUI();
      setCloudSyncStatus('synced');
      if (manual) ui().showToast('Đã kéo & gộp dữ liệu từ Cloud thành công!', '⬇️');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không xác định';
      setCloudSyncStatus('error');
      showModalError(msg);
      if (manual) {
        ui().showToast(`Lỗi kéo Cloud: ${msg}`, '❌', {
          actionLabel: 'Thử lại',
          onAction: () => pullFromCloud(true)
        });
      }
    } finally {
      isCloudSyncing = false;
      if (manual) setCloudActionButtonsBusy(false, busyBtnId);
      if (pendingCloudPush || (shouldPushMergedBack && gistConfig.autoSync)) {
        pendingCloudPush = false;
        markDirtyAndSchedulePush();
      }
    }
  }

  function initAutoSyncListeners() {
    document.addEventListener('visibilitychange', () => {
      if (!gistConfig.token || !gistConfig.gistId || !gistConfig.autoSync) return;
      if (document.visibilityState === 'hidden') {
        if (hasUnsyncedChanges) {
          if (cloudPushTimer !== null) {
            clearTimeout(cloudPushTimer);
            cloudPushTimer = null;
          }
          pushToCloud(false);
        }
      } else if (document.visibilityState === 'visible') {
        pullFromCloud(false);
      }
    });

    window.addEventListener('online', () => {
      if (gistConfig.token && gistConfig.gistId && gistConfig.autoSync) {
        if (hasUnsyncedChanges) pushToCloud(false);
        else pullFromCloud(false);
      }
    });
  }

  root.EngBoostCloudSync = {
    bindStore,
    loadGistConfig,
    updateCloudModalUI,
    openCloudSyncModal,
    closeCloudSyncModal,
    toggleCloudTokenVisibility,
    copyCloudGistId,
    onCloudAutoSyncToggle,
    disconnectCloudSync,
    markDirtyAndSchedulePush,
    checkCloudToken,
    connectAndSyncCloud,
    pushToCloud,
    pullFromCloud,
    initAutoSyncListeners,
    isConnectedAndAuto: () => Boolean(gistConfig.token && gistConfig.gistId && gistConfig.autoSync)
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
