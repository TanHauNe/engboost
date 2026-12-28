import { escapeAttr } from '../../utils/helpers';
import { cn } from './cn';

export function Skeleton({ className = 'h-4 w-full' }: { className?: string } = {}): string {
  return `<span aria-hidden="true" class="${escapeAttr(cn('ui-skeleton', className))}"></span>`;
}

export function SkeletonLine({ width = 'w-full', height = 'h-3.5' }: { width?: string; height?: string } = {}): string {
  return Skeleton({ className: cn(height, width) });
}

export function SkeletonAvatar({ size = 'w-10 h-10' }: { size?: string } = {}): string {
  return Skeleton({ className: cn(size, 'rounded-full shrink-0') });
}

export function SkeletonCard(): string {
  return `
    <div class="ui-card p-4 space-y-3" aria-hidden="true">
      <div class="flex items-start justify-between gap-3">
        <div class="space-y-2 flex-1">
          ${SkeletonLine({ width: 'w-24', height: 'h-4' })}
          ${SkeletonLine({ width: 'w-3/5', height: 'h-5' })}
        </div>
        ${Skeleton({ className: 'w-9 h-9 rounded-lg shrink-0' })}
      </div>
      ${SkeletonLine({ width: 'w-4/5' })}
      ${Skeleton({ className: 'h-12 w-full rounded-xl' })}
      <div class="flex gap-2 pt-2 border-t border-[var(--border-hairline)]">
        ${Skeleton({ className: 'h-9 flex-1 rounded-lg' })}
        ${Skeleton({ className: 'h-9 flex-1 rounded-lg' })}
      </div>
    </div>
  `;
}

export function SkeletonRow(): string {
  return `
    <div class="flex items-center gap-3 p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]" aria-hidden="true">
      ${SkeletonAvatar({ size: 'w-9 h-9' })}
      <div class="flex-1 space-y-2">
        ${SkeletonLine({ width: 'w-1/2', height: 'h-3.5' })}
        ${SkeletonLine({ width: 'w-3/4', height: 'h-3' })}
      </div>
      ${Skeleton({ className: 'w-16 h-7 rounded-full shrink-0' })}
    </div>
  `;
}

/**
 * Layout-matched Dashboard Skeleton (prevents CLS during initial account load).
 */
export function renderDashboardSkeleton(): string {
  return `
    <div data-testid="dashboard-skeleton" role="status" aria-label="Đang tải tổng quan tài khoản..." class="space-y-5 animate-fade-in">
      <div class="ui-card p-5 sm:p-6 space-y-4">
        <div class="flex flex-col md:flex-row justify-between gap-4">
          <div class="space-y-2.5 flex-1">
            ${Skeleton({ className: 'h-6 w-44 rounded-full' })}
            ${Skeleton({ className: 'h-7 w-3/4 max-w-md' })}
            ${Skeleton({ className: 'h-4 w-full max-w-lg' })}
          </div>
          ${Skeleton({ className: 'h-24 w-44 rounded-2xl shrink-0' })}
        </div>
      </div>
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        ${Array.from({ length: 4 })
          .map(
            () => `
          <div class="ui-card p-4 space-y-2">
            ${SkeletonLine({ width: 'w-20', height: 'h-3' })}
            ${SkeletonLine({ width: 'w-14', height: 'h-7' })}
            ${SkeletonLine({ width: 'w-28', height: 'h-3' })}
          </div>
        `
          )
          .join('')}
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        ${SkeletonRow()}
        ${SkeletonRow()}
      </div>
    </div>
  `;
}

/**
 * Layout-matched Vocab Grid Skeleton.
 */
export function renderVocabGridSkeleton(count = 6): string {
  return `
    <div data-testid="vocab-skeleton" role="status" aria-label="Đang tải kho từ vựng..." class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 col-span-full">
      ${Array.from({ length: count }).map(() => SkeletonCard()).join('')}
    </div>
  `;
}
