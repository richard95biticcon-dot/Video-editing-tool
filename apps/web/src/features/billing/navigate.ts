/**
 * Leaves the app for a page on the payment provider (Stripe Checkout, the customer portal).
 * Kept in its own module so tests can replace it: a test environment cannot navigate away.
 */
export function leaveTo(url: string): void {
  window.location.assign(url);
}
