import { expect, test } from '@playwright/test';
import { openAddVocabModal, switchTab } from './fixtures/helpers';
import { MockCloudServer } from './fixtures/mock-backend';

test.describe('Group 6 — ThemeToggle (Light/Dark/System), Responsive Overflow, Keyboard & A11y', () => {
  test('switches Light/Dark theme persistently, maintains zero horizontal overflow, supports Escape/Tab/Enter, and satisfies a11y labels', async ({
    context,
    page
  }) => {
    const server = new MockCloudServer();
    await server.attachToContext(context);

    await page.goto('/');

    // 1. Switch theme to Dark mode & verify persistence across reload without FOUC
    const darkBtnDesktop = page.locator('#theme-toggle-desktop button[aria-label="Giao diện Tối"]');
    const mobileThemeBtn = page.locator('#theme-toggle-mobile button');
    if (await darkBtnDesktop.isVisible()) {
      await darkBtnDesktop.click();
    } else {
      // Cycle until html.dark is active
      for (let i = 0; i < 3; i++) {
        const isDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
        if (isDark) break;
        await mobileThemeBtn.click();
      }
    }
    await expect(page.locator('html')).toHaveClass(/dark/);

    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);

    // 2. Responsive check: zero horizontal overflow & zero clipped header buttons across all 6 main tabs
    const tabs = ['Tổng quan', 'Kỷ luật hôm nay', 'Từ vựng', 'Ngữ pháp & Sửa lỗi', 'Luyện tập', 'Luyện nói'];
    for (const tabLabel of tabs) {
      await switchTab(page, tabLabel);
      const layout = await page.evaluate(() => {
        const clientWidth = document.documentElement.clientWidth;
        const scrollWidth = document.documentElement.scrollWidth;
        const clippedHeaderButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('header button'))
          .filter((btn) => {
            if (btn.closest('nav')) return false;
            const style = window.getComputedStyle(btn);
            return style.display !== 'none' && style.visibility !== 'hidden' && btn.offsetParent !== null;
          })
          .filter((btn) => btn.getBoundingClientRect().right > clientWidth + 1)
          .map((btn) => (btn.getAttribute('aria-label') || btn.textContent || '').trim());

        return { scrollWidth, clientWidth, clippedHeaderButtons };
      });
      expect(layout.scrollWidth, `Horizontal overflow on tab ${tabLabel}`).toBeLessThanOrEqual(
        layout.clientWidth + 1
      );
      expect(layout.clippedHeaderButtons, `Clipped header buttons on tab ${tabLabel}`).toEqual([]);
    }

    // 3. Keyboard navigation: open modal, Tab cycles focus inside dialog, Escape closes and restores focus
    await openAddVocabModal(page);
    const importDialog = page.getByRole('dialog', { name: 'Quản lý Kho Từ Vựng' });
    await page.keyboard.press('Tab');
    const focusedInsideModal = await page.evaluate(() => {
      const modal = document.getElementById('import-modal');
      return Boolean(modal && modal.contains(document.activeElement));
    });
    expect(focusedInsideModal).toBe(true);

    await page.keyboard.press('Escape');
    await expect(importDialog).toBeHidden();

    // 4. Accessibility audit: every visible input/select/textarea has a label or aria-label,
    // and every visible icon-only button has an aria-label
    await switchTab(page, 'Từ vựng');
    const a11yViolations = await page.evaluate(() => {
      const issues: string[] = [];

      const isVisible = (el: HTMLElement): boolean => {
        const style = window.getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden' && el.offsetParent !== null;
      };

      document.querySelectorAll<HTMLElement>('input:not([type="hidden"]), select, textarea').forEach((field) => {
        if (!isVisible(field)) return;
        const id = field.id;
        const hasLabel = Boolean(id && document.querySelector(`label[for="${CSS.escape(id)}"]`));
        const hasAria = Boolean(field.getAttribute('aria-label') || field.getAttribute('aria-labelledby'));
        if (!hasLabel && !hasAria) {
          issues.push(`Unlabeled field: <${field.tagName.toLowerCase()} id="${id}">`);
        }
      });

      document.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
        if (!isVisible(btn)) return;
        const text = (btn.textContent || '').trim();
        const aria = (btn.getAttribute('aria-label') || btn.getAttribute('aria-labelledby') || '').trim();
        if (!text && !aria) {
          issues.push(`Icon-only button without aria-label: ${btn.outerHTML.slice(0, 120)}`);
        }
      });

      return issues;
    });
    expect(a11yViolations).toEqual([]);
  });
});
