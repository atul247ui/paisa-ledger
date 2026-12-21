# Security Specification — PaisaLedger

## 1. Data Invariants
- Every user's profile, transactions, subscriptions, and savings goals are strictly isolated under `/users/{userId}`.
- No authenticated user can read, list, create, update, or delete any document under another user's `{userId}` path.
- `request.auth.token.email_verified == true` is required for all read/write access.
- `ownerId` (or `uid` on `/users/{userId}`) must equal `request.auth.uid` on create and remain immutable on update.
- All document ID path variables pass `isValidId()` (`^[a-zA-Z0-9_\\-]+$`, length `1..128`).
- `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
- Strict `hasAll()` + `hasOnly()` key enforcement on create, and action-scoped `affectedKeys().hasOnly()` on update.
- `tags` list is bounded to at most 8 items and validates `tags[0]` is a non-empty string (`<= 24` chars) when non-empty.
- `categoryBudgets` map is bounded to at most 20 entries.
- No global `list` access on `/users`; `allow list` on subcollections explicitly checks `resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Cross-user read**: User B requests `get /users/userA/transactions/tx1`.
2. **Cross-user list**: User B queries `list /users/userA/transactions` where `ownerId == 'userA'`.
3. **Spoofed ownerId on create**: User A creates `/users/userA/transactions/tx1` with `{ ownerId: "userB", ... }`.
4. **Shadow/ghost field on create**: User A creates a transaction with extra `{ isAdmin: true }`.
5. **Shadow/ghost field on update**: User A updates a transaction adding `{ verified: true }`.
6. **Negative amount**: User A creates a transaction with `{ amount: -500 }`.
7. **Unverified email token**: User with `email_verified: false` attempts to write a transaction.
8. **ID poisoning**: User A creates `/users/userA/transactions/<150-char string>` or `/users/userA/transactions/bad$id`.
9. **Client-forged timestamp**: User A creates a transaction with `createdAt: Timestamp(2020-01-01)` instead of `request.time`.
10. **Immutable field mutation**: User A updates `ownerId` or `createdAt` on an existing subscription.
11. **Oversized tags array / value poisoning**: User A writes `tags: ["a","b","c","d","e","f","g","h","i"]` (9 tags) or `tags: [12345]`.
12. **Unbounded categoryBudgets / invalid paymentMethod**: User A writes `paymentMethod: "crypto"` or a 10KB `title` string.
