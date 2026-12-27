import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User
} from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { getFirebaseAuth, isFirebaseConfigured } from './firebase';
import { LoginFormSchema, RegisterFormSchema, ResetPasswordSchema } from '../schemas/app.schema';

export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  providerId: string;
}

export function toAuthUser(user: User): AuthUser {
  const email = user.email || '';
  const fallbackName = email ? email.split('@')[0] : 'Học viên EngBoost';
  return {
    uid: user.uid,
    email,
    displayName: user.displayName?.trim() || fallbackName,
    photoURL: user.photoURL || null,
    providerId: user.providerData[0]?.providerId || 'password'
  };
}

export function mapFirebaseAuthError(err: unknown): string {
  if (err instanceof FirebaseError) {
    switch (err.code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.';
      case 'auth/email-already-in-use':
        return 'Email này đã được đăng ký. Hãy chuyển sang tab Đăng nhập hoặc dùng Quên mật khẩu.';
      case 'auth/weak-password':
        return 'Mật khẩu quá yếu. Vui lòng nhập ít nhất 6 ký tự.';
      case 'auth/invalid-email':
        return 'Địa chỉ email không hợp lệ.';
      case 'auth/user-disabled':
        return 'Tài khoản này đã bị vô hiệu hóa.';
      case 'auth/too-many-requests':
        return 'Bạn thử đăng nhập quá nhiều lần. Vui lòng chờ vài phút rồi thử lại.';
      case 'auth/network-request-failed':
        return 'Mất kết nối mạng. Vui lòng kiểm tra Internet và thử lại.';
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.';
      case 'auth/popup-blocked':
        return 'Trình duyệt chặn cửa sổ bật lên (popup). Đang chuyển sang đăng nhập toàn trang...';
      case 'auth/unauthorized-domain':
        return 'Tên miền hiện tại chưa được cấp phép trong Firebase Auth → Authorized domains.';
      case 'auth/operation-not-allowed':
        return 'Phương thức đăng nhập này chưa được bật trong Firebase Console → Authentication → Sign-in method.';
      default:
        return `Lỗi xác thực (${err.code}): ${err.message}`;
    }
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Đã xảy ra lỗi xác thực không xác định. Vui lòng thử lại.';
}

export function subscribeAuthState(callback: (user: AuthUser | null) => void): () => void {
  const auth = getFirebaseAuth();
  if (!auth) {
    callback(null);
    return () => {
      // No-op unsubscribe when Firebase is not configured
    };
  }

  // Resolve any pending Google redirect result cleanly
  getRedirectResult(auth).catch((err) => {
    console.warn('Google redirect result warning:', err);
  });

  return onAuthStateChanged(auth, (fbUser) => {
    callback(fbUser ? toAuthUser(fbUser) : null);
  });
}

export async function signInWithEmail(email: string, password: string): Promise<AuthUser> {
  const parsed = LoginFormSchema.safeParse({ email, password });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Thông tin đăng nhập không hợp lệ.');
  }
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Firebase chưa được cấu hình. Hãy điền biến môi trường trong file .env.');
  }
  try {
    const cred = await signInWithEmailAndPassword(auth, parsed.data.email, parsed.data.password);
    return toAuthUser(cred.user);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function signUpWithEmail(
  displayName: string,
  email: string,
  password: string,
  confirmPassword: string
): Promise<AuthUser> {
  const parsed = RegisterFormSchema.safeParse({ displayName, email, password, confirmPassword });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Thông tin đăng ký không hợp lệ.');
  }
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Firebase chưa được cấu hình. Hãy điền biến môi trường trong file .env.');
  }
  try {
    const cred = await createUserWithEmailAndPassword(auth, parsed.data.email, parsed.data.password);
    await updateProfile(cred.user, { displayName: parsed.data.displayName });
    return {
      ...toAuthUser(cred.user),
      displayName: parsed.data.displayName
    };
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function signInWithGoogle(): Promise<AuthUser | null> {
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Firebase chưa được cấu hình. Hãy điền biến môi trường trong file .env.');
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(auth, provider);
    return toAuthUser(cred.user);
  } catch (err) {
    if (err instanceof FirebaseError && err.code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  const parsed = ResetPasswordSchema.safeParse({ email });
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Email không hợp lệ.');
  }
  const auth = getFirebaseAuth();
  if (!auth) {
    throw new Error('Firebase chưa được cấu hình.');
  }
  try {
    await sendPasswordResetEmail(auth, parsed.data.email);
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function signOutAccount(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  await signOut(auth);
}

export { isFirebaseConfigured };
