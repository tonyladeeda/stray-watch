import dotenv from 'dotenv';
dotenv.config({ path: '.env.local', override: true });
import { getStripe, extractStripeAccountState } from '../_lib/stripe.js';
import { getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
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

    try {
      await syncConnectedAccount(stripe, supabase, connectedAccountId);
    } catch (syncErr) {
      console.warn('[webhook] Could not refresh account after payout.failed:', syncErr.message);
    }
  }
}

export async function POST(request) {
  const sig = request.headers.get('stripe-signature');
  if (!sig) {
    console.error('[webhook] 400: Missing Stripe-Signature header.');
    return jsonResponse({ error: 'Missing Stripe-Signature header.' }, 400);
  }

  const snapshotSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const thinSecret = process.env.STRIPE_THIN_WEBHOOK_SECRET || process.env.STRIPE_WEBHOOK_SECRET;

  if (!snapshotSecret && !thinSecret) {
    console.error('[webhook] Missing STRIPE_WEBHOOK_SECRET / STRIPE_THIN_WEBHOOK_SECRET.');
    return jsonResponse({ error: 'Webhook signing secret is not configured.' }, 500);
  }

  let rawBody;
  try {
    rawBody = await request.text();
  } catch (err) {
    console.error('[webhook] 400: Failed to read raw request body:', err);
    return jsonResponse({ error: 'Unable to read request body.' }, 400);
  }

  if (!rawBody) {
    console.error('[webhook] 400: Raw body is empty.');
    return jsonResponse({ error: 'Empty request body.' }, 400);
  }

  let isThinPayload = false;
  try {
    const parsedPreview = JSON.parse(rawBody);
    isThinPayload = parsedPreview?.object === 'v2.core.event_notification';
  } catch {
    console.error('[webhook] 400: Invalid JSON payload.');
    return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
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
        return jsonResponse({ error: 'Thin webhook secret not configured.' }, 500);
      }
      verifiedEventNotification = stripe.parseEventNotification(rawBody, sig, thinSecret);
      eventId = verifiedEventNotification.id;
      eventType = verifiedEventNotification.type;
      accountId = verifiedEventNotification.related_object?.id || null;
    } else {
      if (!snapshotSecret) {
        console.error('[webhook] Missing STRIPE_WEBHOOK_SECRET for snapshot event.');
        return jsonResponse({ error: 'Snapshot webhook secret not configured.' }, 500);
      }
      verifiedSnapshotEvent = stripe.webhooks.constructEvent(rawBody, sig, snapshotSecret);
      eventId = verifiedSnapshotEvent.id;
      eventType = verifiedSnapshotEvent.type;
      accountId = verifiedSnapshotEvent.account || null;
    }
  } catch (err) {
    console.error('[webhook] 400: Signature verification failed:', err.message);
    return jsonResponse({ error: `Webhook signature verification failed: ${err.message}` }, 400);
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
      return jsonResponse({ received: true, duplicate: true }, 200);
    }
    console.error('[webhook] Idempotency log insert failed:', idempotencyError);
    return jsonResponse({ error: 'Failed to record webhook event.' }, 500);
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

    return jsonResponse({ received: true }, 200);
  } catch (err) {
    await supabase.from('stripe_webhook_events').delete().eq('event_id', eventId);
    console.error(`[webhook] Error processing ${eventType} (${eventId}):`, err);
    return jsonResponse({ error: 'Webhook processing failed.' }, 500);
  }
}