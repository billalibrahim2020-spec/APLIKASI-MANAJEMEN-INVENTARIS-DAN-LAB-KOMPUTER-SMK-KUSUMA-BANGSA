import { deleteApp, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  DocumentReference,
  DocumentSnapshot,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  limit,
  onSnapshot,
  Query,
  query,
  QuerySnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { StaffAccountRecord, StaffInviteRecord, UserRole } from '../types';
import { auth, db, googleProvider } from './config';
import {
  buildFirestoreErrorInfo,
  extractFirebaseErrorCode,
  handleFirestoreError,
  OperationType,
} from './errors';

export const BOOTSTRAP_ADMIN_EMAIL = 'billalibrahim2020@gmail.com';
export const VIRTUAL_STAFF_DOMAIN = 'smkkusumabangsa.internal';
export const LABKOM_DEFAULT_USERNAME = 'labkom';
export const LABKOM_AUTH_EMAIL = `${LABKOM_DEFAULT_USERNAME}@${VIRTUAL_STAFF_DOMAIN}`;

export function normalizeStaffUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 60);
}

export function usernameToAuthEmail(usernameOrEmail: string): string {
  const trimmed = usernameOrEmail.trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.includes('@')) return trimmed.slice(0, 200);
  const cleanUser = normalizeStaffUsername(trimmed);
  return cleanUser ? `${cleanUser}@${VIRTUAL_STAFF_DOMAIN}` : '';
}

export function extractDisplayUsername(email: string): string {
  const lower = email.trim().toLowerCase();
  const suffix = `@${VIRTUAL_STAFF_DOMAIN}`;
  if (lower.endsWith(suffix)) {
    return lower.slice(0, -suffix.length);
  }
  return lower;
}

async function getDocServerFirst(ref: DocumentReference): Promise<DocumentSnapshot> {
  try {
    return await getDocFromServer(ref);
  } catch (err) {
    const code = extractFirebaseErrorCode(err);
    const msg = err instanceof Error ? err.message : '';
    if (code === 'unavailable' || msg.includes('offline')) {
      return getDoc(ref);
    }
    throw err;
  }
}

async function getDocsServerFirst(q: Query): Promise<QuerySnapshot> {
  try {
    return await getDocsFromServer(q);
  } catch (err) {
    const code = extractFirebaseErrorCode(err);
    const msg = err instanceof Error ? err.message : '';
    if (code === 'unavailable' || msg.includes('offline')) {
      return getDocs(q);
    }
    throw err;
  }
}

export interface CloudStaffAccess {
  authorized: boolean;
  isBootstrapAdmin: boolean;
  role: UserRole;
  displayName: string;
  username: string;
  email: string;
  uid: string;
  reason?: 'not_verified' | 'not_invited' | 'inactive';
}

export function normalizeInviteId(email: string): string {
  const clean = email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_');
  return `inv_${clean}`.slice(0, 128);
}

export async function signInWithUsernamePassword(
  usernameInput: string,
  password: string
): Promise<User> {
  const normalizedUser = normalizeStaffUsername(usernameInput);
  const authEmail = usernameToAuthEmail(usernameInput);
  if (!authEmail || !password) {
    throw new Error('Username dan password wajib diisi.');
  }

  try {
    const cred = await signInWithEmailAndPassword(auth, authEmail, password);
    return cred.user;
  } catch (error) {
    const code = extractFirebaseErrorCode(error);
    if (
      (code === 'auth/user-not-found' || code === 'auth/invalid-credential') &&
      normalizedUser === LABKOM_DEFAULT_USERNAME &&
      password === 'Admin123'
    ) {
      try {
        const created = await createUserWithEmailAndPassword(auth, LABKOM_AUTH_EMAIL, 'Admin123');
        return created.user;
      } catch (createErr) {
        const createCode = extractFirebaseErrorCode(createErr);
        if (createCode === 'auth/email-already-in-use') {
          throw error;
        }
        throw createErr;
      }
    }
    throw error;
  }
}

export async function signInWithGooglePopup(): Promise<User | null> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    return cred.user;
  } catch (error) {
    const code = extractFirebaseErrorCode(error);
    if (code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw error;
  }
}

export async function checkGoogleRedirectResult(): Promise<User | null> {
  try {
    const cred = await getRedirectResult(auth);
    return cred?.user || null;
  } catch (error) {
    console.error('Redirect sign-in error:', error);
    throw error;
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function resolveAndRegisterStaffAccess(user: User): Promise<CloudStaffAccess> {
  const email = (user.email || '').trim().toLowerCase();
  const isPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  const username = extractDisplayUsername(email);
  const fallbackName =
    username === LABKOM_DEFAULT_USERNAME
      ? 'Administrator Labkom'
      : username || email.split('@')[0] || 'Petugas Labkom';
  const displayName = (user.displayName || fallbackName).slice(0, 200);

  if (!email || (!isPasswordProvider && !user.emailVerified)) {
    return {
      authorized: false,
      isBootstrapAdmin: false,
      role: 'Viewer',
      displayName,
      username,
      email,
      uid: user.uid,
      reason: 'not_verified',
    };
  }

  const isGoogleBootstrapAdmin =
    !isPasswordProvider && user.emailVerified && email === BOOTSTRAP_ADMIN_EMAIL;

  // 1. Verified Google Bootstrap Admin
  if (isGoogleBootstrapAdmin) {
    await ensureUserProfileAndAdmin(user, email, displayName, 'Admin', true);
    return {
      authorized: true,
      isBootstrapAdmin: true,
      role: 'Admin',
      displayName,
      username: email,
      email,
      uid: user.uid,
    };
  }

  // 2. Existing admins/{uid}
  try {
    const adminSnap = await getDocServerFirst(doc(db, 'admins', user.uid));
    if (adminSnap.exists()) {
      let resolvedName = displayName;
      if (isPasswordProvider) {
        try {
          const accSnap = await getDocServerFirst(doc(db, 'staff_accounts', user.uid));
          if (accSnap.exists()) {
            const accData = accSnap.data();
            if (accData.active === false && username !== LABKOM_DEFAULT_USERNAME) {
              return {
                authorized: false,
                isBootstrapAdmin: false,
                role: 'Viewer',
                displayName,
                username,
                email,
                uid: user.uid,
                reason: 'inactive',
              };
            }
            if (accData.fullName) {
              resolvedName = String(accData.fullName).slice(0, 200);
            }
          } else {
            await setDoc(doc(db, 'staff_accounts', user.uid), {
              uid: user.uid,
              username: username || LABKOM_DEFAULT_USERNAME,
              email,
              fullName: resolvedName,
              role: 'Admin',
              active: true,
              createdBy: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (accErr) {
          console.warn('Unable to sync staff_accounts metadata for admin:', accErr);
        }
      }

      await ensureUserProfileAndAdmin(user, email, resolvedName, 'Admin', false);
      return {
        authorized: true,
        isBootstrapAdmin: email === LABKOM_AUTH_EMAIL,
        role: 'Admin',
        displayName: resolvedName,
        username,
        email,
        uid: user.uid,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `admins/${user.uid}`);
  }

  // 3. One-time bootstrap claim for primary labkom account
  if (isPasswordProvider && email === LABKOM_AUTH_EMAIL) {
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'admins_meta', 'labkom_bootstrap'), {
        id: 'labkom_bootstrap',
        uid: user.uid,
        email: LABKOM_AUTH_EMAIL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'admins', user.uid), {
        uid: user.uid,
        email: LABKOM_AUTH_EMAIL,
        grantedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'user_profiles', user.uid), {
        uid: user.uid,
        email: LABKOM_AUTH_EMAIL,
        displayName: 'Administrator Labkom',
        role: 'Admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'staff_accounts', user.uid), {
        uid: user.uid,
        username: LABKOM_DEFAULT_USERNAME,
        email: LABKOM_AUTH_EMAIL,
        fullName: 'Administrator Labkom',
        role: 'Admin',
        active: true,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      return {
        authorized: true,
        isBootstrapAdmin: true,
        role: 'Admin',
        displayName: 'Administrator Labkom',
        username: LABKOM_DEFAULT_USERNAME,
        email: LABKOM_AUTH_EMAIL,
        uid: user.uid,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `admins/${user.uid}`);
    }
  }

  // 4. Existing staff_members/{uid} (for both username/password and Google invited staff)
  try {
    const staffSnap = await getDocServerFirst(doc(db, 'staff_members', user.uid));
    if (staffSnap.exists()) {
      const data = staffSnap.data();
      if (data.active === true) {
        const role = (data.role as UserRole) || 'Viewer';
        const resolvedName = String(data.displayName || displayName).slice(0, 200);
        await ensureUserProfileAndAdmin(user, email, resolvedName, role, false);
        return {
          authorized: true,
          isBootstrapAdmin: false,
          role,
          displayName: resolvedName,
          username,
          email,
          uid: user.uid,
        };
      }
      return {
        authorized: false,
        isBootstrapAdmin: false,
        role: 'Viewer',
        displayName,
        username,
        email,
        uid: user.uid,
        reason: 'inactive',
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `staff_members/${user.uid}`);
  }

  // 5. Verified Google staff_invites lookup (never allowed for password provider)
  if (!isPasswordProvider && user.emailVerified) {
    try {
      const inviteQuery = query(
        collection(db, 'staff_invites'),
        where('email', '==', email),
        limit(1)
      );
      const inviteSnap = await getDocsServerFirst(inviteQuery);
      if (!inviteSnap.empty) {
        const inviteDoc = inviteSnap.docs[0];
        const invite = inviteDoc.data();
        if (invite.active === true) {
          const assignedRole = (invite.role as UserRole) || 'Petugas Lab';
          const batch = writeBatch(db);
          batch.set(doc(db, 'staff_members', user.uid), {
            uid: user.uid,
            email,
            displayName,
            role: assignedRole,
            active: true,
            inviteId: inviteDoc.id,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'user_profiles', user.uid), {
            uid: user.uid,
            email,
            displayName,
            ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
            role: assignedRole,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();

          return {
            authorized: true,
            isBootstrapAdmin: false,
            role: assignedRole,
            displayName,
            username: email,
            email,
            uid: user.uid,
          };
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'staff_invites');
    }
  }

  return {
    authorized: false,
    isBootstrapAdmin: false,
    role: 'Viewer',
    displayName,
    username,
    email,
    uid: user.uid,
    reason: 'not_invited',
  };
}

async function ensureUserProfileAndAdmin(
  user: User,
  email: string,
  displayName: string,
  role: UserRole,
  createAdminDoc: boolean
): Promise<void> {
  const profileRef = doc(db, 'user_profiles', user.uid);
  try {
    const profileSnap = await getDoc(profileRef);
    if (!profileSnap.exists()) {
      await setDoc(profileRef, {
        uid: user.uid,
        email,
        displayName,
        ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
        role,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (profileSnap.data().displayName !== displayName) {
      await updateDoc(profileRef, {
        displayName,
        ...(user.photoURL ? { photoURL: user.photoURL.slice(0, 500) } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `user_profiles/${user.uid}`);
  }

  if (createAdminDoc) {
    const adminRef = doc(db, 'admins', user.uid);
    try {
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) {
        await setDoc(adminRef, {
          uid: user.uid,
          email,
          grantedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `admins/${user.uid}`);
    }
  }
}

export function subscribeStaffInvites(
  onData: (invites: StaffInviteRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'staff_invites'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: StaffInviteRecord[] = snapshot.docs.map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          email: String(raw.email || ''),
          fullName: String(raw.fullName || ''),
          role: (raw.role as UserRole) || 'Petugas Lab',
          active: Boolean(raw.active),
          invitedBy: String(raw.invitedBy || ''),
        };
      });
      onData(list);
    },
    (error) => {
      buildFirestoreErrorInfo(error, OperationType.LIST, 'staff_invites');
      if (onError) onError(error);
    }
  );
}

export async function addStaffInvite(payload: {
  email: string;
  fullName: string;
  role: UserRole;
  adminUid: string;
}): Promise<void> {
  const cleanEmail = payload.email.trim().toLowerCase().slice(0, 200);
  const cleanName = payload.fullName.trim().slice(0, 200);
  const inviteId = normalizeInviteId(cleanEmail);
  const ref = doc(db, 'staff_invites', inviteId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        fullName: cleanName,
        role: payload.role,
        active: true,
        invitedBy: payload.adminUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: inviteId,
        email: cleanEmail,
        fullName: cleanName,
        role: payload.role,
        active: true,
        invitedBy: payload.adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staff_invites/${inviteId}`);
  }
}

export async function toggleStaffInvite(
  inviteId: string,
  nextActive: boolean,
  adminUid: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'staff_invites', inviteId), {
      active: nextActive,
      invitedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `staff_invites/${inviteId}`);
  }
}

export async function deleteStaffInvite(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'staff_invites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `staff_invites/${inviteId}`);
  }
}

export function subscribeStaffAccounts(
  onData: (accounts: StaffAccountRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'staff_accounts'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: StaffAccountRecord[] = snapshot.docs.map((d) => {
        const raw = d.data();
        return {
          uid: d.id,
          username: String(raw.username || ''),
          email: String(raw.email || ''),
          fullName: String(raw.fullName || ''),
          role: (raw.role as UserRole) || 'Petugas Lab',
          active: raw.active !== false,
          createdBy: String(raw.createdBy || ''),
        };
      });
      list.sort((a, b) => {
        if (a.username === LABKOM_DEFAULT_USERNAME) return -1;
        if (b.username === LABKOM_DEFAULT_USERNAME) return 1;
        return a.username.localeCompare(b.username);
      });
      onData(list);
    },
    (error) => {
      buildFirestoreErrorInfo(error, OperationType.LIST, 'staff_accounts');
      if (onError) onError(error);
    }
  );
}

export async function createUsernameStaffAccount(payload: {
  username: string;
  password: string;
  fullName: string;
  role: UserRole;
  adminUid: string;
}): Promise<StaffAccountRecord> {
  const cleanUsername = normalizeStaffUsername(payload.username);
  if (cleanUsername.length < 3) {
    throw new Error('Username minimal 3 karakter (huruf, angka, titik, _ atau -).');
  }
  if (cleanUsername === LABKOM_DEFAULT_USERNAME) {
    throw new Error('Username "labkom" sudah digunakan sebagai akun utama.');
  }
  if (payload.password.length < 6) {
    throw new Error('Password minimal 6 karakter agar dapat tersinkron dengan Firebase Auth.');
  }
  const cleanName = payload.fullName.trim().slice(0, 200);
  if (!cleanName) {
    throw new Error('Nama lengkap wajib diisi.');
  }

  const authEmail = usernameToAuthEmail(cleanUsername);
  const tempAppName = `staff_create_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const tempApp = initializeApp(firebaseConfig, tempAppName);
  const tempAuth = getAuth(tempApp);

  let newUid = '';
  try {
    const cred = await createUserWithEmailAndPassword(tempAuth, authEmail, payload.password);
    newUid = cred.user.uid;
  } finally {
    await signOut(tempAuth).catch(() => undefined);
    await deleteApp(tempApp).catch(() => undefined);
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'staff_accounts', newUid), {
      uid: newUid,
      username: cleanUsername,
      email: authEmail,
      fullName: cleanName,
      role: payload.role,
      active: true,
      createdBy: payload.adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'staff_members', newUid), {
      uid: newUid,
      email: authEmail,
      displayName: cleanName,
      role: payload.role,
      active: true,
      inviteId: `direct_admin_${payload.adminUid}`.slice(0, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (payload.role === 'Admin') {
      batch.set(doc(db, 'admins', newUid), {
        uid: newUid,
        email: authEmail,
        grantedBy: payload.adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    return {
      uid: newUid,
      username: cleanUsername,
      email: authEmail,
      fullName: cleanName,
      role: payload.role,
      active: true,
      createdBy: payload.adminUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `staff_accounts/${newUid}`);
  }
}

export async function toggleStaffAccount(
  account: StaffAccountRecord,
  nextActive: boolean,
  adminUid: string
): Promise<void> {
  if (account.username === LABKOM_DEFAULT_USERNAME) {
    throw new Error('Akun utama "labkom" tidak dapat dinonaktifkan.');
  }
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'staff_accounts', account.uid), {
      active: nextActive,
      updatedAt: serverTimestamp(),
    });

    const staffRef = doc(db, 'staff_members', account.uid);
    const staffSnap = await getDoc(staffRef);
    if (staffSnap.exists()) {
      batch.update(staffRef, {
        active: nextActive,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(staffRef, {
        uid: account.uid,
        email: account.email,
        displayName: account.fullName,
        role: account.role,
        active: nextActive,
        inviteId: `direct_admin_${adminUid}`.slice(0, 128),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (account.role === 'Admin') {
      const adminRef = doc(db, 'admins', account.uid);
      const adminSnap = await getDoc(adminRef);
      if (!nextActive && adminSnap.exists()) {
        batch.delete(adminRef);
      } else if (nextActive && !adminSnap.exists()) {
        batch.set(adminRef, {
          uid: account.uid,
          email: account.email,
          grantedBy: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `staff_accounts/${account.uid}`);
  }
}

export async function deleteStaffAccount(account: StaffAccountRecord): Promise<void> {
  if (account.username === LABKOM_DEFAULT_USERNAME) {
    throw new Error('Akun utama "labkom" tidak dapat dihapus.');
  }
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'staff_accounts', account.uid));
    batch.delete(doc(db, 'staff_members', account.uid));
    batch.delete(doc(db, 'admins', account.uid));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `staff_accounts/${account.uid}`);
  }
}
