import { expect, test } from '@playwright/test';
import { createDefaultState } from '../src/schemas/app.schema';
import { addSingleVocabWord, openLoginModal, switchTab } from './fixtures/helpers';
import { MockCloudServer, TEST_USER_A } from './fixtures/mock-backend';

test.describe('Group 3 — Slow Network Skeleton, Optimistic Update, Rollback & Anti-Double-Submit', () => {
  test('shows Skeleton on cold slow load, preserves UI on background refetch, rolls back 500/400 with Retry, and blocks double-submit', async ({
    context,
    page
  }) => {
    const server = new MockCloudServer();
    const seeded = createDefaultState();
    seeded.customVocab = [
      {
        id: 'srv_seed_1',
        term: 'touch base',
        ipa: '/tʌtʃ beɪs/',
        type: 'phr',
        category: 'Công việc & IT hằng ngày',
        meaning: 'liên lạc nhanh cập nhật tình hình',
        example: 'Let us touch base on Friday.',
        note: '',
        createdAt: '2026-12-28T08:00:00.000Z'
      }
    ];
    server.seedUser(TEST_USER_A, seeded);
    server.getStateDelayMs = 700;
    await server.attachToContext(context);

    await page.goto('/');

    // 1. Cold first login under slow network displays layout-matched Dashboard Skeleton
    await openLoginModal(page);
    const loginForm = page.locator('#auth-panel-login');
    await loginForm.getByLabel('Email').fill(TEST_USER_A.email);
    await loginForm.getByLabel('Mật khẩu').fill(TEST_USER_A.password);
    await loginForm.getByRole('button', { name: 'Đăng nhập', exact: true }).click();

    await expect(page.getByTestId('dashboard-skeleton')).toBeVisible();
    await expect(page.getByTestId('dashboard-skeleton')).toBeHidden();
    await expect(page.locator('#stat-total')).toHaveText('1');

    // 2. Warm reload triggers background refetch WITHOUT hiding cached data behind a Skeleton
    await page.reload();
    await expect(page.locator('#stat-total')).toHaveText('1');
    await expect(page.getByTestId('dashboard-skeleton')).toBeHidden();

    // 3. Optimistic Create + Server 500 -> rolls back accurately & Toast provides working "Thử lại" button
    server.getStateDelayMs = 0;
    server.mutationDelayMs = 250;
    server.nextMutationError = { status: 500, message: 'Internal Server Error 500' };

    await switchTab(page, 'Từ vựng');
    await addSingleVocabWord(page, { term: 'ship it', meaning: 'ra mắt sản phẩm' });

    // Rolled back cleanly after 500
    await expect(page.getByRole('alert')).toContainText(/hoàn tác/i);
    await expect(page.locator('article', { hasText: 'ship it' })).toHaveCount(0);

    // Clicking "Thử lại" retries the exact mutation and settles cleanly on server!
    await page.getByRole('button', { name: 'Thử lại' }).click();
    await expect(page.locator('article', { hasText: 'ship it' })).toBeVisible();
    await expect(page.getByRole('status')).toContainText(/Đã thêm "ship it"/i);

    // 4. Optimistic Update + Server 400 -> rolls back status toggle accurately
    server.nextMutationError = { status: 400, message: 'Bad Request 400' };
    const seedCard = page.locator('article', { hasText: 'touch base' });
    const masteredBtn = seedCard.getByRole('button', { name: /Đã thuộc/i });
    await masteredBtn.click();
    await expect(page.getByRole('alert')).toContainText(/hoàn tác/i);
    await expect(masteredBtn).toHaveAttribute('aria-pressed', 'false');

    // 5. Anti-double-submit: rapid double-clicking a slow status mutation sends ONLY 1 API request
    server.mutationDelayMs = 1200;
    const beforeCount = server.mutationLog.length;
    await masteredBtn.click();
    await masteredBtn.dispatchEvent('click');
    await expect(masteredBtn).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => server.mutationLog.length).toBe(beforeCount + 1);
  });
});
