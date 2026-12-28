import { escapeAttr, escapeHtml } from '../../utils/helpers';
import { iconSvg, type IconName } from '../../utils/icons';
import { Button, type ButtonProps } from './button';
import { cn } from './cn';

export interface EmptyStateProps {
  icon?: IconName;
  emoji?: string;
  title: string;
  description: string;
  actions?: readonly ButtonProps[];
  className?: string;
}

export function EmptyState(props: EmptyStateProps): string {
  const { icon, emoji, title, description, actions = [], className } = props;
  const media = icon
    ? `<div class="w-11 h-11 rounded-2xl bg-[var(--bg-surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-muted)] flex items-center justify-center mx-auto">${iconSvg(icon, 'w-5 h-5')}</div>`
    : `<div class="text-3xl" aria-hidden="true">${escapeHtml(emoji || '📭')}</div>`;

  const actionsHtml =
    actions.length > 0
      ? `<div class="pt-1 flex flex-wrap items-center justify-center gap-2">${actions.map((a) => Button(a)).join('')}</div>`
      : '';

  return `
    <div class="${escapeAttr(cn('ui-card text-center py-10 px-5 space-y-3', className))}">
      ${media}
      <div class="space-y-1 max-w-md mx-auto">
        <h3 class="type-h3">${escapeHtml(title)}</h3>
        <p class="type-caption measure mx-auto">${escapeHtml(description)}</p>
      </div>
      ${actionsHtml}
    </div>
  `;
}
