# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every path not explicitly matched is denied (`allow read, write: if false`).
2. **Email Verification Gate**: All authenticated mutations require `request.auth.token.email_verified == true`.
3. **Admin Privilege Boundary**: Admin access is strictly gated on `isVerifiedUser() && (request.auth.token.email == 'vishvanathmokashi@gmail.com' || exists(/databases/.../admins/$(request.auth.uid)))`. Only primary admin (`vishvanathmokashi@gmail.com`) may grant or revoke `/admins/{userId}`.
4. **Zero-Trust Subscription Grants**: Regular users cannot self-assign `plan: 'pro_monthly'` or `role: 'admin'`. A user may claim `pro_monthly` ONLY atomically with an `/payments/{paymentId}` receipt (`existsAfter` + `getAfter`) OR against an active Admin-issued `/subscription_grants/{grantId}` matching `request.auth.token.email`.
5. **Hashed Access Keys & Public Config Separation**: `/access_keys` stores SHA-256 digests (`keyHash`) and is strictly readable and writable only by `isAdmin()`. `/platform_config/global` stores no PII and only `isAdmin()` may modify it.

## 2. The "Dirty Dozen" Attack Payloads
1. Student attempts to update own `/users/{uid}` with `role: 'admin'`. -> `PERMISSION_DENIED`
2. Student attempts to set `plan: 'pro_monthly'` on `/users/{uid}` without a payment or matching grant. -> `PERMISSION_DENIED`
3. Unverified email user tries to spoof `email: 'vishvanathmokashi@gmail.com'` with `email_verified: false`. -> `PERMISSION_DENIED`
4. Student tries to create or update `/platform_config/global` to raise `freeDailyAiLimit` or disable maintenance mode. -> `PERMISSION_DENIED`
5. Student tries to `get` or `list` `/access_keys`. -> `PERMISSION_DENIED`
6. Student tries to create a `/subscription_grants/{id}` for their own email. -> `PERMISSION_DENIED`
7. Student tries to claim another user's `/subscription_grants/{otherGrantId}` where `email != request.auth.token.email`. -> `PERMISSION_DENIED`
8. Co-admin tries to add themselves or another user into `/admins/{uid}` (only `vishvanathmokashi@gmail.com` allowed). -> `PERMISSION_DENIED`
9. Student sends a shadow field `isSuperUser: true` on `/users/{uid}` update. -> `PERMISSION_DENIED`
10. Student injects a 200-char document ID (`../admin`) into `/practicals/{id}`. -> `PERMISSION_DENIED`
11. Student tries to `list` all `/users` or `/payments` documents. -> `PERMISSION_DENIED`
12. Student modifies an immutable `createdAt` or `ownerId` field on `/practicals/{id}`. -> `PERMISSION_DENIED`
