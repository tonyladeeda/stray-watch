import { getStripe, extractStripeAccountState, sendStripeError } from '../_lib/stripe.js';
import { getSupabaseAdmin, requireAuthenticatedUser, requireRescueMember } from '../_lib/supabaseAdmin.js';

function normalizeWebsite(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    return parsed.href;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const user = await requireAuthenticatedUser(req);
    const { rescueId } = req.body || {};

    // Verify user is the rescue owner; never trust a client-supplied stripe_account_id
    const { rescue } = await requireRescueMember(user.id, rescueId, ['owner']);

    if (!rescue.is_verified) {
      return res.status(403).json({
        error: 'Your rescue must be verified before connecting a Stripe account.',
      });
    }

    const stripe = getStripe();
    const supabase = getSupabaseAdmin();

    // If this rescue already has a connected account, return its current live state
    if (rescue.stripe_account_id) {
      const existing = await stripe.v2.core.accounts.retrieve(rescue.stripe_account_id, {
        include: ['configuration.merchant', 'requirements'],
      });
      const state = extractStripeAccountState(existing);
      return res.status(200).json({ alreadyExists: true, ...state });
    }

    const validWebsite = normalizeWebsite(rescue.website);
    const contactEmail = rescue.email || user.email;

    // Locked Accounts v2 configuration (responsibilities cannot be changed after creation)
    const account = await stripe.v2.core.accounts.create(
      {
        display_name: rescue.name || contactEmail,
        contact_email: contactEmail,
        dashboard: 'full',
        identity: {
          country: 'us',
        },
        defaults: {
          responsibilities: {
            fees_collector: 'stripe',
            losses_collector: 'stripe',
          },
        },
        configuration: {
          customer: {},
          merchant: {
            capabilities: {
              card_payments: { requested: true },
            },
            ...(validWebsite ? { support: { url: validWebsite } } : {}),
          },
        },
        include: ['configuration.merchant', 'configuration.customer', 'requirements', 'identity'],
      },
      {
        idempotencyKey: `socalstrays-create-acct-v2-${rescue.id}`,
      }
    );

    const state = extractStripeAccountState(account);

    const { error: updateError } = await supabase
      .from('rescue_partners')
      .update({
        stripe_account_id: account.id,
        stripe_card_payments_status: state.cardPaymentsStatus,
        stripe_payouts_status: state.payoutsStatus,
        stripe_requirements_status: state.requirementsStatus,
        stripe_updated_at: new Date().toISOString(),
      })
      .eq('id', rescue.id);

    if (updateError) {
      console.error('[create-account] Failed to store stripe_account_id in Supabase:', updateError);
      return res.status(500).json({ error: 'Account created in Stripe, but failed to save to database.' });
    }

    return res.status(200).json({ created: true, ...state });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return sendStripeError(res, err, 'create-account');
  }
}