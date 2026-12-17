/**
 * Security Rules Specification Verification Tests (Dirty Dozen)
 * Run with @firebase/rules-unit-testing against the Firestore emulator.
 */
export const dirtyDozenPayloads = [
  { name: 'Shadow Field Injection on Product', path: 'products/umr-edp-30ml', extraField: 'secretMargin' },
  { name: 'Oversized Product ID Poisoning', path: 'products/' + 'a'.repeat(200) },
  { name: 'Unverified Admin Email Spoof', email: 'umarkhaskheli776@gmail.com', emailVerified: false },
  { name: 'Privilege Escalation via /admins', path: 'admins/attackerUid' },
  { name: 'PII Scraping via Order List', operation: 'list', path: 'orders' },
  { name: 'Cross-User Order Read', operation: 'get', path: 'orders/userBOrder' },
  { name: 'Order Status Shortcutting on Create', status: 'delivered' },
  { name: 'Negative Total Tampering', totalAmount: -500 },
  { name: 'Client Timestamp Forgery', createdAt: new Date(0) },
  { name: 'Unbounded Array Exhaustion', itemsCount: 25 },
  { name: 'Public Tracking Enumeration', operation: 'list', path: 'order_tracking' },
  { name: 'Orphaned Tracking Stub', path: 'order_tracking/UMR-9999' },
  { name: 'Orphaned Video Chunk Injection', path: 'video_assets/missingId/chunks/0000' },
  { name: 'Inflated View Counter Tampering', path: 'store_metrics/summary', totalViews: 5000 },
  { name: 'Oversized Product Gallery Array', path: 'products/umr-edp-30ml', imageUrlsCount: 10 }
];
