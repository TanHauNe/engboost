/**
 * Strict Per-Account Client Isolation & Anti-IDOR Guard Layer (Phase 2).
 *
 * Guarantees:
 * 1. Every private cache key, query key, and storage partition is scoped by `userId`.
 * 2. Cross-account access attempts (IDOR/BOLA) are rejected before network or cache operations.
 * 3. On logout or account switch, all realtime listeners are immediately unsubscribed,
 *    all in-flight requests are aborted via AbortController, and all in-memory caches are wiped.
 */

export class AccountIsolationError extends Error {
  public readonly code: 'UNAUTHENTICATED' | 'FORBIDDEN_CROSS_ACCOUNT';
  public readonly status: number;

  constructor(code: 'UNAUTHENTICATED' | 'FORBIDDEN_CROSS_ACCOUNT', message: string) {
    super(message);
    this.name = 'AccountIsolationError';
    this.code = code;
    this.status = code === 'UNAUTHENTICATED' ? 401 : 403;
  }
}

export function assertAccountOwnership(targetUid: string, activeUid: string | null): void {
  const cleanTarget = targetUid.trim();
  if (!activeUid) {
    throw new AccountIsolationError('UNAUTHENTICATED', 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  }
  if (!cleanTarget || cleanTarget !== activeUid) {
    throw new AccountIsolationError(
      'FORBIDDEN_CROSS_ACCOUNT',
      'Truy cập bị từ chối: không thể đọc hoặc ghi dữ liệu của tài khoản khác.'
    );
  }
}

export function getScopedCacheKey(uid: string | null, namespace: string): string {
  const scope = uid ? `uid:${uid}` : 'guest';
  return `engboost:${scope}:${namespace}`;
}

export class SessionIsolationManager {
  private activeUid: string | null = null;
  private generation = 0;
  private controller: AbortController = new AbortController();
  private readonly listeners = new Set<() => void>();
  private readonly cacheClearers = new Set<() => void>();

  public getActiveUid(): string | null {
    return this.activeUid;
  }

  public getGeneration(): number {
    return this.generation;
  }

  public getSignal(): AbortSignal {
    return this.controller.signal;
  }

  public registerListener(unsubscribe: () => void): () => void {
    this.listeners.add(unsubscribe);
    return () => {
      this.listeners.delete(unsubscribe);
    };
  }

  public registerCacheClearer(clearer: () => void): () => void {
    this.cacheClearers.add(clearer);
    return () => {
      this.cacheClearers.delete(clearer);
    };
  }

  /**
   * Immediately tear down every active realtime listener, abort in-flight requests,
   * and purge all registered in-memory caches so no data can leak across accounts.
   */
  public teardownAll(): number {
    this.generation += 1;
    this.controller.abort();
    this.controller = new AbortController();

    for (const unsub of Array.from(this.listeners)) {
      try {
        unsub();
      } catch (err) {
        console.warn('Listener teardown warning:', err);
      }
    }
    this.listeners.clear();

    for (const clear of Array.from(this.cacheClearers)) {
      try {
        clear();
      } catch (err) {
        console.warn('Cache clearer warning:', err);
      }
    }

    this.activeUid = null;
    return this.generation;
  }

  /**
   * Transition safely to a new authenticated user (or guest `null`).
   */
  public beginSession(nextUid: string | null): { generation: number; signal: AbortSignal } {
    const generation = this.teardownAll();
    this.activeUid = nextUid;
    return { generation, signal: this.controller.signal };
  }
}

export const sessionIsolation = new SessionIsolationManager();

/**
 * In-memory cache strictly partitioned by `userId` and auto-purged on logout/account switch.
 */
export class AccountScopedCache<T> {
  private readonly entries = new Map<string, { value: T; fetchedAt: number }>();

  constructor(private readonly namespace: string, manager: SessionIsolationManager = sessionIsolation) {
    manager.registerCacheClearer(() => {
      this.entries.clear();
    });
  }

  public get(uid: string | null): { value: T; fetchedAt: number } | undefined {
    return this.entries.get(getScopedCacheKey(uid, this.namespace));
  }

  public set(uid: string | null, value: T, fetchedAt = Date.now()): void {
    this.entries.set(getScopedCacheKey(uid, this.namespace), { value, fetchedAt });
  }

  public delete(uid: string | null): void {
    this.entries.delete(getScopedCacheKey(uid, this.namespace));
  }

  public clear(): void {
    this.entries.clear();
  }

  public size(): number {
    return this.entries.size;
  }
}
