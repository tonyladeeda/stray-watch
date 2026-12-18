import Stripe from 'stripe';

export const STRIPE_API_VERSION = '2026-11-18.endive';

let stripeClient = null;

export function getStripe() {
  const secretKey = process.env.STRIPE_SECRET_KEY;

  if (!secretKey) {
    throw new Error('Missing STRIPE_SECRET_KEY environment variable.');
  }

  // Guardrail: prevent accidental live-key usage during sandbox integration
  if (!secretKey.startsWith('sk_test_') && !secretKey.startsWith('rk_test_')) {
    throw new Error('Sandbox keys only (sk_test_ or rk_test_) are allowed in this environment.');
  }

  if (!stripeClient) {
    stripeClient = new Stripe(secretKey, {
      apiVersion: STRIPE_API_VERSION,
      maxNetworkRetries: 3, // Automatic retry with exponential backoff on connection errors
      typescript: false,
    });
  }

  return stripeClient;
}

export function extractStripeAccountState(account) {
  const cardPaymentsStatus =
    account?.configuration?.merchant?.capabilities?.card_payments?.status || 'inactive';

  const payoutsStatus =
    account?.configuration?.merchant?.capabilities?.stripe_balance?.payouts?.status || 'inactive';

  const minimumDeadlineStatus =
    account?.requirements?.summary?.minimum_deadline?.status || null;

  const entries = account?.requirements?.entries || [];
  const hasCurrentlyDue =
    minimumDeadlineStatus === 'currently_due' ||
    minimumDeadlineStatus === 'past_due' ||
    entries.some((e) => e.minimum_deadline?.status === 'currently_due' || e.minimum_deadline?.status === 'past_due');

  const requirementsStatus = minimumDeadlineStatus || (hasCurrentlyDue ? 'currently_due' : 'none');

  return {
    cardPaymentsStatus,
    payoutsStatus,
    requirementsStatus,
    isReadyToCharge: cardPaymentsStatus === 'active',
    hasOutstandingRequirements: hasCurrentlyDue,
  };
}

export function sendStripeError(res, err, context = 'Stripe API error') {
  // Card errors: safe to show directly to the donor
  if (err?.type === 'StripeCardError') {
    return res.status(402).json({
      error: err.message || 'Your card was declined. Please check your details and try again.',
      code: err.code || 'card_declined',
      type: 'card_error',
    });
  }

  // Connection / rate limit errors: retryable
  if (err?.type === 'StripeConnectionError' || err?.type === 'StripeRateLimitError') {
    console.warn(`[${context}] Retryable Stripe error:`, err.message);
    return res.status(503).json({
      error: 'Payment service is temporarily busy. Please try again in a moment.',
      type: 'temporary_error',
    });
  }

  // Invalid request errors: log as an integration bug
  if (err?.type === 'StripeInvalidRequestError') {
    console.error(`[${context}] BUG - StripeInvalidRequestError:`, {
      message: err.message,
      param: err.param,
      code: err.code,
      requestId: err.requestId,
    });
    return res.status(400).json({
      error: 'Unable to process payment request. Please refresh and try again.',
      type: 'invalid_request',
    });
  }

  // Fallback
  console.error(`[${context}] Unexpected error:`, err);
  return res.status(500).json({
    error: err?.message || 'An unexpected server error occurred.',
    type: 'server_error',
  });
}