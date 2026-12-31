import dotenv from 'dotenv';
dotenv.config({ path: '.env.local', override: true });
import { getStripe, extractStripeAccountState } from '../_lib/stripe.js';
import { getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

// Required in Vercel so we receive the unmodified raw bytes for Stripe signature verification
export const config = {
  api: {
    bodyParser: false,
  },
};

async function readRawBody(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === 'string') return Buffer.from(req.body, 'utf8');

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
  }
  return Buffer.concat(chunks);
}

function getId(value) {
  if (!value) return null;
  return typeof value === 'string' ? value : value.id || null;
}

function isV2AccountThinEvent(eventType) {
  if (!eventType) return false;
  if (eventType === 'v2.core.account.updated') return true;
  if (eventType === 'v2.core.account[requirements].updated') return true;
  if (
    eventType.startsWith('v2.core.account[configuration.') &&
    eventType.endsWith('].capability_status_updated')
  ) {
    return true;
  }
  return false;
}

async function syncConnectedAccount(stripe, supabase, accountId) {
  if (!accountId) return;

  const account = await stripe.v2.core.accounts.retrieve(accountId, {
    include: ['configuration.merchant', 'requirements'],
  });

  const state = extractStripeAccountState(account);

  const { error } = await supabase
    .from('rescue_partners')
    .update({
      stripe_card_payments_status: state.cardPaymentsStatus,
      stripe_payouts_status: state.payoutsStatus,
      stripe_requirements_status: state.requirementsStatus,
      stripe_updated_at: new Date().toISOString(),
    })
    .eq('stripe_account_id', accountId);

  if (error) {
    console.error(`[webhook] Failed to sync rescue_partners for ${accountId}:`, error);
    throw error;
  }
}

async function handlePaymentIntentSucceeded(supabase, paymentIntent, connectedAccountId) {
  const meta = paymentIntent.metadata || {};
  const animalId = meta.animal_id || null;
  const rescuePartnerId = meta.rescue_partner_id || null;
  const donorUserId = meta.donor_user_id || null;
  const donationType = meta.donation_type || (connectedAccountId ? 'animal' : 'platform');

  const totalCharged = (paymentIntent.amount_received || paymentIntent.amount || 0) / 100;
  const tipAmount = meta.tip_cents
    ? Number(meta.tip_cents) / 100
    : (paymentIntent.application_fee_amount || 0) / 100;
  const feeCoverage = meta.fee_coverage_cents ? Number(meta.fee_coverage_cents) / 100 : 0;
  const baseToRescue =
    donationType === 'platform'
      ? 0
      : meta.base_cents
        ? Number(meta.base_cents) / 100
        : Math.max(0, totalCharged - tipAmount - feeCoverage);

  const { data: existing } = await supabase
    .from('donations')
    .select('id, status, animal_id, amount_to_rescue')
    .eq('stripe_payment_intent_id', paymentIntent.id)
    .maybeSingle();

  const alreadySucceeded = existing?.status === 'succeeded';

  const { error: upsertError } = await supabase.from('donations').upsert(
    [
      {
        animal_id: existing?.animal_id || animalId,
        rescue_partner_id: rescuePartnerId,
        user_id: donorUserId,
        donation_type: donationType,
        status: 'succeeded',
        amount_to_rescue: existing ? Number(existing.amount_to_rescue) : baseToRescue,
        amount_to_platform_tip:
          donationType === 'platform'
            ? meta.base_cents
              ? Number(meta.base_cents) / 100
              : totalCharged
            : tipAmount,
        amount_fee_coverage: feeCoverage,
        total_charged: totalCharged,
        stripe_payment_intent_id: paymentIntent.id,
        stripe_connected_account_id: connectedAccountId || null,
        currency: paymentIntent.currency || 'usd',
        updated_at: new Date().toISOString(),
      },
    ],
    { onConflict: 'stripe_payment_intent_id' }
  );

  if (upsertError) {
    console.error('[webhook] Failed to upsert succeeded donation:', upsertError);
    throw upsertError;
  }

  // Only increment animal Care Fund once per PaymentIntent
  const targetAnimalId = existing?.animal_id || animalId;
  const deltaToAdd = existing ? Number(existing.amount_to_rescue) : baseToRescue;

  if (!alreadySucceeded && targetAnimalId && deltaToAdd > 0) {
    const { error: rpcError } = await supabase.rpc('adjust_animal_funds_raised', {
      p_animal_id: targetAnimalId,
      p_delta: deltaToAdd,
    });
    if (rpcError) {
      console.error('[webhook] Failed to increment animals.funds_raised:', rpcError);
      throw rpcError;
    }
  }
}

async function handlePaymentIntentFailed(supabase, paymentIntent) {
  const { error } = await supabase
    .from('donations')
    .update({
      status: 'failed',
      updated_at: new Date().toISOString(),
    })
    .eq('stripe_payment_intent_id', paymentIntent.id)
    .eq('status', 'pending');

  if (error) {
    console.error('[webhook] Failed to mark donation failed:', error);
    throw error;
  }
}

async function handleChargeRefunded(supabase, charge) {
  const paymentIntentId = getId(charge.payment_intent);
  if (!paymentIntentId) return;

  const { data: existing } = await supabase
    .from('donations')
    .select('id, status, animal_id, amount_to_rescue')
    .eq('stripe_payment_intent_id', paymentIntentId)
    .maybeSingle();

  if (!existing || existing.status === 'refunded') return;

  const wasSucceeded = existing.status === 'succeeded';

  const { error: updateError } = await supabase
    .from('donations')
    .update({
      status: 'refunded',
      updated_at: new Date().toISOString(),
    })
    .eq('id', existing.id);

  if (updateError) {
    console.error('[webhook] Failed to mark donation refunded:', updateError);
    throw updateError;
  }

  if (wasSucceeded && existing.animal_id && Number(existing.amount_to_rescue) > 0) {
    const { error: rpcError } = await supabase.rpc('adjust_animal_funds_raised', {
      p_animal_id: existing.animal_id,
      p_delta: -Number(existing.amount_to_rescue),
    });
    if (rpcError) {
      console.error('[webhook] Failed to reverse animals.funds_raised on refund:', rpcError);
      throw rpcError;
    }
  }
}

async function handleDisputeCreated(supabase, dispute, connectedAccountId) {
  const paymentIntentId = getId(dispute.payment_intent);
  console.warn('[webhook] Dispute created:', {
    disputeId: dispute.id,
    paymentIntentId,
    accountId: connectedAccountId || 'platform',
    reason: dispute.reason,
    amount: dispute.amount,
  });

  if (!paymentIntentId) return;

  const { data: existing } = await supabase
    .from('donations')
    .select('id, status, animal_id, amount_to_rescue')
    .eq('stripe_payment_intent_id', paymentIntentId)
    .maybeSingle();

  if (!existing || existing.status === 'disputed') return;

  const wasSucceeded = existing.status === 'succeeded';

  const { error: updateError } = await supabase
    .from('donations')
    .update({
      status: 'disputed',
      updated_at: new Date().toISOString(),
    })
    .eq('id', existing.id);

  if (updateError) {
    console.error('[webhook] Failed to mark donation disputed:', updateError);
    throw updateError;
  }

  if (wasSucceeded && existing.animal_id && Number(existing.amount_to_rescue) > 0) {
    const { error: rpcError } = await supabase.rpc('adjust_animal_funds_raised', {
      p_animal_id: existing.animal_id,
      p_delta: -Number(existing.amount_to_rescue),
    });
    if (rpcError) {
      console.error('[webhook] Failed to reverse animals.funds_raised on dispute:', rpcError);
      throw rpcError;
    }
  }
}

async function handlePayoutFailed(stripe, supabase, payout, connectedAccountId) {
  console.error('[webhook] Payout failed:', {
    payoutId: payout.id,
    accountId: connectedAccountId || 'platform',
    failureCode: payout.failure_code,
    failureMessage: payout.failure_message,
  });

  if (connectedAccountId) {
    await supabase
      .from('rescue_partners')
      .update({
        stripe_payouts_status: 'action_required',
        stripe_updated_at: new Date().toISOString(),
      })
      .eq('stripe_account_id', connectedAccountId);

    // Refresh latest v2 requirements so the rescue's notification banner prompts remediation
    try {
      await syncConnectedAccount(stripe, supabase, connectedAccountId);
    } catch (syncErr) {
      console.warn('[webhook] Could not refresh account after payout.failed:', syncErr.message);
    }
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const sig = req.headers['stripe-signature'];
  if (!sig) {
    console.error('[webhook] 400: Missing Stripe-Signature header.');
    return res.status(400).json({ error: 'Missing Stripe-Signature header.' });
  }

  const snapshotSecrets = [
    process.env.STRIPE_WEBHOOK_SECRET,
    process.env.STRIPE_PLATFORM_WEBHOOK_SECRET,
  ].filter(Boolean);
  const thinSecret = process.env.STRIPE_THIN_WEBHOOK_SECRET || process.env.STRIPE_WEBHOOK_SECRET;

  // Fail closed if signing secrets are missing
  if (snapshotSecrets.length === 0 && !thinSecret) {
    console.error('[webhook] Missing webhook signing secrets.');
    return res.status(500).json({ error: 'Webhook signing secret is not configured.' });
  }

  let rawBody;
  try {
    rawBody = await readRawBody(req);
  } catch (err) {
    console.error('[webhook] 400: Failed to read raw request body:', err);
    return res.status(400).json({ error: 'Unable to read request body.' });
  }

  if (!rawBody || rawBody.length === 0) {
    console.error('[webhook] 400: Raw body is empty. req.body type:', typeof req.body);
    return res.status(400).json({ error: 'Empty request body.' });
  }

  // Peek at payload shape strictly to pick v2 thin vs v1 snapshot verification
  let isThinPayload = false;
  try {
    const parsedPreview = JSON.parse(rawBody.toString('utf8'));
    isThinPayload = parsedPreview?.object === 'v2.core.event_notification';
  } catch {
    console.error('[webhook] 400: Invalid JSON payload.');
    return res.status(400).json({ error: 'Invalid JSON payload.' });
  }

  const stripe = getStripe();
  const supabase = getSupabaseAdmin();

  let eventId;
  let eventType;
  let accountId = null;
  let verifiedEventNotification = null;
  let verifiedSnapshotEvent = null;

  try {
    if (isThinPayload) {
      if (!thinSecret) {
        console.error('[webhook] Missing STRIPE_THIN_WEBHOOK_SECRET for thin event.');
        return res.status(500).json({ error: 'Thin webhook secret not configured.' });
      }
      verifiedEventNotification = stripe.parseEventNotification(rawBody, sig, thinSecret);
      eventId = verifiedEventNotification.id;
      eventType = verifiedEventNotification.type;
      accountId = verifiedEventNotification.related_object?.id || null;
    } else {
      if (snapshotSecrets.length === 0) {
        console.error('[webhook] Missing snapshot webhook secret.');
        return res.status(500).json({ error: 'Snapshot webhook secret not configured.' });
      }

      let lastSigError = null;
      for (const secret of snapshotSecrets) {
        try {
          verifiedSnapshotEvent = stripe.webhooks.constructEvent(rawBody, sig, secret);
          lastSigError = null;
          break;
        } catch (err) {
          lastSigError = err;
        }
      }

      if (!verifiedSnapshotEvent) {
        throw lastSigError || new Error('Signature verification failed.');
      }

      eventId = verifiedSnapshotEvent.id;
      eventType = verifiedSnapshotEvent.type;
      accountId = verifiedSnapshotEvent.account || null;
    }
  } catch (err) {
    console.error('[webhook] 400: Signature verification failed:', err.message);
    return res.status(400).json({ error: `Webhook signature verification failed: ${err.message}` });
  }

  // Idempotency lock: claim this Stripe event ID before running side effects
  const { error: idempotencyError } = await supabase.from('stripe_webhook_events').insert([
    {
      event_id: eventId,
      event_type: eventType,
      account_id: accountId,
    },
  ]);

  if (idempotencyError) {
    if (idempotencyError.code === '23505') {
      return res.status(200).json({ received: true, duplicate: true });
    }
    console.error('[webhook] Idempotency log insert failed:', idempotencyError);
    return res.status(500).json({ error: 'Failed to record webhook event.' });
  }

  try {
    if (verifiedEventNotification) {
      if (isV2AccountThinEvent(eventType)) {
        await syncConnectedAccount(stripe, supabase, accountId);
      }
    } else if (verifiedSnapshotEvent) {
      const obj = verifiedSnapshotEvent.data.object;

      switch (eventType) {
        case 'payment_intent.succeeded':
          await handlePaymentIntentSucceeded(supabase, obj, accountId);
          break;
        case 'payment_intent.payment_failed':
          await handlePaymentIntentFailed(supabase, obj);
          break;
        case 'charge.refunded':
          await handleChargeRefunded(supabase, obj);
          break;
        case 'charge.dispute.created':
          await handleDisputeCreated(supabase, obj, accountId);
          break;
        case 'payout.failed':
          await handlePayoutFailed(stripe, supabase, obj, accountId);
          break;
        default:
          break;
      }
    }

    return res.status(200).json({ received: true });
  } catch (err) {
    // Release idempotency lock so Stripe's retry can reprocess after transient errors
    await supabase.from('stripe_webhook_events').delete().eq('event_id', eventId);
    console.error(`[webhook] Error processing ${eventType} (${eventId}):`, err);
    return res.status(500).json({ error: 'Webhook processing failed.' });
  }
}