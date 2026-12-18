import crypto from 'node:crypto';
import { getStripe, sendStripeError } from '../_lib/stripe.js';
import { requireAuthenticatedUser, requireRescueMember } from '../_lib/supabaseAdmin.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Never cache client secrets
  res.setHeader('Cache-Control', 'no-store');

  try {
    const user = await requireAuthenticatedUser(req);
    const { rescueId } = req.body || {};

    const { rescue } = await requireRescueMember(user.id, rescueId, ['owner']);

    if (!rescue.stripe_account_id) {
      return res.status(400).json({
        error: 'No Stripe account exists for this rescue yet. Create an account first.',
      });
    }

    const stripe = getStripe();
    const requestKey = req.headers['x-idempotency-key'] || `acct-session-${rescue.id}-${crypto.randomUUID()}`;

    const accountSession = await stripe.accountSessions.create(
      {
        account: rescue.stripe_account_id,
        components: {
          account_onboarding: {
            enabled: true,
            features: {
              external_account_collection: true,
            },
          },
          notification_banner: {
            enabled: true,
            features: {
              external_account_collection: true,
            },
          },
        },
      },
      {
        idempotencyKey: requestKey,
      }
    );

    return res.status(200).json({
      client_secret: accountSession.client_secret,
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return sendStripeError(res, err, 'account-session');
  }
}