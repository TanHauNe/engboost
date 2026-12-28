import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  AccountIsolationError,
  AccountScopedCache,
  SessionIsolationManager,
  assertAccountOwnership,
  getScopedCacheKey
} from '../src/services/account-isolation';
import { normalizeCloudError } from '../src/services/cloud-transport';
import { classifySyncError } from '../src/services/outbox.service';

describe('Phase 2 — Security Rules & Client Account Isolation', () => {
  it('enforces granular Firestore rules without broad read/write bypasses', () => {
    const rulesPath = resolve(process.cwd(), 'firestore.rules');
    const rules = readFileSync(rulesPath, 'utf8');

    expect(rules).not.toMatch(/allow\s+read,\s*write:\s*if\s+true/i);
    expect(rules).toContain('allow get: if isOwner(userId);');
    expect(rules).toContain('allow list: if false;');
    expect(rules).toContain('allow create: if isOwner(userId) && isValidCreateOwnership(userId);');
    expect(rules).toContain('allow update: if isOwner(userId) && isImmutableOwnershipUpdate(userId);');
    expect(rules).toContain('allow delete: if isOwner(userId);');
    expect(rules).toContain('request.resource.data.uid == request.auth.uid');
    expect(rules).toContain('request.resource.data.uid == resource.data.uid');
    expect(rules).toContain("!('role' in request.resource.data)");
    expect(rules).toContain('allow read, write: if false;');
  });

  it('blocks unauthenticated and cross-account (IDOR) access via assertAccountOwnership', () => {
    expect(() => assertAccountOwnership('user-a', null)).toThrow(AccountIsolationError);
    expect(() => assertAccountOwnership('user-b', 'user-a')).toThrow(AccountIsolationError);
    expect(() => assertAccountOwnership('', 'user-a')).toThrow(AccountIsolationError);
    expect(() => assertAccountOwnership('user-a', 'user-a')).not.toThrow();

    try {
      assertAccountOwnership('user-b', 'user-a');
    } catch (err) {
      expect(err).toBeInstanceOf(AccountIsolationError);
      expect((err as AccountIsolationError).status).toBe(403);
      expect((err as AccountIsolationError).code).toBe('FORBIDDEN_CROSS_ACCOUNT');

      // Cross-phase check: AccountIsolationError must normalize to 403 permanent_fail (never 500 retry!)
      const normalized = normalizeCloudError(err);
      expect(normalized.status).toBe(403);
      expect(classifySyncError(err).action).toBe('permanent_fail');
    }

    const unauthErr = new AccountIsolationError('UNAUTHENTICATED', 'Expired');
    expect(normalizeCloudError(unauthErr).status).toBe(401);
    expect(classifySyncError(unauthErr).action).toBe('pause_auth');
  });

  it('namespaces cache keys per uid and purges listeners, signals, and caches on switch/logout', () => {
    expect(getScopedCacheKey('user-a', 'vocab')).toBe('engboost:uid:user-a:vocab');
    expect(getScopedCacheKey('user-b', 'vocab')).toBe('engboost:uid:user-b:vocab');
    expect(getScopedCacheKey(null, 'vocab')).toBe('engboost:guest:vocab');

    const manager = new SessionIsolationManager();
    const cache = new AccountScopedCache<string>('state', manager);
    const listenerA = vi.fn();

    const sessionA = manager.beginSession('user-a');
    manager.registerListener(listenerA);
    cache.set('user-a', 'secret-data-A');
    expect(cache.get('user-a')?.value).toBe('secret-data-A');
    expect(sessionA.signal.aborted).toBe(false);

    // Switch directly to Account B: listenerA must be torn down, signalA aborted, cache wiped!
    const sessionB = manager.beginSession('user-b');
    expect(listenerA).toHaveBeenCalledTimes(1);
    expect(sessionA.signal.aborted).toBe(true);
    expect(sessionB.signal.aborted).toBe(false);
    expect(cache.size()).toBe(0);
    expect(cache.get('user-a')).toBeUndefined();
    expect(manager.getActiveUid()).toBe('user-b');
  });
});
