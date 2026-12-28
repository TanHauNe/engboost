import { expect, type Page } from '@playwright/test';
import type { MockUserRecord } from './mock-backend';

/**
 * Click whichever Auth trigger button (desktop or mobile header) is currently visible.
 */
export async function openLoginModal(page: Page): Promise<void> {
  const loginBtn = page.locator('header button:visible', { hasText: 'Đăng nhập' }).first();
  await expect(loginBtn).toBeVisible();
  await loginBtn.click();
  await expect(page.getByRole('dialog', { name: 'Tài khoản EngBoost' })).toBeVisible();
}

export async function loginAs(page: Page, user: MockUserRecord): Promise<void> {
  await openLoginModal(page);
  const loginForm = page.locator('#auth-panel-login');
  await loginForm.getByLabel('Email').fill(user.email);
  await loginForm.getByLabel('Mật khẩu').fill(user.password);
  await loginForm.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Tài khoản EngBoost' })).toBeHidden();
  await expect(page.locator(`header button[aria-label="Tài khoản ${user.displayName}"]:visible`).first()).toBeVisible();
}

export async function openAccountModalFor(page: Page, user: MockUserRecord): Promise<void> {
  const accountBtn = page.locator(`header button[aria-label="Tài khoản ${user.displayName}"]:visible`).first();
  await expect(accountBtn).toBeVisible();
  await accountBtn.click();
  await expect(page.getByRole('dialog', { name: 'Tài khoản của bạn' })).toBeVisible();
}

export async function openAddVocabModal(page: Page): Promise<void> {
  const addBtn = page.locator('header button:visible', { hasText: 'Thêm từ' }).first();
  await expect(addBtn).toBeVisible();
  await addBtn.click();
  await expect(page.getByRole('dialog', { name: 'Quản lý Kho Từ Vựng' })).toBeVisible();
}

export async function addSingleVocabWord(
  page: Page,
  word: { term: string; meaning: string; example?: string }
): Promise<void> {
  await openAddVocabModal(page);
  const dialog = page.getByRole('dialog', { name: 'Quản lý Kho Từ Vựng' });
  await dialog.getByLabel(/Từ \/ Cụm từ tiếng Anh/i).fill(word.term);
  await dialog.getByLabel(/Nghĩa tiếng Việt/i).fill(word.meaning);
  if (word.example) {
    await dialog.getByLabel(/Câu ví dụ/i).fill(word.example);
  }
  await dialog.getByRole('button', { name: 'Lưu từ mới' }).click();
  await expect(dialog).toBeHidden();
}

export async function switchTab(page: Page, tabName: string): Promise<void> {
  const tab = page.getByRole('tab', { name: new RegExp(tabName, 'i') });
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

/**
 * Wait until Service Worker has activated and warmed the active bundle cache so offline reloads work deterministically.
 */
export async function waitForOfflineShellReady(page: Page): Promise<void> {
  await expect
    .poll(
      async () =>
        page.evaluate(async () => {
          if (!('serviceWorker' in navigator) || typeof caches === 'undefined') return false;
          await navigator.serviceWorker.ready;
          const cache = await caches.open('engboost-shell-v10');
          const keys = await cache.keys();
          const urls = keys.map((k) => k.url);
          const expectedAssets = Array.from(
            document.querySelectorAll<HTMLElement>(
              'script[src], link[rel="stylesheet"][href], link[rel="modulepreload"][href]'
            )
          )
            .map((el) => (el instanceof HTMLScriptElement ? el.src : (el as HTMLLinkElement).href))
            .filter((u) => u.startsWith(window.location.origin));
          return (
            expectedAssets.length > 0 &&
            expectedAssets.every((assetUrl) => urls.includes(assetUrl)) &&
            urls.some((u) => u.endsWith('/') || u.endsWith('index.html'))
          );
        }),
      { timeout: 10_000 }
    )
    .toBe(true);
}
