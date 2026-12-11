# Security Specification — PERSONAL AI ASSISTANT

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and its subcollections can only be read or written by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **PII Isolation**: User email and phone number reside exclusively in `/users/{userId}/private/info` and are separated from `/users/{userId}` workspace preferences.
3. **Immutable Audit Trail**: Documents in `/users/{userId}/auditLogs/{logId}` are append-only (`allow create` only; `allow update, delete: if false`).
4. **No Plaintext Social Credentials**: `integrations` documents store only connection status, permissions, and account labels; raw passwords or OAuth secrets are strictly prohibited.
5. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must equal `request.time` on write, and `createdAt` and `ownerId`/`uid` are immutable after creation.
6. **Path & Payload Bounds**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars) and every string/list field has an explicit maximum length.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Cross-Tenant Read**: User B reads `/users/{userA}/inboxMessages/{msgId}`.
2. **Cross-Tenant List**: User B queries `/users/{userA}/memories`.
3. **Spoofed OwnerId on Create**: User A creates a task in `/users/{userA}/tasks/t1` with `ownerId: userB`.
4. **Shadow Field Injection**: User A creates a `UserProfile` with an extra field `isAdmin: true`.
5. **Unverified Email Write**: Authenticated user with `email_verified: false` tries to create a reminder.
6. **Timestamp Forgery**: User A creates a memory with `createdAt` backdated instead of `request.time`.
7. **Immutable Field Mutation**: User A updates a task and changes `ownerId` or `createdAt`.
8. **Type Poisoning**: User A updates `TaskItem.status` with a boolean `true` instead of `'completed'`.
9. **Oversized ID Poisoning**: User A attempts to write to `/users/{userA}/tasks/` with a 500-character ID or invalid characters (`../admin`).
10. **Audit Log Tampering**: User A attempts to `update` or `delete` an entry in `/users/{userA}/auditLogs/{logId}`.
11. **Unbounded Array Attack**: User A updates `UserProfile.vipContacts` with 50 elements (`> 25` max) or non-string items.
12. **Terminal State Bypass**: User A attempts to reactivate a `completed` `AiCallReminder` directly back to `scheduled` without creating a new occurrence, or injects invalid status enum values.
