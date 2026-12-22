# Security Specification — MUBA DELIVERY FOOD + GoRide

## 1. Data Invariants
1. **Identity Integrity**: Every document created under `users/{userId}`, `drivers/{driverUid}`, `orders/{orderId}`, `notifications/{notificationId}`, or `goride/{rideId}` must match `request.auth.uid` on its owner/creator field.
2. **No Oversized Base64 Bloat**: Photo fields (`motorPhotoUrl`, `selfiePhotoUrl`, `simCPhotoUrl`) must be valid HTTPS/asset URLs, empty `""`, or compact `<= 110 KB` `data:image/...` strings.
3. **Locked Delivery Pricing**: `deliveryFeeEstimate` is locked by system formula (`5000 + km * 2000`) and cannot be altered by unauthorized actors after creation.
4. **Driver PII & Live Location Scoping**: Driver docs (`drivers/{driverUid}`) store live GPS (`lat`, `lng`) directly inside `drivers/{driverUid}`. Non-owners and non-admins can ONLY `get` or `list` drivers whose `isOnline == true` (enforced in rules via `resource.data.isOnline == true`); offline driver PII is strictly private to owner or admin.
5. **Action-Based State Transitions & Terminal Locking**: Orders and GoRide rides cannot transition back from `SAMPAI` or `DITOLAK` except customer rating (`customerRating`, `customerReview`) on `SAMPAI`.
6. **Master Gate on Chat Subcollection**: `orders/{orderId}/messages/{messageId}` checks parent `orders/{orderId}` via `get()` so only order participants or admin can read/write.
7. **Server Timestamps**: `createdAt` and `updatedAt` are strictly validated against `request.time`.
8. **9 Canonical Collections Only**: `users` (+ `savedAddresses`), `drivers`, `merchants` (+ `menus`), `menus`, `orders` (+ `messages`), `goride`, `notifications`, `admins`, `settings`. Legacy `driverLocations`, `drivers/{id}/location`, `warungs`, `promos`, and `customers` are removed.

## 2. The "Dirty Dozen" Payloads (Adversarial Audit Cases)
1. Unauthenticated write to `drivers/{uid}` -> `PERMISSION_DENIED`.
2. Shadow field (`isAdmin: true`) injected on `users/{uid}` create -> `PERMISSION_DENIED` (`keys().hasOnly(...)`).
3. Oversized or invalid `data:` URI written to `drivers/{uid}.motorPhotoUrl` -> `PERMISSION_DENIED`.
4. Non-owner reading an offline driver's doc `drivers/{otherUid}` -> `PERMISSION_DENIED`.
5. Spoofed `customerUid` on `orders/{orderId}` create -> `PERMISSION_DENIED`.
6. Non-participant reading or writing `orders/{orderId}/messages/{msgId}` -> `PERMISSION_DENIED`.
7. Mutating locked `deliveryFeeEstimate` during driver status update -> `PERMISSION_DENIED` (`affectedKeys().hasOnly(...)`).
8. Reopening a completed (`SAMPAI`) order back to `DIPESAN` -> `PERMISSION_DENIED`.
9. Injecting oversized (`> 128` chars or invalid chars) document ID -> `PERMISSION_DENIED` (`isValidId`).
10. Creating `admins/{uid}` with mismatched `verifiedPinHash` -> `PERMISSION_DENIED`.
11. Modifying `settings/adminConfig` as non-admin -> `PERMISSION_DENIED`.
12. Blanket un-scoped `list` query on `drivers` without `where('isOnline', '==', true)` or Admin -> `PERMISSION_DENIED`.
