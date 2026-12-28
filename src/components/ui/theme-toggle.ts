import { useTheme, type ThemeMode, type ThemeSnapshot } from '../../hooks/use-theme';
import { escapeAttr } from '../../utils/helpers';
import { iconSvg, type IconName } from '../../utils/icons';

const MODE_META: Record<ThemeMode, { icon: IconName; label: string; short: string }> = {
  light: { icon: 'sun', label: 'Giao diện Sáng', short: 'Sáng' },
  dark: { icon: 'moon', label: 'Giao diện Tối', short: 'Tối' },
  system: { icon: 'monitor', label: 'Giao diện theo Hệ thống', short: 'Hệ thống' }
};

/**
 * Render a 3-way segmented ThemeToggle (Light / Dark / System) for desktop
 * and a compact cycling ThemeToggle button for mobile headers.
 */
export function renderThemeToggleSegmented(snapshot: ThemeSnapshot): string {
  const modes: ThemeMode[] = ['light', 'dark', 'system'];
  return `
    <div class="nested-frame-sm inline-flex items-center gap-0.5 ui-control-md" role="group" aria-label="Chế độ giao diện Sáng, Tối hoặc Hệ thống">
      ${modes
        .map((m) => {
          const active = snapshot.mode === m;
          const meta = MODE_META[m];
          const cls = active
            ? 'nested-inner w-7 h-7 inline-flex items-center justify-center bg-[var(--bg-surface)] text-[var(--accent-brand)] shadow-xs transition'
            : 'nested-inner w-7 h-7 inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition';
          return `<button type="button" onclick="setAppThemeMode('${m}')" aria-pressed="${String(active)}" aria-label="${escapeAttr(meta.label)}" title="${escapeAttr(meta.label)}" class="${cls}">${iconSvg(meta.icon, 'w-3.5 h-3.5')}</button>`;
        })
        .join('')}
    </div>
  `;
}

export function renderThemeToggleCompact(snapshot: ThemeSnapshot): string {
  const meta = MODE_META[snapshot.mode];
  return `
    <button type="button" onclick="cycleAppThemeMode()" class="ui-btn ui-btn-secondary ui-btn-icon" aria-label="${escapeAttr(`${meta.label} (nhấn để đổi)` )}" title="${escapeAttr(`${meta.label} — nhấn để chuyển Sáng / Tối / Hệ thống`)}">
      ${iconSvg(meta.icon, 'w-4 h-4')}
    </button>
  `;
}

/**
 * Bind ThemeToggle into `#theme-toggle-desktop` and `#theme-toggle-mobile` containers.
 */
export function mountThemeToggles(onModeChanged?: (snapshot: ThemeSnapshot) => void): () => void {
  const theme = useTheme();
  return theme.subscribe((snapshot) => {
    const desktopSlot = document.getElementById('theme-toggle-desktop');
    const mobileSlot = document.getElementById('theme-toggle-mobile');
    if (desktopSlot) desktopSlot.innerHTML = renderThemeToggleSegmented(snapshot);
    if (mobileSlot) mobileSlot.innerHTML = renderThemeToggleCompact(snapshot);
    onModeChanged?.(snapshot);
  });
}
