import { auth } from './config';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  code?: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function extractFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    return String((error as { code?: unknown }).code || '');
  }
  if (error instanceof Error) {
    try {
      const parsed = JSON.parse(error.message) as { code?: string; error?: string };
      if (parsed?.code) return parsed.code;
    } catch {
      // ignore non-JSON error message
    }
  }
  return '';
}

export function getFirebaseErrorMessage(error: unknown): string {
  const code = extractFirebaseErrorCode(error);
  const rawMessage =
    error instanceof Error
      ? (() => {
          try {
            const parsed = JSON.parse(error.message) as { error?: string };
            return parsed?.error || error.message;
          } catch {
            return error.message;
          }
        })()
      : String(error || 'Kesalahan tidak diketahui');

  if (code === 'permission-denied' || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('Missing or insufficient permissions')) {
    return 'Akses ditolak oleh aturan keamanan Firestore. Pastikan akun Anda terdaftar aktif dan memiliki izin akses.';
  }
  if (code === 'unauthenticated' || rawMessage.includes('UNAUTHENTICATED')) {
    return 'Sesi autentikasi Firebase berakhir. Silakan login ulang.';
  }
  if (code === 'unavailable' || rawMessage.includes('the client is offline') || rawMessage.includes('Failed to get document because the client is offline')) {
    return 'Koneksi ke server Firebase terputus atau perangkat sedang offline. Periksa jaringan internet Anda.';
  }
  if (code === 'resource-exhausted' || rawMessage.includes('Quota exceeded')) {
    return 'Kuota pemakaian harian Firestore tercapai. Silakan coba beberapa saat lagi atau periksa konsol Firebase.';
  }
  if (code === 'failed-precondition') {
    return 'Operasi Firestore gagal karena indeks atau kondisi data belum terpenuhi.';
  }
  if (code === 'invalid-argument') {
    return 'Format data tidak sesuai untuk disimpan ke Firestore.';
  }
  if (code === 'deadline-exceeded') {
    return 'Waktu koneksi ke server Firebase habis. Periksa koneksi internet dan coba lagi.';
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
    return `Domain "${host}" belum diizinkan di Firebase Authentication. Tambahkan "${host}" di Firebase Console -> Authentication -> Settings -> Authorized domains.`;
  }
  if (code === 'auth/popup-blocked') {
    return 'Popup login Google diblokir oleh browser. Izinkan popup atau lanjutkan melalui redirect login.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Gagal menghubungi server autentikasi Firebase. Periksa koneksi internet Anda.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Username atau password tidak valid, atau akun belum terdaftar.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Username tersebut sudah terdaftar di sistem autentikasi Firebase. Gunakan username lain.';
  }
  if (code === 'auth/weak-password') {
    return 'Password minimal harus terdiri dari 6 karakter.';
  }
  if (code === 'auth/invalid-email') {
    return 'Format username tidak valid. Gunakan huruf, angka, titik, garis bawah (_), atau tanda hubung (-).';
  }
  if (code === 'auth/too-many-requests') {
    return 'Terlalu banyak percobaan login. Tunggu beberapa saat sebelum mencoba lagi.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Login Email/Password belum diaktifkan di Firebase Console. Aktifkan provider Email/Password pada menu Authentication -> Sign-in method.';
  }
  return rawMessage;
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const code = extractFirebaseErrorCode(error);
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    ...(code ? { code } : {}),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  throw new Error(JSON.stringify(errInfo));
}
