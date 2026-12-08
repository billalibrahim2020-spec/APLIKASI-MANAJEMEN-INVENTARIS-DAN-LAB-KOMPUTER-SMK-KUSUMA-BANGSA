# Security Specification (`firestore.rules`)

## 1. Data Invariants
1. **Default Deny Safety Net**: Any unmapped collection path (`/{document=**}`) denies all reads and writes.
2. **Verified Identity & Zero Blanket Access**: Only authenticated users who are either the verified Google bootstrap administrator (`billalibrahim2020@gmail.com` with `email_verified == true`), listed in `/admins/{uid}`, or listed as `active == true` in `/staff_members/{uid}` may access school data. Random self-registered Email/Password accounts without an Admin-issued `/staff_members/{uid}` or `/admins/{uid}` record have zero read/write access.
3. **No Self-Assigned Privilege Escalation**: A user cannot grant themselves `Admin` or `Petugas Lab` privileges in `user_profiles`, `admins`, `staff_accounts`, or `staff_members`. Claiming `/staff_members/{uid}` via `staff_invites` requires a verified non-password Google identity (`email_verified == true`) matching an active invite; username/password accounts can only be provisioned by an existing Admin (or via the immutable one-time `admins_meta/labkom_bootstrap` lock for `labkom@smkkusumabangsa.internal`).
4. **PII Isolation & Zero Password Storage**: `/user_profiles/{uid}` is strictly readable and writable only by the owner (`request.auth.uid == uid`) or `isAdmin()`. Passwords are handled exclusively by Firebase Authentication and never stored in Firestore (`/staff_accounts`).
5. **Temporal Integrity & Immutability**: Every document creation requires `createdAt == request.time && updatedAt == request.time`, and every update enforces `createdAt == existing().createdAt && updatedAt == request.time && updatedBy == request.auth.uid`.
6. **Terminal State Locking**: Once an `ItemLoan` reaches `'Sudah Dikembalikan'` or `'Dibatalkan'`, or a `LabLoan` reaches `'Selesai Digunakan'`, `'Dibatalkan'`, or `'Ditolak'`, non-admin staff cannot mutate it.
7. **Strict Key & Size Bounds**: Every document enforces `keys().hasAll(...) && keys().hasOnly(...)` on create, action-scoped `affectedKeys().hasOnly(...)` on update, and `.size()` limits on all strings and bounded arrays.
8. **Public Suggestion Write-Only Isolation & Append-Only History**: Unauthenticated teachers/students may `get` only the non-sensitive `public_catalog/lab_devices` dropdown document (never `list`) and may only `create` in `saran_pengguna/{reportId}` with `status == 'Menunggu Pemeriksaan'`, `request.time` timestamps, and empty admin fields/history. Only `isAdmin()` can `get`, `list`, `update`, or `delete` `saran_pengguna`, and updates cannot alter the reporter's original fields and must append to `riwayatPenanganan`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated List Read**: Unauthenticated client lists `school_inventory` -> `PERMISSION_DENIED`.
2. **Random Uninvited Signed-In User Read**: Verified Google user not in `admins` or `staff_members` reads `inspection_sessions` -> `PERMISSION_DENIED`.
3. **Unverified Email Write**: Token with `email == 'billalibrahim2020@gmail.com'` and `email_verified == false` writes `app_config/main` -> `PERMISSION_DENIED`.
4. **Shadow Ghost Field Injection**: Operator creates `school_inventory/item1` with an extra `{ isVerified: true }` ghost field -> `PERMISSION_DENIED`.
5. **Privilege Escalation on `staff_members`**: Invited `'Viewer'` user creates `staff_members/{uid}` setting `role: 'Admin'` -> `PERMISSION_DENIED`.
6. **PII Cross-User Read**: Non-admin staff attempts `get` on `user_profiles/otherUid` -> `PERMISSION_DENIED`.
7. **Client Timestamp Forgery**: Operator creates `lab_units/unit1` with hardcoded past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Client writes document with ID `'../../../bad_id_$$$'` or 200-char ID -> `PERMISSION_DENIED`.
9. **Resource Exhaustion (1MB String)**: Client injects 500KB string into `notes` on `lab_units` -> `PERMISSION_DENIED`.
10. **Viewer Write Attempt**: Staff with `role == 'Viewer'` updates `inspection_sessions/s1` -> `PERMISSION_DENIED`.
11. **Terminal Loan State Reopen**: Non-admin operator attempts to revert `item_loans/loan1` from `'Sudah Dikembalikan'` back to `'Dipinjam'` -> `PERMISSION_DENIED`.
12. **Immutable Audit Tampering**: Non-admin operator attempts to overwrite `createdAt` or `qty` during loan return action (`affectedKeys` guard) -> `PERMISSION_DENIED`.
