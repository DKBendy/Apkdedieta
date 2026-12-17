# NutriFlow Security Specification (Phase 0: Payload-First TDD)

## 1. Data Invariants
1. **Default-Deny Catch-All**: No Firestore document is readable or writable unless explicitly matched and verified.
2. **Verified Google Identity & Strict Ownership**: Only authenticated users with `request.auth != null && request.auth.token.email_verified == true` may access `/users/{userId}` and its subcollections, and only when `request.auth.uid == userId`.
3. **PII Isolation**: `/users/{userId}` contains PII (`email`, `displayName`). `allow list` on `/users` is explicitly `false`, and `allow get` is strictly restricted to `isVerifiedOwner(userId)`.
4. **Master Gate Relational Sync**: Every subcollection read (`get`), `update`, and `delete` checks `exists(/databases/$(database)/documents/users/$(userId))` and verifies parent `uid == request.auth.uid`. Every subcollection `create` verifies `existsAfter(...)` and `getAfter(...).data.uid == request.auth.uid` to guarantee zero orphaned records even inside atomic `writeBatch` operations.
5. **Query Enforcer Without Read-Amplification**: `allow list` on subcollections never invokes `get()`/`exists()`, enforcing `isVerifiedOwner(userId) && existing().ownerId == request.auth.uid`.
6. **Path ID & String Size Guard**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), day IDs strictly match `^\d{4}-\d{2}-\d{2}$`, and every string and list enforces explicit `.size()` boundaries.
7. **Temporal & Ownership Immutability**: `uid`, `ownerId`, `date`, and `createdAt` cannot be modified after creation; `createdAt == request.time` on `create` and `updatedAt == request.time` on both `create` and `update`.
8. **Zero Shadow/Ghost Fields**: Every `create` verifies exact `keys().hasAll(...)` and `keys().hasOnly(...)`; every `update` is gated by `isValid[Entity]` plus action-scoped `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Spoofing**: Authenticated user with `email_verified: false` attempts `create` at `/users/{uid}`. Must return `PERMISSION_DENIED`.
2. **Cross-Tenant Profile Read (PII Leak)**: Authenticated user `uid_B` attempts `get` on `/users/uid_A`. Must return `PERMISSION_DENIED`.
3. **Collection Enumeration Scraping**: Authenticated user attempts `list` on `/users`. Must return `PERMISSION_DENIED`.
4. **Shadow/Privilege Field Injection**: Owner attempts `create` or `update` on `/users/{uid}` injecting `{ isAdmin: true, role: "admin" }`. Must return `PERMISSION_DENIED`.
5. **Identity Spoofing on Create**: User `uid_A` creates `/users/uid_A/days/2026-12-03` with `ownerId: "uid_B"`. Must return `PERMISSION_DENIED`.
6. **Immutable Ownership Tampering on Update**: Owner attempts `update` on `/users/{uid}/weightLogs/log_1` changing `ownerId` or `createdAt`. Must return `PERMISSION_DENIED`.
7. **Timestamp Forgery**: Owner sends `updatedAt: "2020-01-01T00:00:00Z"` instead of server `request.time`. Must return `PERMISSION_DENIED`.
8. **Path Poisoning (Oversized/Invalid ID)**: Owner attempts `create` at `/users/{uid}/customFoods/../../evil` or 200-char doc ID or `/days/not-a-date`. Must return `PERMISSION_DENIED`.
9. **Denial-of-Wallet String Bomb**: Owner sends a 50KB `note` string on `weightLogs` or `name` on `customFoods`. Must return `PERMISSION_DENIED`.
10. **Unbounded List Exhaustion**: Owner sends 10 `waterPresets` (limit 5) or 150 `foods` in a day record (limit 120). Must return `PERMISSION_DENIED`.
11. **Value Type Poisoning**: Owner sends `{ water: "lots" }` or `{ water: -500 }` on `/users/{uid}/days/2026-12-03`. Must return `PERMISSION_DENIED`.
12. **Orphaned Subcollection Write**: User attempts `create` on `/users/{uid}/customFoods/f1`, `/users/{uid}/bodyMeasurements/m1`, or `/users/{uid}/shoppingItems/s1` when parent `/users/{uid}` does not exist (and is not created in the same batch). Must return `PERMISSION_DENIED`.
13. **Measurement Range & Category Poisoning**: Owner attempts to write `{ waistCm: 9999 }` in `/users/{uid}/bodyMeasurements/{entryId}` or `{ category: "invalid" }` in `/users/{uid}/shoppingItems/{itemId}`. Must return `PERMISSION_DENIED`.
