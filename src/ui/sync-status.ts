import { Alert, Badge, Button, closeModal, openModal } from '../components/ui';
import type { OutboxItem } from '../services/offline-db.service';
import { appStore } from '../store/app.store';
import { escapeAttr, escapeHtml } from '../utils/helpers';
import { iconSvg } from '../utils/icons';

function formatEntityLabel(item: OutboxItem): string {
  const opMap: Record<OutboxItem['operation'], string> = {
    create: 'Thêm mới',
    update: 'Cập nhật',
    delete: 'Xóa'
  };
  const entityMap: Record<OutboxItem['entity'], string> = {
    vocab: 'Từ vựng',
    status: 'Trạng thái từ',
    daily: 'Kỷ luật ngày',
    grammar: 'Ngữ pháp',
    mistake: 'Lỗi sai',
    settings: 'Cài đặt',
    state: 'Tiến độ'
  };
  const detail = typeof item.payload.term === 'string' && item.payload.term
    ? `: ${item.payload.term}`
    : '';
  return `${opMap[item.operation]} ${entityMap[item.entity]}${detail}`;
}

export function renderNetworkSyncUI(): void {
  const { authUser, isOnline, syncStatus, outboxItems, backgroundRefetching, sessionExpired } = appStore.getState();
  const desktopSlot = document.getElementById('sync-status-desktop');
  const mobileSlot = document.getElementById('sync-status-mobile');

  if (!authUser && isOnline && outboxItems.length === 0) {
    if (desktopSlot) desktopSlot.innerHTML = '';
    if (mobileSlot) mobileSlot.innerHTML = '';
    return;
  }

  const pendingCount = outboxItems.filter((it) => it.status === 'pending' || it.status === 'syncing').length;
  const failedCount = outboxItems.filter((it) => it.status === 'failed').length;
  const conflictCount = outboxItems.filter((it) => it.status === 'conflict').length;

  let badgeText = 'Đã đồng bộ';
  let badgeCls = 'eb-badge-success';
  let iconName: 'wifi' | 'wifiOff' | 'refreshCw' | 'alertTriangle' | 'alertCircle' = 'wifi';

  if (sessionExpired || syncStatus === 'auth_expired') {
    badgeText = 'Hết phiên (401)';
    badgeCls = 'eb-badge-danger';
    iconName = 'alertCircle';
  } else if (conflictCount > 0) {
    badgeText = `Xung đột (${conflictCount})`;
    badgeCls = 'eb-badge-warning';
    iconName = 'alertTriangle';
  } else if (failedCount > 0) {
    badgeText = `Lỗi đồng bộ (${failedCount})`;
    badgeCls = 'eb-badge-danger';
    iconName = 'alertCircle';
  } else if (!isOnline) {
    badgeText = pendingCount > 0 ? `Ngoại tuyến • Chờ (${pendingCount})` : 'Ngoại tuyến';
    badgeCls = 'eb-badge-warning';
    iconName = 'wifiOff';
  } else if (pendingCount > 0) {
    badgeText = `Chờ đồng bộ (${pendingCount})`;
    badgeCls = 'eb-badge-warning';
    iconName = 'refreshCw';
  } else if (backgroundRefetching || syncStatus === 'syncing') {
    badgeText = 'Đang đồng bộ...';
    badgeCls = 'eb-badge-brand';
    iconName = 'refreshCw';
  }

  const desktopHtml = `
    <button type="button" id="sync-status-trigger-desktop" data-testid="sync-status-badge" onclick="openSyncQueueModal()" class="ui-btn ui-btn-secondary ui-btn-md gap-1.5" aria-label="Trạng thái mạng và hàng đợi đồng bộ: ${escapeAttr(badgeText)}">
      ${iconSvg(iconName, `w-3.5 h-3.5 ${syncStatus === 'syncing' || backgroundRefetching ? 'animate-spin' : ''}`)}
      <span class="eb-badge eb-badge-sm ${badgeCls} num">${escapeHtml(badgeText)}</span>
    </button>
  `;

  const mobileHtml = `
    <button type="button" id="sync-status-trigger-mobile" data-testid="sync-status-badge-mobile" onclick="openSyncQueueModal()" class="ui-btn ui-btn-secondary ui-btn-sm ui-control-md px-2 gap-1" aria-label="Trạng thái mạng và hàng đợi đồng bộ: ${escapeAttr(badgeText)}">
      ${iconSvg(iconName, `w-3.5 h-3.5 ${syncStatus === 'syncing' || backgroundRefetching ? 'animate-spin' : ''}`)}
      ${pendingCount + failedCount + conflictCount > 0 ? `<span class="eb-badge eb-badge-sm ${badgeCls} num">${pendingCount + failedCount + conflictCount}</span>` : ''}
    </button>
  `;

  if (desktopSlot) desktopSlot.innerHTML = desktopHtml;
  if (mobileSlot) mobileSlot.innerHTML = mobileHtml;

  const sessionBanner = document.getElementById('session-expired-banner');
  if (sessionBanner) {
    if (sessionExpired) {
      sessionBanner.innerHTML = Alert({
        variant: 'danger',
        title: 'Phiên đăng nhập đã hết hạn (401)',
        message: 'Hàng đợi đồng bộ đang tạm dừng an toàn. Vui lòng đăng nhập lại để tiếp tục đồng bộ.',
        actionLabel: 'Đăng nhập lại',
        actionOnClick: "openAuthModal('login')"
      });
      sessionBanner.classList.remove('hidden');
    } else {
      sessionBanner.innerHTML = '';
      sessionBanner.classList.add('hidden');
    }
  }
}

export function openSyncQueueModal(): void {
  renderSyncQueueModalContent();
  openModal('sync-queue-modal');
}

export function closeSyncQueueModal(): void {
  closeModal('sync-queue-modal');
}

export function renderSyncQueueModalContent(): void {
  const wrap = document.getElementById('sync-queue-modal-body');
  if (!wrap) return;

  const { authUser, isOnline, outboxItems, sessionExpired, syncError, lastSyncedAt } = appStore.getState();

  const banners: string[] = [];
  if (sessionExpired) {
    banners.push(
      Alert({
        variant: 'danger',
        title: 'Phiên đăng nhập đã hết hạn (401)',
        message: syncError || 'Hàng đợi đồng bộ đang tạm dừng an toàn. Vui lòng đăng nhập lại để tiếp tục gửi thay đổi.',
        actionLabel: 'Đăng nhập lại',
        actionOnClick: "closeSyncQueueModal(); openAuthModal('login')"
      })
    );
  } else if (!isOnline) {
    banners.push(
      Alert({
        variant: 'warning',
        title: 'Đang hoạt động ngoại tuyến (Offline)',
        message: 'Mọi thay đổi bạn thực hiện được lưu ngay vào IndexedDB cục bộ và sẽ tự đồng bộ khi có mạng trở lại.'
      })
    );
  }

  const listHtml =
    outboxItems.length === 0
      ? `
        <div class="ui-card-inset p-4 text-center space-y-1">
          <div class="text-sm font-bold text-[var(--semantic-success-text)] inline-flex items-center justify-center gap-1.5">${iconSvg('checkCircle2', 'w-4 h-4')}<span>Hàng đợi trống — Tất cả đã đồng bộ</span></div>
          <div class="type-caption num">${lastSyncedAt ? `Lần đồng bộ gần nhất: ${new Date(lastSyncedAt).toLocaleString('vi-VN')}` : 'Sẵn sàng đồng bộ tự động'}</div>
        </div>
      `
      : `
        <div class="space-y-2 max-h-72 overflow-y-auto pr-1" data-testid="outbox-list">
          ${outboxItems
            .map((item) => {
              const statusBadge =
                item.status === 'failed'
                  ? Badge({ text: 'Lỗi đồng bộ', variant: 'danger', size: 'sm' })
                  : item.status === 'conflict'
                    ? Badge({ text: 'Xung đột', variant: 'warning', size: 'sm' })
                    : item.status === 'syncing'
                      ? Badge({ text: 'Đang gửi...', variant: 'brand', size: 'sm' })
                      : Badge({ text: 'Chờ đồng bộ', variant: 'warning', size: 'sm' });

              return `
                <div class="ui-card-inset p-3 space-y-2" data-outbox-id="${escapeAttr(item.id)}" data-outbox-status="${escapeAttr(item.status)}">
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <div class="text-xs font-bold eb-break-safe">${escapeHtml(formatEntityLabel(item))}</div>
                      <div class="type-caption num">Lần thử: ${item.retryCount} • ${new Date(item.updatedAt).toLocaleTimeString('vi-VN')}</div>
                    </div>
                    ${statusBadge}
                  </div>
                  ${item.lastError ? `<div class="text-[11px] text-[var(--semantic-danger-text)] eb-break-safe">${escapeHtml(item.lastError)}</div>` : ''}
                  <div class="flex flex-wrap justify-end gap-1.5">
                    ${Button({
                      label: 'Thử lại',
                      variant: 'secondary',
                      size: 'sm',
                      icon: 'refreshCw',
                      onClickAttr: `handleRetryOutboxItem('${escapeAttr(item.id)}')`
                    })}
                    ${Button({
                      label: 'Bỏ thay đổi',
                      variant: 'danger',
                      size: 'sm',
                      icon: 'trash2',
                      onClickAttr: `handleDiscardOutboxItem('${escapeAttr(item.id)}')`
                    })}
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;

  wrap.innerHTML = `
    ${banners.join('')}
    <div class="flex items-center justify-between gap-2 text-xs">
      <span class="font-semibold text-[var(--text-secondary)]">Tài khoản: <strong>${escapeHtml(authUser?.email || 'Chế độ khách')}</strong></span>
      <span class="eb-badge eb-badge-sm ${isOnline ? 'eb-badge-success' : 'eb-badge-warning'}">${isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}</span>
    </div>
    ${listHtml}
    <div class="flex justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
      ${Button({ label: 'Đóng', variant: 'secondary', size: 'md', onClickAttr: 'closeSyncQueueModal()' })}
      ${
        authUser
          ? Button({
              label: 'Đồng bộ ngay',
              variant: 'primary',
              size: 'md',
              icon: 'refreshCw',
              disabled: !isOnline || sessionExpired,
              onClickAttr: 'handleSyncNowFromModal()'
            })
          : ''
      }
    </div>
  `;
}

export async function handleSyncNowFromModal(): Promise<void> {
  await appStore.getState().flushOutboxNow({ manual: true, forceIgnoreBackoff: true });
  renderSyncQueueModalContent();
}

export async function handleRetryOutboxItem(itemId: string): Promise<void> {
  await appStore.getState().retryOutboxItemById(itemId);
  renderSyncQueueModalContent();
}

export async function handleDiscardOutboxItem(itemId: string): Promise<void> {
  await appStore.getState().discardOutboxItemById(itemId);
  renderSyncQueueModalContent();
}
