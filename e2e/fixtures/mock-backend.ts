import type { BrowserContext, Route } from '@playwright/test';
import { createDefaultState, sanitizeState, type AppState } from '../../src/schemas/app.schema';

export interface MockUserRecord {
  uid: string;
  email: string;
  password: string;
  displayName: string;
  token: string;
}

export interface RecordedMutation {
  uid: string;
  token: string;
  idempotencyKey: string;
  operation: string;
  entity: string;
  entityId: string;
  payload: Record<string, unknown>;
}

export const TEST_USER_A: MockUserRecord = {
  uid: 'uid-alice',
  email: process.env.E2E_USER_A_EMAIL || 'alice@engboost.test',
  password: process.env.E2E_USER_A_PASSWORD || 'Password123!',
  displayName: 'Alice Nguyen',
  token: 'tok-uid-alice'
};

export const TEST_USER_B: MockUserRecord = {
  uid: 'uid-bob',
  email: process.env.E2E_USER_B_EMAIL || 'bob@engboost.test',
  password: process.env.E2E_USER_B_PASSWORD || 'Password123!',
  displayName: 'Bob Tran',
  token: 'tok-uid-bob'
};

/**
 * Deterministic in-memory REST backend shared across BrowserContexts in an E2E test.
 * Enforces real Bearer token auth, 401 expiry, 403 cross-account IDOR protection,
 * idempotency keys, configurable latency, and fault injection without ever touching production Firebase.
 */
export class MockCloudServer {
  private readonly usersByEmail = new Map<string, MockUserRecord>();
  private readonly usersByToken = new Map<string, MockUserRecord>();
  private readonly statesByUid = new Map<string, { state: AppState; version: number; updatedAt: string }>();
  private readonly appliedIdempotencyKeys = new Set<string>();
  private readonly offlineContexts = new WeakSet<BrowserContext>();

  public readonly expiredTokens = new Set<string>();
  public readonly mutationLog: RecordedMutation[] = [];
  public readonly stateGetLog: Array<{ uid: string; status: number }> = [];

  public getStateDelayMs = 0;
  public mutationDelayMs = 0;
  public nextMutationError: { status: number; message: string } | null = null;
  public persistentMutationError: { status: number; message: string } | null = null;

  constructor() {
    this.seedUser(TEST_USER_A, createDefaultState());
    this.seedUser(TEST_USER_B, createDefaultState());
  }

  public seedUser(user: MockUserRecord, initialState: AppState): void {
    this.usersByEmail.set(user.email.toLowerCase(), user);
    this.usersByToken.set(user.token, user);
    this.statesByUid.set(user.uid, {
      state: sanitizeState(initialState),
      version: 1,
      updatedAt: new Date().toISOString()
    });
  }

  public getServerState(uid: string): AppState {
    return this.statesByUid.get(uid)?.state ?? createDefaultState();
  }

  public expireUserToken(user: MockUserRecord): void {
    this.expiredTokens.add(user.token);
  }

  public restoreUserToken(user: MockUserRecord): void {
    this.expiredTokens.delete(user.token);
  }

  public async setContextOffline(context: BrowserContext, offline: boolean): Promise<void> {
    if (offline) {
      this.offlineContexts.add(context);
    } else {
      this.offlineContexts.delete(context);
    }
    await context.setOffline(offline);
  }

  public async attachToContext(context: BrowserContext): Promise<void> {
    // Stub external Google Fonts so offline/CI tests never stall or emit network errors
    await context.route('https://fonts.googleapis.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/css', body: '' })
    );
    await context.route('https://fonts.gstatic.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'font/woff2', body: '' })
    );

    await context.route('**/api/**', async (route) => {
      if (this.offlineContexts.has(context)) {
        await route.abort('internetdisconnected');
        return;
      }
      await this.handleApiRoute(route);
    });
  }

  private getAuthUserFromRequest(route: Route): { user: MockUserRecord | null; expired: boolean } {
    const headers = route.request().headers();
    const authHeader = headers['authorization'] || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) return { user: null, expired: false };
    if (this.expiredTokens.has(token)) return { user: null, expired: true };
    const user = this.usersByToken.get(token) ?? null;
    return { user, expired: false };
  }

  private async handleApiRoute(route: Route): Promise<void> {
    const req = route.request();
    const url = new URL(req.url());
    const pathname = url.pathname;
    const method = req.method();

    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = req.postDataJSON() as { email?: string; password?: string };
      const email = String(body.email || '').trim().toLowerCase();
      const user = this.usersByEmail.get(email);
      if (!user || user.password !== body.password) {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.' })
        });
        return;
      }
      this.expiredTokens.delete(user.token);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          token: user.token,
          user: {
            uid: user.uid,
            email: user.email,
            displayName: user.displayName,
            photoURL: null,
            providerId: 'password'
          }
        })
      });
      return;
    }

    if (pathname === '/api/auth/register' && method === 'POST') {
      const body = req.postDataJSON() as { displayName?: string; email?: string; password?: string };
      const email = String(body.email || '').trim().toLowerCase();
      if (this.usersByEmail.has(email)) {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Email này đã được đăng ký.' })
        });
        return;
      }
      const uid = `uid-reg-${Date.now()}`;
      const newUser: MockUserRecord = {
        uid,
        email,
        password: String(body.password || ''),
        displayName: String(body.displayName || 'Học viên'),
        token: `tok-${uid}`
      };
      this.seedUser(newUser, createDefaultState());
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          token: newUser.token,
          user: {
            uid: newUser.uid,
            email: newUser.email,
            displayName: newUser.displayName,
            photoURL: null,
            providerId: 'password'
          }
        })
      });
      return;
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
      return;
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      const { user } = this.getAuthUserFromRequest(route);
      if (!user) {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Phiên đăng nhập đã hết hạn (401).' })
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          user: {
            uid: user.uid,
            email: user.email,
            displayName: user.displayName,
            photoURL: null,
            providerId: 'password'
          }
        })
      });
      return;
    }

    const userStateMatch = pathname.match(/^\/api\/users\/([^/]+)\/state$/);
    if (userStateMatch && method === 'GET') {
      if (this.getStateDelayMs > 0) {
        await new Promise((r) => setTimeout(r, this.getStateDelayMs));
      }
      const targetUid = decodeURIComponent(userStateMatch[1]);
      const { user } = this.getAuthUserFromRequest(route);
      if (!user) {
        this.stateGetLog.push({ uid: targetUid, status: 401 });
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Phiên đăng nhập đã hết hạn (401). Vui lòng đăng nhập lại.' })
        });
        return;
      }
      if (user.uid !== targetUid) {
        this.stateGetLog.push({ uid: targetUid, status: 403 });
        await route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Truy cập chéo tài khoản bị từ chối (403 IDOR).' })
        });
        return;
      }
      const rec = this.statesByUid.get(targetUid) ?? {
        state: createDefaultState(),
        version: 1,
        updatedAt: new Date().toISOString()
      };
      this.stateGetLog.push({ uid: targetUid, status: 200 });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(rec)
      });
      return;
    }

    const mutationMatch = pathname.match(/^\/api\/users\/([^/]+)\/mutations$/);
    if (mutationMatch && method === 'POST') {
      if (this.mutationDelayMs > 0) {
        await new Promise((r) => setTimeout(r, this.mutationDelayMs));
      }
      const targetUid = decodeURIComponent(mutationMatch[1]);
      const { user } = this.getAuthUserFromRequest(route);
      const token = (req.headers()['authorization'] || '').replace(/^Bearer\s+/i, '').trim();

      if (!user) {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Phiên đăng nhập đã hết hạn (401). Vui lòng đăng nhập lại.' })
        });
        return;
      }
      if (user.uid !== targetUid) {
        await route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Không có quyền ghi vào tài khoản khác (403).' })
        });
        return;
      }

      const body = req.postDataJSON() as {
        idempotencyKey?: string;
        operation?: string;
        entity?: string;
        entityId?: string;
        payload?: Record<string, unknown>;
        state?: unknown;
      };
      const idempotencyKey = String(body.idempotencyKey || req.headers()['x-idempotency-key'] || '');

      this.mutationLog.push({
        uid: targetUid,
        token,
        idempotencyKey,
        operation: String(body.operation || ''),
        entity: String(body.entity || ''),
        entityId: String(body.entityId || ''),
        payload: body.payload || {}
      });

      if (this.persistentMutationError) {
        await route.fulfill({
          status: this.persistentMutationError.status,
          contentType: 'application/json',
          body: JSON.stringify({ message: this.persistentMutationError.message })
        });
        return;
      }

      if (this.nextMutationError) {
        const err = this.nextMutationError;
        this.nextMutationError = null;
        await route.fulfill({
          status: err.status,
          contentType: 'application/json',
          body: JSON.stringify({ message: err.message })
        });
        return;
      }

      const existing = this.statesByUid.get(targetUid) ?? {
        state: createDefaultState(),
        version: 1,
        updatedAt: new Date().toISOString()
      };

      if (idempotencyKey && this.appliedIdempotencyKeys.has(idempotencyKey)) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ version: existing.version, deduplicated: true })
        });
        return;
      }

      if (idempotencyKey) this.appliedIdempotencyKeys.add(idempotencyKey);

      const nextVersion = existing.version + 1;
      const incomingState = body.state ? sanitizeState(body.state) : existing.state;
      let serverEntityId: string | undefined;

      if (body.entity === 'vocab' && body.operation === 'create' && body.entityId?.startsWith('temp_vocab_')) {
        serverEntityId = `srv_vocab_${nextVersion}_${Math.random().toString(36).slice(2, 6)}`;
        incomingState.customVocab = incomingState.customVocab.map((v) =>
          v.id === body.entityId ? { ...v, id: serverEntityId as string } : v
        );
      }

      this.statesByUid.set(targetUid, {
        state: incomingState,
        version: nextVersion,
        updatedAt: new Date().toISOString()
      });

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          version: nextVersion,
          serverEntityId,
          state: incomingState
        })
      });
      return;
    }

    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ message: `Unknown API path: ${pathname}` })
    });
  }
}
