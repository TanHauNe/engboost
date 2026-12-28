import { escapeAttr, escapeHtml } from '../../utils/helpers';
import { cn } from './cn';

export interface CardProps {
  children: string;
  framed?: boolean;
  className?: string;
  as?: 'div' | 'article' | 'section';
}

export function Card({ children, framed = false, className, as = 'div' }: CardProps): string {
  if (framed) {
    return `<${as} class="${escapeAttr(cn('nested-frame', className))}"><div class="ui-card nested-inner border-0">${children}</div></${as}>`;
  }
  return `<${as} class="${escapeAttr(cn('ui-card', className))}">${children}</${as}>`;
}

export function CardInset({ children, className }: { children: string; className?: string }): string {
  return `<div class="${escapeAttr(cn('ui-card-inset p-3', className))}">${children}</div>`;
}

export function CardHeader({ children, className }: { children: string; className?: string }): string {
  return `<div class="${escapeAttr(cn('flex items-start justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-5', className))}">${children}</div>`;
}

export function CardTitle({ text, className }: { text: string; className?: string }): string {
  return `<h3 class="${escapeAttr(cn('type-h3 eb-break-safe', className))}">${escapeHtml(text)}</h3>`;
}

export function CardDescription({ text, className }: { text: string; className?: string }): string {
  return `<p class="${escapeAttr(cn('type-caption measure mt-1 eb-break-safe', className))}">${escapeHtml(text)}</p>`;
}

export function CardContent({ children, className }: { children: string; className?: string }): string {
  return `<div class="${escapeAttr(cn('p-4 sm:p-5', className))}">${children}</div>`;
}

export function CardFooter({ children, className }: { children: string; className?: string }): string {
  return `<div class="${escapeAttr(cn('flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5 border-t border-[var(--border-hairline)]', className))}">${children}</div>`;
}
