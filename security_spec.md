# UMR PERFUME — Firestore Security Specification

## 1. Data Invariants
1. **Admin Authority**: Only the verified founder email (`umarkhaskheli776@gmail.com` with `email_verified == true`) or UIDs explicitly registered in `/admins/{uid}` may create, edit, or delete catalog products, change store settings, read AI operations logs, or advance order fulfillment states.
2. **PII Isolation**: Customer PII (`customerName`, `phone`, `email`, `address`, `postalCode`) lives exclusively in `/orders/{orderId}` and is never exposed via blanket `list` or public `get`. Public order tracking uses `/order_tracking/{orderCode}` which contains zero PII and disallows `list` enumeration.
3. **Order Integrity & Atomicity**: Creating an order and its tracking stub requires strict schema keys, server-enforced `request.time` timestamps, non-negative monetary totals, bounded item arrays (`1 <= items.size() <= 20`), and atomic `existsAfter` linkage on `order_tracking`.
4. **Immutable Ownership & Timestamps**: `createdAt`, `customerUid`, and `orderCode` cannot be altered after creation.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Product**: Non-admin or admin attempts to write `products/p1` with an undeclared field `secretMargin: 999`.
2. **Oversized Product ID Poisoning**: Attempting `setDoc(doc(db, 'products', 'a'.repeat(200)), ...)` fails `isValidId`.
3. **Unverified Admin Email Spoof**: Signed-in user with `email: 'umarkhaskheli776@gmail.com'` and `email_verified: false` attempts to delete a product.
4. **Privilege Escalation via `/admins`**: Non-admin user attempts to write `/admins/{theirUid}` to grant themselves admin role.
5. **PII Scraping via Order List**: Unauthenticated user or non-owner signed-in user executes `getDocs(collection(db, 'orders'))` without matching `customerUid`.
6. **Cross-User Order Read**: Signed-in user A attempts `getDoc(doc(db, 'orders', 'orderBelongingToUserB'))`.
7. **Order Status Shortcutting on Create**: Customer attempts to create an order directly with `status: 'delivered'` or `paymentStatus: 'verified_paid'`.
8. **Negative Total Tampering**: Customer attempts to create an order with `totalAmount: -500` or `subtotal: -1`.
9. **Client Timestamp Forgery**: Customer submits `createdAt: new Date(0)` instead of `serverTimestamp()`.
10. **Unbounded Array Exhaustion**: Order payload includes `items` array with 25 elements or non-map element at index 0.
11. **Public Tracking Enumeration**: Anonymous user executes `getDocs(collection(db, 'order_tracking'))` (`list` is denied).
12. **Orphaned Tracking Stub**: Client attempts to create `/order_tracking/UMR-9999` pointing to a non-existent `orderId` without an atomic batch creating `/orders/{orderId}`.
13. **Orphaned Video Chunk Injection**: Non-admin or admin attempts to write `/video_assets/missingId/chunks/0000` without an existing parent `/video_assets/missingId` manifest (`exists` Master Gate rejects).
14. **Inflated View Counter Tampering**: Visitor attempts to set `totalViews: 5000` or read private `/store_metrics/summary` without admin credentials (`+1` atomic step check & `isAdmin()` read reject).
15. **Oversized Product Gallery Array**: Admin or attacker submits `imageUrls` with 10 entries or non-string / oversized URLs (> 6 items or > 500 chars rejected by Total Array Guarding).


