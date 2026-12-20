/**
 * AuraMart Kigali — Firestore Security Rules Verification Matrix
 *
 * Run against the Firebase Local Emulator Suite when available:
 *   firebase emulators:exec --only firestore "npx tsx --test firestore.rules.test.ts"
 *
 * Covered Dirty Dozen cases from security_spec.md:
 *   1. Unauthenticated read/list on /orders -> DENY
 *   2. Unauthenticated write on /productOverrides/1 -> DENY
 *   3. Customer A reading Customer B's /orders/{id} -> DENY
 *   4. Customer A listing /orders without ownerId filter -> DENY
 *   5. Customer creating an order with spoofed ownerId -> DENY
 *   6. Customer creating an order with status='Delivered' or paymentStatus='Paid' -> DENY
 *   7. Customer modifying order subtotalRwf/items after creation -> DENY
 *   8. Customer setting own order paymentStatus='Paid' -> DENY
 *   9. Customer injecting unexpected field (isAdmin=true) in /users/{uid} -> DENY
 *  10. Customer writing oversized displayName (>100 chars) or >30 order items -> DENY
 *  11. Customer writing to /admins/{uid} -> DENY
 *  12. Unverified account claiming owner email -> DENY
 */

export const RULES_TEST_CASES = [
  { id: 'unauth_orders_read', expect: 'DENY' },
  { id: 'unauth_product_write', expect: 'DENY' },
  { id: 'cross_user_order_get', expect: 'DENY' },
  { id: 'unscoped_orders_list', expect: 'DENY' },
  { id: 'spoofed_order_owner', expect: 'DENY' },
  { id: 'spoofed_order_status_on_create', expect: 'DENY' },
  { id: 'tampered_order_subtotal', expect: 'DENY' },
  { id: 'self_approve_payment', expect: 'DENY' },
  { id: 'inject_extra_user_field', expect: 'DENY' },
  { id: 'oversized_payload', expect: 'DENY' },
  { id: 'client_admin_write', expect: 'DENY' },
  { id: 'unverified_admin_email', expect: 'DENY' },
  { id: 'guest_product_read', expect: 'ALLOW' },
  { id: 'owner_create_pending_order', expect: 'ALLOW' },
  { id: 'owner_cancel_pending_order', expect: 'ALLOW' },
  { id: 'owner_mark_awaiting_verification', expect: 'ALLOW' },
  { id: 'verified_admin_manage_order', expect: 'ALLOW' },
  { id: 'verified_admin_manage_product', expect: 'ALLOW' },
] as const;
