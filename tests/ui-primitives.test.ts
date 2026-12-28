import { describe, expect, it } from 'vitest';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Select,
  SkeletonCard,
  cn,
  renderDashboardSkeleton,
  useId
} from '../src/components/ui';
import { resolveTheme } from '../src/hooks/use-theme';
import {
  VOCAB_PAGE_SIZE,
  VOCAB_PAGE_SIZE_MOBILE,
  formatBestScoreForMode,
  formatTimeLeftToday,
  isSourceOnlyNote
} from '../src/core/state-ops';

describe('Phase 1 — Design Tokens & UI Primitives', () => {
  it('merges class names cleanly via cn() and generates unique IDs via useId()', () => {
    const isHidden = false;
    expect(cn('a', isHidden && 'b', { c: true, d: false }, ['e', null, 'f'])).toBe('a c e f');
    const id1 = useId('field');
    const id2 = useId('field');
    expect(id1).not.toBe(id2);
    expect(id1.startsWith('field-')).toBe(true);
  });

  it('renders Button with default type="button" and auto-locks when loading', () => {
    const normal = Button({ label: 'Lưu', variant: 'primary', size: 'md' });
    expect(normal).toContain('type="button"');
    expect(normal).toContain('ui-btn-primary');
    expect(normal).not.toContain('disabled');

    const loading = Button({ label: 'Lưu', loading: true, loadingText: 'Đang lưu...' });
    expect(loading).toContain('disabled');
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain('Đang lưu...');
  });

  it('links Input & Select label, hint, and error via useId() aria-describedby & aria-invalid', () => {
    const inputHtml = Input({
      label: 'Email',
      hint: 'Dùng email cá nhân',
      error: 'Email không hợp lệ',
      tabularNums: true
    });
    expect(inputHtml).toContain('aria-invalid="true"');
    expect(inputHtml).toContain('aria-describedby=');
    expect(inputHtml).toContain('role="alert"');
    expect(inputHtml).toContain('num');

    const selectHtml = Select({
      label: 'Chủ đề',
      options: [{ value: 'it', label: 'IT', selected: true }],
      error: 'Vui lòng chọn'
    });
    expect(selectHtml).toContain('aria-invalid="true"');
    expect(selectHtml).toContain('<option value="it" selected>IT</option>');
  });

  it('renders Card (framed concentric), Badge, Alert, EmptyState, and Skeleton cleanly', () => {
    const framed = Card({
      framed: true,
      children: CardHeader({ children: CardTitle({ text: 'Tiêu đề' }) }) + CardContent({ children: 'Nội dung' })
    });
    expect(framed).toContain('nested-frame');
    expect(framed).toContain('nested-inner');

    expect(Badge({ text: '4/4', variant: 'success', tabularNums: true })).toContain('eb-badge-success');
    expect(Alert({ variant: 'danger', message: 'Lỗi mạng', actionLabel: 'Thử lại', actionOnClick: 'retry()' })).toContain('role="alert"');
    expect(EmptyState({ title: 'Trống', description: 'Chưa có dữ liệu' })).toContain('Trống');
    expect(SkeletonCard()).toContain('ui-skeleton');
    expect(renderDashboardSkeleton()).toContain('data-testid="dashboard-skeleton"');
    expect(resolveTheme('dark')).toBe('dark');
    expect(resolveTheme('light')).toBe('light');
  });

  it('detects source-only vocab notes (e.g. Nhập từ Gemini) while preserving real study tips', () => {
    expect(VOCAB_PAGE_SIZE).toBe(24);
    expect(VOCAB_PAGE_SIZE_MOBILE).toBe(12);
    expect(isSourceOnlyNote('')).toBe(true);
    expect(isSourceOnlyNote('Nhập từ Gemini')).toBe(true);
    expect(isSourceOnlyNote('  Từ nhập hàng loạt. ')).toBe(true);
    expect(isSourceOnlyNote('Hay dùng trong Slack/họp nhóm với khách hàng')).toBe(false);
  });

  it('formats remaining daily time accurately in minutes when under 1 hour and normalizes quiz best scores', () => {
    const fiftyMinsLeft = new Date(2026, 11, 28, 23, 10, 0);
    expect(formatTimeLeftToday(fiftyMinsLeft)).toBe('Còn 50 phút');

    const twoHoursThirtyLeft = new Date(2026, 11, 28, 21, 30, 0);
    expect(formatTimeLeftToday(twoHoursThirtyLeft)).toBe('Còn 2h 30p');

    expect(formatBestScoreForMode(undefined, 16)).toBe('Chưa làm');
    expect(formatBestScoreForMode('9/10', 16)).toBe('Tốt nhất: 9/16');
    expect(formatBestScoreForMode('14/16', 16)).toBe('Tốt nhất: 14/16');
    expect(formatBestScoreForMode('17/20', 20)).toBe('Tốt nhất: 17/20');
  });
});
