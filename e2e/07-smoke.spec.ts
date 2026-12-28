import { expect, test } from '@playwright/test';
import { createDefaultState } from '../src/schemas/app.schema';
import { mergePersonalCurriculumPack } from '../src/core/state-ops';
import { loginAs, switchTab } from './fixtures/helpers';
import { MockCloudServer, TEST_USER_A } from './fixtures/mock-backend';

test.describe('Group 7 — Full App Smoke Check (Zero console.error, pageerror, broken images, HTTP >= 400)', () => {
  test('walks through every screen and modal cleanly with zero runtime errors', async ({ context, page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const badResponses: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('response', (res) => {
      if (res.status() >= 400) {
        badResponses.push(`${res.status()} ${res.url()}`);
      }
    });

    const server = new MockCloudServer();
    server.seedUser(TEST_USER_A, mergePersonalCurriculumPack(createDefaultState()));
    await server.attachToContext(context);

    await page.goto('/');
    await loginAs(page, TEST_USER_A);

    // Dashboard shows full 132 seeded vocab
    await expect(page.locator('#stat-total')).toHaveText('132');

    // Daily discipline tab
    await switchTab(page, 'Kỷ luật hôm nay');
    await expect(page.getByText(/Kỷ luật 12 phút mỗi ngày/i)).toBeVisible();

    // Vocab List + 3D Flashcard
    await switchTab(page, 'Từ vựng');
    await expect(page.locator('#vocab-list-view article').first()).toBeVisible();
    await page.getByRole('button', { name: /Flashcard 3D/i }).click();
    await expect(page.locator('#fc-term')).toBeVisible();
    await page.getByRole('button', { name: /Danh sách/i }).click();

    // Grammar & Mistakes
    await switchTab(page, 'Ngữ pháp & Sửa lỗi');
    await expect(page.locator('#grammar-content article').first()).toBeVisible();
    await page.getByRole('button', { name: /Ngữ pháp Giao tiếp Cốt lõi/i }).click();
    await expect(page.locator('#grammar-content article').first()).toBeVisible();

    // Practice (3 modes)
    await switchTab(page, 'Luyện tập');
    await page.getByRole('button', { name: /Điền từ vào ngữ cảnh/i }).click();
    await page.getByRole('button', { name: /Phản xạ Từ vựng Nhanh/i }).click();
    await page.getByRole('button', { name: /Sửa lỗi thực chiến/i }).click();

    // Speaking Studio
    await switchTab(page, 'Luyện nói');
    await expect(page.locator('#speaking-list article').first()).toBeVisible();

    // Open & close Gemini Smart Import modal via Escape
    await page.locator('header button:visible', { hasText: /Gemini/i }).first().click();
    await expect(page.getByRole('dialog', { name: /Nhập nhanh từ Gemini/i })).toBeVisible();
    await page.keyboard.press('Escape');

    // Verify no broken images on page
    const brokenImages = await page.evaluate(() =>
      Array.from(document.querySelectorAll('img')).filter((img) => !img.complete || img.naturalWidth === 0).length
    );

    expect(brokenImages).toBe(0);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(badResponses).toEqual([]);
  });
});
