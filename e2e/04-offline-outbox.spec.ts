import { expect, test } from '@playwright/test';
import { addSingleVocabWord, loginAs, switchTab, waitForOfflineShellReady } from './fixtures/helpers';
import { MockCloudServer, TEST_USER_A } from './fixtures/mock-backend';

test.describe('Group 4 — Offline-First Outbox, Reload Persistence, Multi-Tab & Permanent 4xx', () => {
  test('queues offline mutations across reload, syncs cleanly on reconnect across 2 tabs, and stops retry on 4xx', async ({
    context,
    page
  }) => {
    const server = new MockCloudServer();
    await server.attachToContext(context);

    await page.goto('/');
    await loginAs(page, TEST_USER_A);
    await waitForOfflineShellReady(page);
    await switchTab(page, 'Từ vựng');

    // 1. Go offline -> add vocab -> visible immediately with pending badge
    await server.setContextOffline(context, true);
    await addSingleVocabWord(page, { term: 'offline phrase', meaning: 'cụm học lúc mất mạng' });

    const offlineCard = page.locator('article', { hasText: 'offline phrase' });
    await expect(offlineCard).toBeVisible();
    await expect(offlineCard).toContainText('Chờ đồng bộ');

    // 2. Reload WHILE STILL OFFLINE -> SW serves PWA shell & IndexedDB restores word + pending badge!
    await page.reload();
    await switchTab(page, 'Từ vựng');
    const persistedOfflineCard = page.locator('article', { hasText: 'offline phrase' });
    await expect(persistedOfflineCard).toBeVisible();
    await expect(persistedOfflineCard).toContainText('Chờ đồng bộ');

    // 3. Multi-tab (2 Pages sharing same BrowserContext): open Tab 2 while offline, then reconnect -> ZERO duplicates!
    const page2 = await context.newPage();
    await page2.goto('/');
    await switchTab(page2, 'Từ vựng');
    await expect(page2.locator('article', { hasText: 'offline phrase' })).toBeVisible();

    const mutationsBeforeOnline = server.mutationLog.length;
    await server.setContextOffline(context, false);

    // Wait for outbox flush to complete across tabs without duplicating the mutation
    await expect(persistedOfflineCard).not.toContainText('Chờ đồng bộ');
    await expect(page2.locator('article', { hasText: 'offline phrase' })).not.toContainText('Chờ đồng bộ');

    const syncedOfflineOps = server.mutationLog
      .slice(mutationsBeforeOnline)
      .filter((m) => m.payload.term === 'offline phrase');
    expect(syncedOfflineOps).toHaveLength(1);
    expect(syncedOfflineOps[0].idempotencyKey.length).toBeGreaterThan(8);
    await page2.close();

    // 4. Permanent 4xx during outbox flush stops retrying immediately (status = failed)
    await server.setContextOffline(context, true);
    await addSingleVocabWord(page, { term: 'bad payload word', meaning: 'từ gây lỗi 400' });
    const badCard = page.locator('article', { hasText: 'bad payload word' });
    await expect(badCard).toContainText('Chờ đồng bộ');

    server.persistentMutationError = { status: 400, message: 'Payload bị từ chối (400)' };
    const before4xx = server.mutationLog.length;
    await server.setContextOffline(context, false);

    // Item transitions immediately to `Lỗi đồng bộ` (failed) and stops retrying (exact 1 attempt!)
    await expect(badCard).toContainText('Lỗi đồng bộ');
    await expect(badCard.getByRole('button', { name: 'Bỏ thay đổi' })).toBeVisible();
    expect(server.mutationLog.length - before4xx).toBe(1);

    // User can discard the permanently failed mutation cleanly
    server.persistentMutationError = null;
    await badCard.getByRole('button', { name: 'Bỏ thay đổi' }).click();
    await expect(page.locator('article', { hasText: 'bad payload word' })).toHaveCount(0);
  });
});
