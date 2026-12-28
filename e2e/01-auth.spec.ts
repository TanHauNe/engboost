import { expect, test } from '@playwright/test';
import { loginAs, openLoginModal, switchTab } from './fixtures/helpers';
import { MockCloudServer, TEST_USER_A } from './fixtures/mock-backend';

test.describe('Group 1 — Auth, Session Reload & 401 Expiry', () => {
  test('shows Vietnamese error on wrong password, logs in cleanly, preserves session across reload, and handles 401 expiry', async ({
    context,
    page
  }) => {
    const server = new MockCloudServer();
    await server.attachToContext(context);

    await page.goto('/');

    // 1. Invalid credentials show Vietnamese error alert without crashing
    await openLoginModal(page);
    const dialog = page.getByRole('dialog', { name: 'Tài khoản EngBoost' });
    const loginForm = dialog.locator('#auth-panel-login');
    await loginForm.getByLabel('Email').fill(TEST_USER_A.email);
    await loginForm.getByLabel('Mật khẩu').fill('wrong-password');
    await loginForm.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('Email hoặc mật khẩu không chính xác');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // 2. Valid login loads Account A & greets user
    await loginAs(page, TEST_USER_A);
    await expect(page.locator('#dash-greeting')).toContainText(TEST_USER_A.displayName);

    // 3. Reload keeps authenticated session cleanly
    await page.reload();
    await expect(
      page.locator(`header button[aria-label="Tài khoản ${TEST_USER_A.displayName}"]:visible`).first()
    ).toBeVisible();
    await expect(page.locator('#dash-greeting')).toContainText(TEST_USER_A.displayName);

    // 4. Simulate server 401 session expiration during a mutation -> shows Vietnamese 401 alert & re-login CTA
    server.expireUserToken(TEST_USER_A);
    await switchTab(page, 'Từ vựng');
    await page.locator('header button:visible', { hasText: 'Thêm từ' }).first().click();
    const importDialog = page.getByRole('dialog', { name: 'Quản lý Kho Từ Vựng' });
    await importDialog.getByLabel(/Từ \/ Cụm từ tiếng Anh/i).fill('token-check');
    await importDialog.getByLabel(/Nghĩa tiếng Việt/i).fill('kiểm tra phiên');
    await importDialog.getByRole('button', { name: 'Lưu từ mới' }).click();

    await expect(page.locator('#session-expired-banner').getByRole('alert')).toContainText(/401|hết hạn/i);
    await expect(page.locator('#session-expired-banner').getByRole('button', { name: 'Đăng nhập lại' })).toBeVisible();
  });
});
