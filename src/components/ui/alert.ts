import { escapeAttr, escapeHtml } from '../../utils/helpers';
import { iconSvg, type IconName } from '../../utils/icons';
import { Button } from './button';
import { cn } from './cn';

export type AlertVariant = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

export interface AlertProps {
  title?: string;
  message: string;
  variant?: AlertVariant;
  actionLabel?: string;
  actionOnClick?: string;
  className?: string;
}

const ALERT_ICON: Record<AlertVariant, IconName> = {
  neutral: 'info',
  accent: 'sparkles',
  success: 'checkCircle2',
  warning: 'alertTriangle',
  danger: 'alertCircle'
};

export function Alert(props: AlertProps): string {
  const { title, message, variant = 'neutral', actionLabel, actionOnClick, className } = props;
  const role = variant === 'danger' || variant === 'warning' ? 'alert' : 'status';
  return `
    <div role="${role}" class="${escapeAttr(cn('ui-alert', `ui-alert-${variant}`, className))}">
      <span class="shrink-0 mt-0.5">${iconSvg(ALERT_ICON[variant], 'w-4 h-4')}</span>
      <div class="flex-1 min-w-0 eb-break-safe">
        ${title ? `<div class="font-bold mb-0.5">${escapeHtml(title)}</div>` : ''}
        <div>${escapeHtml(message)}</div>
      </div>
      ${
        actionLabel && actionOnClick
          ? Button({ label: actionLabel, variant: 'secondary', size: 'sm', onClickAttr: actionOnClick, className: 'shrink-0' })
          : ''
      }
    </div>
  `;
}
