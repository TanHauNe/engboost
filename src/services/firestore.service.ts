import { doc, getDoc, onSnapshot, setDoc, type Unsubscribe } from 'firebase/firestore';
import { getFirebaseAuth, getFirebaseDb } from './firebase';
import { sanitizeState, type AppState } from '../schemas/app.schema';
import type { AuthUser } from './auth.service';
import { assertAccountOwnership } from './account-isolation';

const SCHEMA_VERSION = 3;

function assertFirebaseOwner(uid: string): void {
  const activeUid = getFirebaseAuth()?.currentUser?.uid ?? null;
  assertAccountOwnership(uid, activeUid);
}

function getUserProfileRef(uid: string) {
  const db = getFirebaseDb();
  if (!db) return null;
  return doc(db, 'users', uid);
}

function getUserStateRef(uid: string) {
  const db = getFirebaseDb();
  if (!db) return null;
  return doc(db, 'users', uid, 'appData', 'state');
}

export async function upsertUserProfile(user: AuthUser): Promise<void> {
  const ref = getUserProfileRef(user.uid);
  if (!ref) return;
  assertFirebaseOwner(user.uid);
  await setDoc(
    ref,
    {
      uid: user.uid,
      ownerId: user.uid,
      email: user.email,
      displayName: user.displayName,
      photoURL: user.photoURL,
      providerId: user.providerId,
      lastLoginAt: new Date().toISOString()
    },
    { merge: true }
  );
}

export async function loadAccountStateFromFirestore(uid: string): Promise<AppState | null> {
  const ref = getUserStateRef(uid);
  if (!ref) return null;
  assertFirebaseOwner(uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const payload = snap.data();
  if (payload && typeof payload === 'object' && 'uid' in payload && payload.uid !== uid) {
    throw new Error('Phát hiện dữ liệu không khớp tài khoản hiện tại.');
  }
  const rawState = payload && typeof payload === 'object' && 'state' in payload ? payload.state : payload;
  return sanitizeState(rawState);
}

/**
 * Parallelize initial profile upsert + account state load (eliminates request waterfall).
 */
export async function loadAccountBundleFromFirestore(user: AuthUser): Promise<AppState | null> {
  const [, remoteState] = await Promise.all([
    upsertUserProfile(user),
    loadAccountStateFromFirestore(user.uid)
  ]);
  return remoteState;
}

export async function saveAccountStateToFirestore(uid: string, state: AppState): Promise<void> {
  const ref = getUserStateRef(uid);
  if (!ref) return;
  assertFirebaseOwner(uid);
  const cleanState = sanitizeState(state);
  await setDoc(
    ref,
    {
      uid,
      ownerId: uid,
      schemaVersion: SCHEMA_VERSION,
      state: cleanState,
      updatedAt: cleanState.updatedAt || new Date().toISOString()
    },
    { merge: true }
  );
}

export function subscribeAccountState(
  uid: string,
  onRemoteState: (remoteState: AppState) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const ref = getUserStateRef(uid);
  if (!ref) {
    return () => {
      // No-op when Firestore is unavailable
    };
  }
  assertFirebaseOwner(uid);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.metadata.hasPendingWrites || !snap.exists()) return;
      const payload = snap.data();
      if (payload && typeof payload === 'object' && 'uid' in payload && payload.uid !== uid) {
        return;
      }
      const rawState = payload && typeof payload === 'object' && 'state' in payload ? payload.state : payload;
      onRemoteState(sanitizeState(rawState));
    },
    (err) => {
      onError(err instanceof Error ? err : new Error(String(err)));
    }
  );
}
