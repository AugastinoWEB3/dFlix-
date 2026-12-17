# dFlix+ Firestore Security Specification (Phase 0 & Phase 2)

## Data Invariants
1. **PII Isolation**: `/users/{userId}` documents contain user email addresses and private preferences. Only the owning authenticated user (`request.auth.uid == userId`) or a verified administrator (`analytics_admin`, `content_admin`, `super_admin`) may read them. Non-admin users can never list `/users`.
2. **RBAC Privilege Separation**: Administrator roles live exclusively in `/admins/{userId}`. Only the verified Super Admin (bootstrapped email `frank.gwaza.FG@gmail.com` with `email_verified == true` or an existing `super_admin` in `/admins`) may create, update, or delete `/admins` records. Regular users cannot elevate their own `vipStatus` or assign themselves roles.
3. **Series Hierarchy Master Gate**: A `Season` cannot be created without an existing parent `/series/{seriesId}` document and matching `seriesId`. An `Episode` cannot be created without existing parent `/series/{seriesId}` and `/series/{seriesId}/seasons/{seasonId}` documents with matching IDs.
4. **Published Content Visibility**: Unauthenticated and non-admin readers may only read/list `movies`, `series`, `seasons`, `episodes`, `videos`, `news`, `categories`, `genres`, and `notifications` whose `status == 'published'`, `heroBanners` and `vipPlans` where `isActive == true`, and `comments` where `status == 'visible'`.
5. **Atomic Like Synchronization**: Like documents use deterministic IDs (`${uid}_${contentType}_${contentId}`). Updating `likesCount` on a movie, series, episode, video, news article, or comment by a regular user is restricted to `+1` (only when the corresponding like doc transitions `!exists` -> `existsAfter`) or `-1` (only when it transitions `exists` -> `!existsAfter`).
6. **Atomic Unique View Synchronization**: Content view records use immutable deterministic IDs (`/contentViews/${uid}_${contentType}_${contentId}` for `movie`, `series`, `episode`, `video`, `news`). Updating `viewsCount`/`uniqueViewsCount` on `movies`, `series`, `episodes`, `videos`, or `news` by `+1` is permitted ONLY when the corresponding `/contentViews/{viewId}` record transitions atomically from `!exists` to `existsAfter`. Updating `/contentViews` is unconditionally denied; deleting `/contentViews` or resetting `viewsCount`/`uniqueViewsCount` to `0` on `movies`, `series`, `episodes`, `videos`, or `news` is restricted exclusively to `isSuperAdmin()`.
7. **Strict Temporal & Key Integrity**: Every `create` validates exact required and allowed keys (`hasAll` + `hasOnly`) and server timestamp (`request.time`). Every `update` invokes its `isValid[Entity](incoming())` helper first and restricts changed keys via `affectedKeys().hasOnly(...)`.
8. **ID Poisoning & Payload Limits**: Every single-document `get`/`create`/`update`/`delete` enforces `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars; `isValidViewId` up to 270 chars for compound view keys). Every string enforces `.size()` bounds; every array enforces `.size() <= MAX` and validates index-0 element type.
9. **VIP Payment Integrity**: Regular users cannot write to `/vipSubscriptions` or modify `vipStatus`/`vipExpiresAt` in `/users/{userId}`.

## Dirty Dozen Adversarial Payloads
1. **Self-Assigned Super Admin**: Regular user writes `/admins/{uid}` with `{ role: "super_admin" }` -> `PERMISSION_DENIED`.
2. **VIP Self-Upgrade**: User updates `/users/{uid}` setting `vipStatus: "annual"` -> `PERMISSION_DENIED`.
3. **Shadow Ghost Field Injection**: User creates `/users/{uid}` with extra field `isVerified: true` -> `PERMISSION_DENIED`.
4. **Unverified Admin Email Spoof**: Caller has `email: "frank.gwaza.FG@gmail.com"` with `email_verified: false` creating a movie -> `PERMISSION_DENIED`.
5. **Cross-User PII Read**: User A reads `/users/{userB}` -> `PERMISSION_DENIED`.
6. **Blanket User List Scrape**: Regular user lists `/users` -> `PERMISSION_DENIED`.
7. **Draft Content Leak**: Unauthenticated user queries `/movies` without `where('status', '==', 'published')` -> `PERMISSION_DENIED`.
8. **Orphaned Episode Injection**: Content admin attempts to create `/series/missing/seasons/s1/episodes/e1` when parent season does not exist -> `PERMISSION_DENIED`.
9. **Spoofed Comment Author**: User A creates `/comments/c1` with `userId: "userB"` -> `PERMISSION_DENIED`.
10. **Desynchronized Like Counter Inflation**: User increments `movies/m1.likesCount` by `+50` or without creating `/likes/{uid}_movie_m1` -> `PERMISSION_DENIED`.
11. **Backdated Timestamp Spoof**: User creates `/comments/c1` with client-supplied past timestamp instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
12. **ID Poisoning & Oversized Body**: User creates `/comments/${'x'.repeat(200)}` or `body` > 2000 chars -> `PERMISSION_DENIED`.
13. **Duplicate / Desynchronized View Inflation**: User increments `movies/m1.viewsCount` without creating `/contentViews/{uid}_movie_m1`, or increments after `/contentViews/{uid}_movie_m1` already exists -> `PERMISSION_DENIED`.
14. **Cross-User Notification Deletion**: User A creates or deletes `/users/{userB}/notificationDeletions/{notificationId}` or attempts to delete `/notifications/{notificationId}` directly -> `PERMISSION_DENIED`.
15. **Desynchronized Episode View Inflation**: User increments `/series/s1/seasons/sn1/episodes/ep1.viewsCount` without atomically creating `/contentViews/{uid}_episode_ep1` -> `PERMISSION_DENIED`.
16. **Desynchronized Episode Like Manipulation**: User increments or decrements `/series/s1/seasons/sn1/episodes/ep1.likesCount` without matching `/likes/{uid}_episode_ep1` create/delete -> `PERMISSION_DENIED`.

## Relationship Mapping
- `/users/{userId}` owns `/myList`, `/watchHistory`, `/searchHistory`, `/notificationReads`, and `/notificationDeletions`.
- `/series/{seriesId}` owns `/seasons/{seasonId}`, which owns `/episodes/{episodeId}`.
- `/admins/{userId}` is the Master Source of Truth for role escalation (`super_admin`, `content_admin`, `analytics_admin`).
- `/likes/{userId_contentType_contentId}` pairs atomically with `likesCount` on `movies`, `series`, `episodes`, `videos`, `news`, and `comments`.
- `/contentViews/{userId_contentType_contentId}` pairs atomically with `viewsCount`/`uniqueViewsCount` on `movies`, `series`, `episodes`, `videos`, and `news`.
