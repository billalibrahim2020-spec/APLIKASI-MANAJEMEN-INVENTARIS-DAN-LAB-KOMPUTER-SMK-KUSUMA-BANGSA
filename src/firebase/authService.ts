import {
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { StaffInviteRecord, UserRole } from '../types';
import { auth, db, googleProvider } from './config';
import { handleFirestoreError, OperationType } from './errors';

export const BOOTSTRAP_ADMIN_EMAIL = 'billalibrahim2020@gmail.com';

export interface CloudStaffAccess {
  authorized: boolean;
  isBootstrapAdmin: boolean;
  role: UserRole;
  displayName: string;
  email: string;
  uid: string;
  reason?: 'not_verified' | 'not_invited';
}

export function normalizeInviteId(email: string): string {
  const clean = email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_');
  return `inv_${clean}`.slice(0, 128);
}

export async function signInWithGooglePopup(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function resolveAndRegisterStaffAccess(user: User): Promise<CloudStaffAccess> {
  const email = (user.email || '').trim().toLowerCase();
  const displayName = (user.displayName || email.split('@')[0] || 'Petugas Labkom').slice(0, 200);

  if (!user.emailVerified || !email) {
    return {
      authorized: false,
      isBootstrapAdmin: false,
      role: 'Viewer',
      displayName,
      email,
      uid: user.uid,
      reason: 'not_verified',
    };
  }

  const isBootstrapAdmin = email === BOOTSTRAP_ADMIN_EMAIL;

  // 1. Bootstrap admin or explicit admins/{uid}
  if (isBootstrapAdmin) {
    await ensureUserProfileAndAdmin(user, email, displayName, 'Admin', true);
    return {
      authorized: true,
      isBootstrapAdmin: true,
      role: 'Admin',
      displayName,
      email,
      uid: user.uid,
    };
  }

  try {
    const adminSnap = await getDoc(doc(db, 'admins', user.uid));
    if (adminSnap.exists()) {
      await ensureUserProfileAndAdmin(user, email, displayName, 'Admin', false);
      return {
        authorized: true,
        isBootstrapAdmin: false,
        role: 'Admin',
        displayName,
        email,
        uid: user.uid,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `admins/${user.uid}`);
  }

  // 2. Existing active staff_members/{uid}
  try {
    const staffSnap = await getDoc(doc(db, 'staff_members', user.uid));
    if (staffSnap.exists()) {
      const data = staffSnap.data();
      if (data.active === true) {
        const role = (data.role as UserRole) || 'Viewer';
        await ensureUserProfileAndAdmin(user, email, displayName, role, false);
        return {
          authorized: true,
          isBootstrapAdmin: false,
          role,
          displayName,
          email,
          uid: user.uid,
        };
      }
      return {
        authorized: false,
        isBootstrapAdmin: false,
        role: 'Viewer',
        displayName,
        email,
        uid: user.uid,
        reason: 'not_invited',
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `staff_members/${user.uid}`);
  }

  // 3. Check staff_invites matching this verified email
  try {
    const inviteQuery = query(
      collection(db, 'staff_invites'),
      where('email', '==', email),
      limit(1)
    );
    const inviteSnap = await getDocs(inviteQuery);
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
          email,
          uid: user.uid,
        };
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'staff_invites');
  }

  return {
    authorized: false,
    isBootstrapAdmin: false,
    role: 'Viewer',
    displayName,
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
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, 'staff_invites');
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
