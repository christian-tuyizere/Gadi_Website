# AuraMart Kigali — Security Specification

## 1. Roles & Trust Boundaries
- **Guest (unauthenticated):** Can browse products and read `/productOverrides/{productId}` only. Cannot read/list `/users`, `/users/{uid}/cart`, `/orders`, or `/admins`, and cannot write anywhere.
- **Verified Customer (`isVerified()`):** Signed in via Google with verified email. Can read/write their own `/users/{uid}` and `/users/{uid}/cart/{itemId}`, create `/orders/{orderId}` owned by themselves (`status == 'Pending'`, `paymentStatus` in `['Unpaid', 'Awaiting Verification']`), list/get only their own orders (`ownerId == request.auth.uid`), cancel their own `Pending` order, or mark their own `Pending` order's payment as `'Awaiting Verification'`.
- **Verified Store Admin (`isAdmin()`):** Verified Google email `izerechrix@gmail.com` (`email_verified == true`) OR matching document in `/admins/{uid}`. Can read/update/delete all orders, read user profiles, and create/update/delete `/productOverrides/{productId}`. Cannot write `/admins` from the client.

## 2. Core Invariants
1. Default-deny catch-all at root (`match /{document=**} { allow read, write: if false; }`).
2. Strict document ID bounds (`isValidId()` <= 128 chars, alphanumeric/underscore/hyphen).
3. Strict schema enforcement (`hasAll` + `hasOnly`) and type + `.size()` limits on every string and list.
4. Server timestamps (`createdAt == request.time`, `updatedAt == request.time`).
5. Immutable ownership and financial metadata on orders (`ownerId`, `orderCode`, `items`, `subtotalRwf`, `createdAt`).
6. No blanket `allow read: if isSignedIn()` on private collections; `allow list` validates `resource.data`.
7. State transitions constrained: customers cannot self-approve `Paid`, `Confirmed`, `Out for Delivery`, or `Delivered`.
8. Safe image URLs in product overrides (`https://` or `http://` or empty, bounded length).

## 3. Dirty Dozen Attack Scenarios (Unit Test Matrix)
1. Unauthenticated read/list on `/orders` -> DENY.
2. Unauthenticated write on `/productOverrides/1` -> DENY.
3. Customer A reading Customer B's `/orders/{id}` -> DENY.
4. Customer A listing `/orders` without `where('ownerId', '==', uid)` -> DENY.
5. Customer creating an order with `ownerId: victimUid` -> DENY.
6. Customer creating an order with `status: 'Delivered'` or `paymentStatus: 'Paid'` -> DENY.
7. Customer updating an order's `subtotalRwf` or `items` after creation -> DENY.
8. Customer updating their order to `paymentStatus: 'Paid'` -> DENY.
9. Customer injecting extra field (`isAdmin: true`) into `/users/{uid}` -> DENY.
10. Customer passing oversized string (`displayName` > 100 chars) or > 30 order items -> DENY.
11. Customer trying to write `/admins/{uid}` -> DENY.
12. Admin with `email_verified: false` spoofing `izerechrix@gmail.com` -> DENY.
