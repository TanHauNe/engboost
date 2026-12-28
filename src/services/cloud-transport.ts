import { FirebaseError } from 'firebase/app';
import { sanitizeState, type AppState } from '../schemas/app.schema';
import type { AuthUser } from './auth.service';
import { assertAccountOwnership } from './account-isolation';
import {
  loadAccountBundleFromFirestore,
  saveAccountStateToFirestore,
  subscribeAccountState
} from './firestore.service';
import type { OutboxEntity, OutboxOperation } from './offline-db.service';

export type BackendMode = 'firebase' | 'http';

export function getBackendMode(): BackendMode {
  const raw = typeof import.meta.env.VITE_BACKEND_MODE === 'string'
    ? import.meta.env.VITE_BACKEND_MODE.trim().toLowerCase()
    : '';
  return raw === 'http' ? 'http' : 'firebase';
}

export function getHttpApiBaseUrl(): string {
  const raw = typeof import.meta.env.VITE_API_BASE_URL === 'string'
    ? import.meta.env.VITE_API_BASE_URL.trim()
    : '';
  return raw.replace(/\/+$/, '');
}

const HTTP_SESSION_STORAGE_KEY = 'engboost_http_session_v1';

export interface HttpSessionRecord {
  token: string;
  user: AuthUser;
}

export function readHttpSession(): HttpSessionRecord | null {
  try {
    const raw = localStorage.getItem(HTTP_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<HttpSessionRecord>;
    if (
      typeof parsed.token === 'string' &&
      parsed.token.length > 0 &&
      parsed.user &&
      typeof parsed.user.uid === 'string' &&
      parsed.user.uid.length > 0
    ) {
      return {
        token: parsed.token,
        user: {
          uid: parsed.user.uid,
          email: String(parsed.user.email || ''),
          displayName: String(parsed.user.displayName || 'Học viên EngBoost'),
          photoURL: parsed.user.photoURL ?? null,
          providerId: String(parsed.user.providerId || 'password')
        }
      };
    }
  } catch (err) {
    console.warn('Could not read HTTP auth session:', err);
  }
  return null;
}

export function writeHttpSession(session: HttpSessionRecord | null): void {
  try {
    if (!session) {
      localStorage.removeItem(HTTP_SESSION_STORAGE_KEY);
    } else {
      localStorage.setItem(HTTP_SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch (err) {
    console.warn('Could not persist HTTP auth session:', err);
  }
}

export class CloudHttpError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly isNetworkError: boolean;
  public readonly retryAfterMs: number | null;

  constructor(
    status: number,
    message: string,
    options: { code?: string; isNetworkError?: boolean; retryAfterMs?: number | null } = {}
  ) {
    super(message);
    this.name = 'CloudHttpError';
    this.status = status;
    this.code = options.code || `HTTP_${status}`;
    this.isNetworkError = Boolean(options.isNetworkError);
    this.retryAfterMs = options.retryAfterMs ?? null;
  }
}

export function normalizeCloudError(err: unknown): CloudHttpError {
  if (err instanceof CloudHttpError) return err;

  if (err instanceof FirebaseError) {
    switch (err.code) {
      case 'unauthenticated':
        return new CloudHttpError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', { code: err.code });
      case 'permission-denied':
        return new CloudHttpError(403, 'Không có quyền truy cập tài nguyên này (403).', { code: err.code });
      case 'not-found':
        return new CloudHttpError(404, 'Không tìm thấy dữ liệu trên máy chủ (404).', { code: err.code });
      case 'invalid-argument':
        return new CloudHttpError(400, 'Dữ liệu gửi lên không hợp lệ (400).', { code: err.code });
      case 'aborted':
      case 'failed-precondition':
        return new CloudHttpError(409, 'Xung đột dữ liệu với thiết bị khác (409).', { code: err.code });
      case 'resource-exhausted':
        return new CloudHttpError(429, 'Máy chủ đang giới hạn tần suất (429). Đang thử lại...', { code: err.code });
      case 'unavailable':
      case 'deadline-exceeded':
        return new CloudHttpError(503, 'Kết nối máy chủ tạm gián đoạn. Đang chờ thử lại...', {
          code: err.code,
          isNetworkError: true
        });
      default:
        return new CloudHttpError(500, err.message || 'Lỗi máy chủ Firebase.', { code: err.code });
    }
  }

  if (err instanceof DOMException && err.name === 'AbortError') {
    return new CloudHttpError(0, 'Yêu cầu đã bị hủy hoặc quá thời gian chờ.', {
      code: 'ABORTED',
      isNetworkError: true
    });
  }

  if (err instanceof TypeError || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return new CloudHttpError(0, 'Mất kết nối mạng. Thay đổi được lưu cục bộ và sẽ tự đồng bộ.', {
      code: 'NETWORK_OFFLINE',
      isNetworkError: true
    });
  }

  if (err instanceof Error) {
    return new CloudHttpError(500, err.message || 'Lỗi đồng bộ không xác định.');
  }

  return new CloudHttpError(500, 'Lỗi đồng bộ không xác định.');
}

export interface RemoteStateResponse {
  state: AppState | null;
  version: number;
  updatedAt: string | null;
}

export interface MutationRequest {
  idempotencyKey: string;
  userId: string;
  operation: OutboxOperation;
  entity: OutboxEntity;
  entityId: string;
  payload: Record<string, unknown>;
  baseVersion: number;
  stateSnapshot: AppState;
}

export interface MutationResponse {
  version: number;
  serverEntityId?: string;
  state?: AppState;
}

// Request deduplication map keyed by userId
const inFlightReads = new Map<string, Promise<RemoteStateResponse>>();

async function httpFetchJson<T>(
  path: string,
  init: RequestInit & { token?: string; timeoutMs?: number } = {}
): Promise<T> {
  const baseUrl = getHttpApiBaseUrl();
  const url = `${baseUrl}${path}`;
  const controller = new AbortController();
  const timeoutMs = init.timeoutMs ?? 15000;
  const externalSignal = init.signal;

  const onExternalAbort = (): void => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    ...(init.token ? { Authorization: `Bearer ${init.token}` } : {})
  };

  try {
    const res = await fetch(url, {
      ...init,
      headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
      signal: controller.signal,
      cache: 'no-store'
    });

    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { message?: string; code?: string };
      const retryHeader = res.headers.get('retry-after');
      const retryAfterSec = retryHeader ? Number(retryHeader) : Number.NaN;
      const fallbackMsg =
        res.status === 401
          ? 'Phiên đăng nhập đã hết hạn (401). Vui lòng đăng nhập lại.'
          : res.status === 403
            ? 'Không có quyền truy cập dữ liệu tài khoản này (403).'
            : res.status === 404
              ? 'Không tìm thấy tài nguyên yêu cầu (404).'
              : res.status === 409
                ? 'Phát hiện xung đột phiên bản dữ liệu trên máy chủ (409).'
                : res.status === 400
                  ? 'Dữ liệu không hợp lệ (400).'
                  : `Lỗi máy chủ (${res.status}).`;

      throw new CloudHttpError(res.status, body.message || fallbackMsg, {
        code: body.code,
        retryAfterMs: Number.isFinite(retryAfterSec) ? retryAfterSec * 1000 : null
      });
    }

    return (await res.json()) as T;
  } catch (err) {
    throw normalizeCloudError(err);
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function fetchRemoteAccountState(
  user: AuthUser,
  options: { signal?: AbortSignal; force?: boolean } = {}
): Promise<RemoteStateResponse> {
  const mode = getBackendMode();

  if (!options.force) {
    const existing = inFlightReads.get(user.uid);
    if (existing) return existing;
  }

  const run = (async (): Promise<RemoteStateResponse> => {
    if (mode === 'http') {
      const session = readHttpSession();
      assertAccountOwnership(user.uid, session?.user.uid ?? null);
      const data = await httpFetchJson<{
        state?: unknown;
        version?: number;
        updatedAt?: string | null;
      }>(`/api/users/${encodeURIComponent(user.uid)}/state`, {
        method: 'GET',
        token: session?.token,
        signal: options.signal
      });
      return {
        state: data.state ? sanitizeState(data.state) : null,
        version: typeof data.version === 'number' ? data.version : 1,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null
      };
    }

    const remote = await loadAccountBundleFromFirestore(user);
    return {
      state: remote,
      version: remote?.updatedAt ? Date.parse(remote.updatedAt) || 1 : 0,
      updatedAt: remote?.updatedAt ?? null
    };
  })();

  inFlightReads.set(user.uid, run);
  try {
    return await run;
  } finally {
    if (inFlightReads.get(user.uid) === run) {
      inFlightReads.delete(user.uid);
    }
  }
}

export async function sendCloudMutation(
  req: MutationRequest,
  activeUid: string | null,
  signal?: AbortSignal
): Promise<MutationResponse> {
  assertAccountOwnership(req.userId, activeUid);
  const mode = getBackendMode();

  if (mode === 'http') {
    const session = readHttpSession();
    assertAccountOwnership(req.userId, session?.user.uid ?? null);
    const data = await httpFetchJson<{
      version?: number;
      serverEntityId?: string;
      state?: unknown;
    }>(`/api/users/${encodeURIComponent(req.userId)}/mutations`, {
      method: 'POST',
      token: session?.token,
      signal,
      headers: {
        'X-Idempotency-Key': req.idempotencyKey
      },
      body: JSON.stringify({
        idempotencyKey: req.idempotencyKey,
        operation: req.operation,
        entity: req.entity,
        entityId: req.entityId,
        payload: req.payload,
        baseVersion: req.baseVersion,
        state: sanitizeState(req.stateSnapshot)
      })
    });
    return {
      version: typeof data.version === 'number' ? data.version : req.baseVersion + 1,
      serverEntityId: data.serverEntityId,
      state: data.state ? sanitizeState(data.state) : undefined
    };
  }

  try {
    await saveAccountStateToFirestore(req.userId, req.stateSnapshot);
    return {
      version: Date.now()
    };
  } catch (err) {
    throw normalizeCloudError(err);
  }
}

export async function saveFullRemoteAccountState(
  userId: string,
  state: AppState,
  activeUid: string | null,
  baseVersion = 0,
  signal?: AbortSignal
): Promise<MutationResponse> {
  return sendCloudMutation(
    {
      idempotencyKey: `snapshot_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      userId,
      operation: 'update',
      entity: 'state',
      entityId: 'full',
      payload: {},
      baseVersion,
      stateSnapshot: state
    },
    activeUid,
    signal
  );
}

/**
 * Attempt to probe cross-account read via HTTP transport (verifies server-side IDOR protection).
 */
export async function probeUserStateEndpoint(targetUid: string): Promise<Response> {
  const session = readHttpSession();
  const baseUrl = getHttpApiBaseUrl();
  return fetch(`${baseUrl}/api/users/${encodeURIComponent(targetUid)}/state`, {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {})
    }
  });
}

export function subscribeRemoteAccountState(
  userId: string,
  onRemoteState: (remoteState: AppState) => void,
  onError: (err: Error) => void
): () => void {
  if (getBackendMode() === 'http') {
    return () => {
      // HTTP mode uses BroadcastChannel + SWR refetch on visibility/online
    };
  }
  return subscribeAccountState(userId, onRemoteState, onError);
}

export { httpFetchJson };
