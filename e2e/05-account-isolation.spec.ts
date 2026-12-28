import { expect, test } from '@playwright/test';
import { createDefaultState } from '../src/schemas/app.schema';
import { addSingleVocabWord, loginAs, openAccountModalFor, switchTab } from './fixtures/helpers';
import { MockCloudServer, TEST_USER_A, TEST_USER_B } from './fixtures/mock-backend';

test.describe('Group 5 — Account Isolation (A vs B), Anti-IDOR & Pending Queue Switch Safety', () => {
  test('isolates two BrowserContexts, enforces 403 IDOR block, and protects pending outbox when switching A -> B', async ({
    browser
  }) => {
    const server = new MockCloudServer();

    const stateA = createDefaultState();
    stateA.customVocab = [
      {
        id: 'srv_a_secret',
        term: 'alice private idiom',
        ipa: '',
        type: 'phr',
        category: 'Công việc & IT hằng ngày',
        meaning: 'từ riêng của Alice',
        example: '',
        note: '',
        createdAt: '2026-12-28T07:00:00.000Z'
      }
    ];
    const stateB = createDefaultState();
    stateB.customVocab = [
      {
        id: 'srv_b_secret',
        term: 'bob private idiom',
        ipa: '',
        type: 'phr',
        category: 'City Life & Đời sống',
        meaning: 'từ riêng của Bob',
        example: '',
        note: '',
        createdAt: '2026-12-28T07:05:00.000Z'
      }
    ];
    server.seedUser(TEST_USER_A, stateA);
    server.seedUser(TEST_USER_B, stateB);

    // Part 1: Two completely separate BrowserContexts (User A & User B)
    const contextA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const contextB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await server.attachToContext(contextA);
    await server.attachToContext(contextB);

    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    await pageA.goto('/');
    await loginAs(pageA, TEST_USER_A);
    await switchTab(pageA, 'Từ vựng');
    await expect(pageA.locator('article', { hasText: 'alice private idiom' })).toBeVisible();
    await expect(pageA.locator('article', { hasText: 'bob private idiom' })).toHaveCount(0);

    await pageB.goto('/');
    await loginAs(pageB, TEST_USER_B);
    await switchTab(pageB, 'Từ vựng');
    await expect(pageB.locator('article', { hasText: 'bob private idiom' })).toBeVisible();
    await expect(pageB.locator('article', { hasText: 'alice private idiom' })).toHaveCount(0);

    // Direct cross-account IDOR attempt from Context A targeting User B's endpoint MUST be blocked with 403!
    const idorStatus = await pageA.evaluate(async (bobUid) => {
      const sessionRaw = localStorage.getItem('engboost_http_session_v1');
      const token = sessionRaw ? (JSON.parse(sessionRaw) as { token?: string }).token : '';
      const res = await fetch(`/api/users/${encodeURIComponent(bobUid)}/state`, {
        headers: { Authorization: `Bearer ${token || ''}` }
      });
      return res.status;
    }, TEST_USER_B.uid);
    expect(idorStatus).toBe(403);

    await contextB.close();

    // Part 2: Same-tab A -> B switch while Account A has a pending offline outbox item
    await server.setContextOffline(contextA, true);
    await addSingleVocabWord(pageA, { term: 'alice pending offline', meaning: 'chờ đồng bộ của Alice' });
    await expect(pageA.locator('article', { hasText: 'alice pending offline' })).toContainText('Chờ đồng bộ');

    // Clicking Logout opens the mandatory Warning Modal!
    await openAccountModalFor(pageA, TEST_USER_A);
    await pageA.getByRole('button', { name: /Đăng xuất tài khoản/i }).click();
    const warningModal = pageA.getByRole('dialog', { name: 'Còn thay đổi chưa đồng bộ' });
    await expect(warningModal).toBeVisible();
    await warningModal.getByRole('button', { name: 'Vẫn đăng xuất' }).click();
    await expect(warningModal).toBeHidden();

    // Reconnect and log in as User B in the SAME tab
    await server.setContextOffline(contextA, false);
    const mutationsBeforeB = server.mutationLog.length;
    await loginAs(pageA, TEST_USER_B);
    await switchTab(pageA, 'Từ vựng');

    // Zero leak/flash of Alice's data in Bob's view!
    await expect(pageA.locator('article', { hasText: 'bob private idiom' })).toBeVisible();
    await expect(pageA.locator('article', { hasText: 'alice private idiom' })).toHaveCount(0);
    await expect(pageA.locator('article', { hasText: 'alice pending offline' })).toHaveCount(0);

    // CRITICAL: Alice's pending queue MUST NEVER have been sent using Bob's token!
    const bobMutations = server.mutationLog.slice(mutationsBeforeB);
    const leakedToBob = bobMutations.filter(
      (m) => m.payload.term === 'alice pending offline' || (m.token === TEST_USER_B.token && m.uid === TEST_USER_A.uid)
    );
    expect(leakedToBob).toHaveLength(0);

    // Log out Bob cleanly and log back in as Alice -> Alice's preserved pending item flushes under ALICE's token!
    await openAccountModalFor(pageA, TEST_USER_B);
    await pageA.getByRole('button', { name: /Đăng xuất tài khoản/i }).click();
    await loginAs(pageA, TEST_USER_A);
    await switchTab(pageA, 'Từ vựng');

    await expect(pageA.locator('article', { hasText: 'alice pending offline' })).toBeVisible();
    await expect(pageA.locator('article', { hasText: 'alice pending offline' })).not.toContainText('Chờ đồng bộ');
    const aliceSyncedOp = server.mutationLog.find(
      (m) => m.payload.term === 'alice pending offline' && m.token === TEST_USER_A.token && m.uid === TEST_USER_A.uid
    );
    expect(aliceSyncedOp).toBeDefined();

    await contextA.close();
  });
});
