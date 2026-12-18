import crypto from 'node:crypto';
import { getStripe, extractStripeAccountState, sendStripeError } from '../_lib/stripe.js';
import { getSupabaseAdmin } from '../_lib/supabaseAdmin.js';

const STRIPE_PERCENT_FEE = 0.029;
const STRIPE_FIXED_FEE_CENTS = 30;
const MIN_DONATION_CENTS = 100;       // $1.00 minimum
const MAX_DONATION_CENTS = 2500000;   // $25,000.00 safety cap
const MAX_TIP_CENTS = 25000;          // $250.00 cap on rescue-checkout tips

function computeChargeCents({ baseAmountDollars, tipAmountDollars, coverFees, isPlatformDirect }) {
  const parsedBase = Number(baseAmountDollars);
  const parsedTip = isPlatformDirect ? 0 : Number(tipAmountDollars || 0);

  if (!Number.isFinite(parsedBase) || parsedBase <= 0) {
    const err = new Error('Please enter a valid donation amount.');
    err.statusCode = 400;
    throw err;
  }

  if (!Number.isFinite(parsedTip) || parsedTip < 0) {
    const err = new Error('Please enter a valid tip amount.');
    err.statusCode = 400;
    throw err;
  }

  const baseCents = Math.round(parsedBase * 100);
  const tipCents = Math.round(parsedTip * 100);

  if (baseCents < MIN_DONATION_CENTS || baseCents > MAX_DONATION_CENTS) {
    const err = new Error('Donation amount must be between $1.00 and $25,000.00.');
    err.statusCode = 400;
    throw err;
  }

  const maxAllowedTipCents = Math.min(baseCents, MAX_TIP_CENTS);
  if (!isPlatformDirect && tipCents > maxAllowedTipCents) {
    const err = new Error(
      `Optional tips on rescue donations are capped at $${(maxAllowedTipCents / 100).toFixed(2)}. To give more directly to SoCalStrays, use the Support SoCalStrays option.`
    );
    err.statusCode = 400;
    throw err;
  }

  let totalCents = baseCents + tipCents;
  let feeCoverageCents = 0;
  let applicationFeeCents = tipCents;

  if (coverFees) {
    // Gross-up formula so the rescue (or platform) nets the exact base amount after 2.9% + $0.30
    totalCents = Math.round((baseCents + tipCents + STRIPE_FIXED_FEE_CENTS) / (1 - STRIPE_PERCENT_FEE));
    feeCoverageCents = totalCents - baseCents - tipCents;
  } else if (!isPlatformDirect && tipCents > 0) {
    // Rescue fee protection: SoCalStrays absorbs the 2.9% card fee on its own tip
    const tipProcessingFeeCents = Math.ceil(tipCents * STRIPE_PERCENT_FEE);
    applicationFeeCents = Math.max(0, tipCents - tipProcessingFeeCents);
  }

  return { baseCents, tipCents, applicationFeeCents, feeCoverageCents, totalCents };
}

async function getOptionalDonorUserId(req, supabase) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const { data } = await supabase.auth.getUser(token);
  return data?.user?.id || null;
}

async function resolveRescueForAnimal(supabase, animal) {
  if (animal.rescue_partner_id) {
    const { data } = await supabase
      .from('rescue_partners')
      .select('*')
      .eq('id', animal.rescue_partner_id)
      .maybeSingle();
    if (data) return data;
  }

  if (animal.handler_id) {
    const { data: directOwnerRescue } = await supabase
      .from('rescue_partners')
      .select('*')
      .eq('user_id', animal.handler_id)
      .maybeSingle();
    if (directOwnerRescue) return directOwnerRescue;

    const { data: teamMembership } = await supabase
      .from('rescue_team_members')
      .select('rescue_id')
      .eq('user_id', animal.handler_id)
      .maybeSingle();

    if (teamMembership?.rescue_id) {
      const { data: teamRescue } = await supabase
        .from('rescue_partners')
        .select('*')
        .eq('id', teamMembership.rescue_id)
        .maybeSingle();
      if (teamRescue) return teamRescue;
    }
  }

  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  res.setHeader('Cache-Control', 'no-store');

  try {
    const {
      donationType = 'animal', // 'animal' | 'rescue' | 'platform'
      animalId = null,
      rescueId = null,
      baseAmountDollars,
      tipAmountDollars = 0,
      coverFees = true,
      donorEmail = null,
    } = req.body || {};

    if (!['animal', 'rescue', 'platform'].includes(donationType)) {
      return res.status(400).json({ error: 'Invalid donation type.' });
    }

    const stripe = getStripe();
    const supabase = getSupabaseAdmin();
    const donorUserId = await getOptionalDonorUserId(req, supabase);

    const isPlatformDirect = donationType === 'platform';
    const { baseCents, tipCents, applicationFeeCents, feeCoverageCents, totalCents } = computeChargeCents({
      baseAmountDollars,
      tipAmountDollars,
      coverFees: Boolean(coverFees),
      isPlatformDirect,
    });

    const idempotencyKey =
      (typeof req.headers['x-idempotency-key'] === 'string' && req.headers['x-idempotency-key'].trim()) ||
      `pi-${donationType}-${crypto.randomUUID()}`;

    // --- FLOW 1: Direct donation to SoCalStrays (your platform account) ---
    if (isPlatformDirect) {
      const paymentIntent = await stripe.paymentIntents.create(
        {
          amount: totalCents,
          currency: 'usd',
          automatic_payment_methods: { enabled: true },
          description: 'Direct support donation to SoCalStrays',
          ...(donorEmail ? { receipt_email: donorEmail } : {}),
          metadata: {
            donation_type: 'platform',
            donor_user_id: donorUserId || '',
            base_cents: String(baseCents),
            fee_coverage_cents: String(feeCoverageCents),
            tip_cents: '0',
          },
        },
        { idempotencyKey }
      );

      const { error: dbError } = await supabase.from('donations').upsert(
        [
          {
            animal_id: null,
            rescue_partner_id: null,
            user_id: donorUserId,
            donation_type: 'platform',
            status: 'pending',
            amount_to_rescue: 0,
            amount_to_platform_tip: baseCents / 100,
            amount_fee_coverage: feeCoverageCents / 100,
            total_charged: totalCents / 100,
            stripe_payment_intent_id: paymentIntent.id,
            stripe_connected_account_id: null,
            currency: 'usd',
            updated_at: new Date().toISOString(),
          },
        ],
        { onConflict: 'stripe_payment_intent_id' }
      );

      if (dbError) {
        console.error('[create-payment-intent] Failed to record pending platform donation:', dbError);
      }

      return res.status(200).json({
        clientSecret: paymentIntent.client_secret,
        stripeAccountId: null,
        paymentIntentId: paymentIntent.id,
        breakdown: { baseCents, feeCoverageCents, tipCents: 0, applicationFeeCents: 0, totalCents },
      });
    }

    // --- FLOW 2: Direct Charge to a Verified Rescue (animal pledge or general rescue gift) ---
    let animal = null;
    let rescue = null;

    if (donationType === 'animal') {
      if (!animalId) {
        return res.status(400).json({ error: 'Missing animalId for animal pledge.' });
      }

      const { data: animalData, error: animalError } = await supabase
        .from('animals')
        .select('id, name, handler_id, rescue_partner_id')
        .eq('id', animalId)
        .single();

      if (animalError || !animalData) {
        return res.status(404).json({ error: 'Animal profile not found.' });
      }

      animal = animalData;
      rescue = await resolveRescueForAnimal(supabase, animal);
    } else {
      if (!rescueId) {
        return res.status(400).json({ error: 'Missing rescueId for rescue donation.' });
      }

      const { data: rescueData } = await supabase
        .from('rescue_partners')
        .select('*')
        .eq('id', rescueId)
        .maybeSingle();

      rescue = rescueData;
    }

    if (!rescue || !rescue.is_verified || !rescue.stripe_account_id) {
      return res.status(409).json({
        error: 'This rescue is not currently set up to accept verified Stripe donations.',
      });
    }

    // Strict readiness gate: check live v2 card_payments capability before creating any charge
    const connectedAccount = await stripe.v2.core.accounts.retrieve(rescue.stripe_account_id, {
      include: ['configuration.merchant', 'requirements'],
    });
    const accountState = extractStripeAccountState(connectedAccount);

    if (accountState.cardPaymentsStatus !== rescue.stripe_card_payments_status) {
      await supabase
        .from('rescue_partners')
        .update({
          stripe_card_payments_status: accountState.cardPaymentsStatus,
          stripe_payouts_status: accountState.payoutsStatus,
          stripe_requirements_status: accountState.requirementsStatus,
          stripe_updated_at: new Date().toISOString(),
        })
        .eq('id', rescue.id);
    }

    if (!accountState.isReadyToCharge) {
      return res.status(409).json({
        error: 'This rescue is still completing Stripe verification and cannot accept card payments yet.',
      });
    }

    const description =
      donationType === 'animal'
        ? `Care Fund pledge for ${animal.name || 'Animal'} via ${rescue.name}`
        : `General Care Fund donation to ${rescue.name}`;

    // Direct Charge on the connected rescue account (Stripe-Account header)
    const paymentIntent = await stripe.paymentIntents.create(
      {
        amount: totalCents,
        currency: 'usd',
        automatic_payment_methods: { enabled: true },
        ...(applicationFeeCents > 0 ? { application_fee_amount: applicationFeeCents } : {}),
        description,
        ...(donorEmail ? { receipt_email: donorEmail } : {}),
        metadata: {
          donation_type: donationType,
          animal_id: animal?.id || '',
          rescue_partner_id: rescue.id,
          donor_user_id: donorUserId || '',
          base_cents: String(baseCents),
          fee_coverage_cents: String(feeCoverageCents),
          tip_cents: String(applicationFeeCents),
          donor_selected_tip_cents: String(tipCents),
        },
      },
      {
        stripeAccount: rescue.stripe_account_id,
        idempotencyKey,
      }
    );

    const { error: dbError } = await supabase.from('donations').upsert(
      [
        {
          animal_id: animal?.id || null,
          rescue_partner_id: rescue.id,
          user_id: donorUserId,
          donation_type: donationType,
          status: 'pending',
          amount_to_rescue: baseCents / 100,
          amount_to_platform_tip: applicationFeeCents / 100,
          amount_fee_coverage: feeCoverageCents / 100,
          total_charged: totalCents / 100,
          stripe_payment_intent_id: paymentIntent.id,
          stripe_connected_account_id: rescue.stripe_account_id,
          currency: 'usd',
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: 'stripe_payment_intent_id' }
    );

    if (dbError) {
      console.error('[create-payment-intent] Failed to record pending donation:', dbError);
    }

    return res.status(200).json({
      clientSecret: paymentIntent.client_secret,
      stripeAccountId: rescue.stripe_account_id,
      paymentIntentId: paymentIntent.id,
      breakdown: { baseCents, feeCoverageCents, tipCents, applicationFeeCents, totalCents },
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return sendStripeError(res, err, 'create-payment-intent');
  }
}