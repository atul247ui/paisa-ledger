/**
 * Phase 0 Security Rules Verification Matrix — PaisaLedger
 *
 * Documents the 12 adversarial payloads ("Dirty Dozen") designed to verify
 * that firestore.rules denies every cross-user, spoofing, poisoning, and
 * schema-violation write. Run against the Firebase Local Emulator Suite if
 * @firebase/rules-unit-testing is installed locally.
 */

export const DIRTY_DOZEN_CASES = [
  {
    id: 1,
    name: 'Cross-user read',
    operation: 'get /users/userA/transactions/tx1 as userB',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user list',
    operation: 'list /users/userA/transactions where ownerId == userA as userB',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Spoofed ownerId on create',
    operation: 'create /users/userA/transactions/tx1 with ownerId: userB as userA',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow field on create',
    operation: 'create /users/userA/transactions/tx1 with extra isAdmin: true',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow field on update',
    operation: 'update /users/userA/transactions/tx1 adding verified: true',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Negative amount',
    operation: 'create /users/userA/transactions/tx1 with amount: -500',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Unverified email token',
    operation: 'create /users/userA/transactions/tx1 with email_verified: false',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Document ID poisoning',
    operation: 'create /users/userA/transactions/bad$id',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-forged createdAt timestamp',
    operation: 'create /users/userA/transactions/tx1 with createdAt in 2020',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable ownerId mutation',
    operation: 'update /users/userA/subscriptions/sub1 changing ownerId',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized tags list / non-string tag',
    operation: 'create /users/userA/transactions/tx1 with 9 tags or tags: [12345]',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Invalid paymentMethod or oversized title',
    operation: 'create /users/userA/transactions/tx1 with paymentMethod: crypto',
    expected: 'PERMISSION_DENIED',
  },
] as const;
