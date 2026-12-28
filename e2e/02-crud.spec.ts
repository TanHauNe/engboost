import { expect, test } from '@playwright/test';
import { addSingleVocabWord, loginAs, openAddVocabModal, switchTab } from './fixtures/helpers';
import { MockCloudServer, TEST_USER_A } from './fixtures/mock-backend';

test.describe('Group 2 — Full CRUD Lifecycle, Validation, EmptyState & Reload Persistence', () => {
  test('validates empty form, creates/updates/deletes vocab, and persists across reloads', async ({
    context,
    page
  }) => {
    const server = new MockCloudServer();
    await server.attachToContext(context);

    await page.goto('/');
    await loginAs(page, TEST_USER_A);

    // 1. EmptyState is rendered when account has 0 vocab items
    await switchTab(page, 'Từ vựng');
    await expect(page.getByText('Không tìm thấy từ vựng phù hợp')).toBeVisible();

    // 2. Form validation flags invalid inputs via aria-invalid & alert message
    await openAddVocabModal(page);
    const importDialog = page.getByRole('dialog', { name: 'Quản lý Kho Từ Vựng' });
    await importDialog.getByRole('button', { name: 'Lưu từ mới' }).click();
    await expect(importDialog.getByLabel(/Từ \/ Cụm từ tiếng Anh/i)).toHaveAttribute('aria-invalid', 'true');
    await expect(importDialog.getByLabel(/Nghĩa tiếng Việt/i)).toHaveAttribute('aria-invalid', 'true');
    await page.keyboard.press('Escape');

    // 3. Create new vocab word
    await addSingleVocabWord(page, {
      term: 'circle back',
      meaning: 'quay lại trao đổi sau',
      example: 'Let us circle back on this tomorrow.'
    });

    const card = page.locator('article', { hasText: 'circle back' });
    await expect(card).toBeVisible();
    await expect(card).toContainText('quay lại trao đổi sau');

    // 4. Update status to mastered
    const masteredBtn = card.getByRole('button', { name: /Đã thuộc/i });
    await masteredBtn.click();
    await expect(masteredBtn).toHaveAttribute('aria-pressed', 'true');

    // 5. Reload preserves both created vocab and mastered status from server/cache
    await page.reload();
    await switchTab(page, 'Từ vựng');
    const reloadedCard = page.locator('article', { hasText: 'circle back' });
    await expect(reloadedCard).toBeVisible();
    await expect(reloadedCard.getByRole('button', { name: /Đã thuộc/i })).toHaveAttribute('aria-pressed', 'true');

    // 6. Delete word & verify EmptyState returns and persists after reload
    await reloadedCard.getByRole('button', { name: /Xóa từ circle back/i }).click();
    await expect(reloadedCard).toHaveCount(0);
    await expect(page.getByText('Không tìm thấy từ vựng phù hợp')).toBeVisible();

    await page.reload();
    await switchTab(page, 'Từ vựng');
    await expect(page.locator('article', { hasText: 'circle back' })).toHaveCount(0);
  });
});
