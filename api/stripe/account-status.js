import { getStripe, extractStripeAccountState, sendStripeError } from '../_lib/stripe.js';
import { getSupabaseAdmin, requireAuthenticatedUser, requireRescueMember } from '../_lib/supabaseAdmin.js';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const user = await requireAuthenticatedUser(req);
    const rescueId = req.method === 'GET' ? req.query?.rescueId : req.body?.rescueId;

    const { rescue } = await requireRescueMember(user.id, rescueId, ['owner', 'admin']);

    if (!rescue.stripe_account_id) {
      return res.status(200).json({
        hasAccount: false,
        cardPaymentsStatus: 'inactive',
        payoutsStatus: 'inactive',
        requirementsStatus: 'currently_due',
        isReadyToCharge: false,
        hasOutstandingRequirements: true,
      });
    }

    const stripe = getStripe();
    const supabase = getSupabaseAdmin();

    const account = await stripe.v2.core.accounts.retrieve(rescue.stripe_account_id, {
      include: ['configuration.merchant', 'requirements'],
    });

    const state = extractStripeAccountState(account);

    await supabase
      .from('rescue_partners')
      .update({
        stripe_card_payments_status: state.cardPaymentsStatus,
        stripe_payouts_status: state.payoutsStatus,
        stripe_requirements_status: state.requirementsStatus,
        stripe_updated_at: new Date().toISOString(),
      })
      .eq('id', rescue.id);

    return res.status(200).json({
      hasAccount: true,
      ...state,
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return sendStripeError(res, err, 'account-status');
  }
}