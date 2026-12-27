import { doc, getDoc, onSnapshot, setDoc, type Unsubscribe } from 'firebase/firestore';
import { getFirebaseDb } from './firebase';
import { sanitizeState, type AppState } from '../schemas/app.schema';
import type { AuthUser } from './auth.service';

const SCHEMA_VERSION = 3;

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
  await setDoc(
    ref,
    {
      uid: user.uid,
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
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const payload = snap.data();
  const rawState = payload && typeof payload === 'object' && 'state' in payload ? payload.state : payload;
  return sanitizeState(rawState);
}

export async function saveAccountStateToFirestore(uid: string, state: AppState): Promise<void> {
  const ref = getUserStateRef(uid);
  if (!ref) return;
  const cleanState = sanitizeState(state);
  await setDoc(
    ref,
    {
      uid,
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
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.metadata.hasPendingWrites || !snap.exists()) return;
      const payload = snap.data();
      const rawState = payload && typeof payload === 'object' && 'state' in payload ? payload.state : payload;
      onRemoteState(sanitizeState(rawState));
    },
    (err) => {
      onError(err instanceof Error ? err : new Error(String(err)));
    }
  );
}
