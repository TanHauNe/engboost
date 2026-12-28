import { escapeAttr, escapeHtml } from '../../utils/helpers';
import { cn } from './cn';

export type BadgeVariant = 'neutral' | 'brand' | 'accent' | 'success' | 'warning' | 'danger' | 'glass';

export interface BadgeProps {
  text: string;
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  dot?: boolean;
  tabularNums?: boolean;
  id?: string;
  className?: string;
}

const VARIANT_MAP: Record<BadgeVariant, string> = {
  neutral: 'eb-badge-neutral',
  brand: 'eb-badge-brand',
  accent: 'eb-badge-brand',
  success: 'eb-badge-success',
  warning: 'eb-badge-warning',
  danger: 'eb-badge-danger',
  glass: 'eb-badge-glass'
};

export function Badge(props: BadgeProps): string {
  const { text, variant = 'neutral', size = 'md', dot = false, tabularNums = false, id, className } = props;
  const cls = cn(
    'eb-badge',
    size === 'sm' && 'eb-badge-sm',
    VARIANT_MAP[variant],
    tabularNums && 'num',
    className
  );
  const idAttr = id ? ` id="${escapeAttr(id)}"` : '';
  const dotHtml = dot ? '<span class="w-1.5 h-1.5 rounded-full bg-current shrink-0" aria-hidden="true"></span>' : '';
  return `<span${idAttr} class="${escapeAttr(cls)}">${dotHtml}<span>${escapeHtml(text)}</span></span>`;
}
