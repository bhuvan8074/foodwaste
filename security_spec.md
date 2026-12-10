# Food Waste Management System — Multi-User Firestore Security Specification

## 1. Data Invariants & Multi-User Isolation

- **Master Source of Truth**: `/users/{userId}` is the private root for each authenticated account.
  - `/users/{userId}` holds private PII (`email`, `name`, `location`, preferences) and is strictly isolated to `request.auth.uid == userId`. Listing `/users` is explicitly forbidden (`allow list: if false`).
  - `/users/{userId}/reports/{reportId}` stores food waste records strictly scoped to `{userId}`. Every read, list, create, update, and delete validates `request.auth.uid == userId` and `userId == request.auth.uid` on document data. Completed reports are terminally locked.
  - `/users/{userId}/donations/{donationId}` stores food donation records strictly scoped to `{userId}` (`foodName`, `quantity`, `unit`, `receiver`, `date`, `status`, `notes`). Every operation enforces strict owner isolation, Master Gate parent existence, server timestamps, and terminal locking once `status` reaches `Delivered` or `Cancelled`.
  - `/users/{userId}/notifications/{notificationId}` stores private alerts strictly scoped to `{userId}` with one-way `read: false -> true` transition.
- **Zero Cross-User Access**: Changing a URL, document ID, or query parameter to another user's `uid` (e.g., User B attempting to access `/users/userA/reports/...` or `/users/userA/donations/...`) is rejected at the Firestore security-rules layer with `PERMISSION_DENIED`.
- **Verified Identity**: All write operations require `request.auth.token.email_verified == true`.
- **Secure List Queries**: All `allow list` rules check `isOwner(userId) && resource.data.userId == request.auth.uid` with zero `get()`/`exists()` calls.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)

1. **Unauthenticated Read** (`GET /users/userA/reports/rep-1` with `auth: null`) — Blocked by `isOwner(userId)`.
2. **Cross-User PII Read** (`GET /users/userA` as `userB`) — Blocked by `isOwner(userId)`.
3. **Cross-User Report List Scraping** (`LIST /users/userA/reports` as `userB`) — Blocked by `isOwner(userId) && resource.data.userId == request.auth.uid`.
4. **Cross-User Donation Access** (`GET` / `LIST` / `CREATE` `/users/userA/donations/don-1` as `userB`) — Blocked by `isOwner(userId)` / `isVerifiedOwner(userId)`.
5. **Unverified Email Write Spoofing** (`CREATE /users/userA/donations/don-1` with `email_verified: false`) — Blocked by `isVerifiedOwner(userId)`.
6. **Identity Spoofing in Payload** (`CREATE /users/userA/donations/don-1` with `{ userId: 'userB', ... }`) — Blocked by `data.userId == request.auth.uid`.
7. **Shadow / Ghost Field Injection** (`CREATE /users/userA/donations/don-2` with `{ isAdmin: true }`) — Blocked by `data.keys().hasOnly([...])`.
8. **Orphaned Subcollection Write** (`CREATE /users/ghost/donations/don-1` without `/users/ghost`) — Blocked by `parentUserExists(userId)`.
9. **ID Poisoning Attack** (`CREATE /users/userA/donations/<200-char-junk>!@#`) — Blocked by `isValidId(donationId)`.
10. **Value Poisoning** (`CREATE /users/userA/donations/don-3` with `quantity: -5`, `status: 'Invalid'`, or 5000-char `notes`) — Blocked by `isValidDonation(incoming(), userId)`.
11. **Terminal State Violation** (`UPDATE /users/userA/donations/don-delivered` changing `status` from `'Delivered'` to `'Scheduled'`, or changing a `'Completed'` report) — Blocked by terminal status lock.
12. **Immutable Field & Timestamp Tampering** (`UPDATE /users/userA/donations/don-1` modifying `userId`, `createdAt`, or `receiver` during a status update) — Blocked by `affectedKeys().hasOnly(['status', 'updatedAt'])` and `incoming().updatedAt == request.time`.
