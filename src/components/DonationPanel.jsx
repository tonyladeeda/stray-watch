import React, { useState, useEffect, useRef, useMemo } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { supabase } from '../supabaseClient';
import {
  Heart,
  ShieldCheck,
  CreditCard,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Lock,
  Sparkles,
  X,
} from 'lucide-react';

const STRIPE_PUBLISHABLE_KEY = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;
const PRESET_AMOUNTS = [15, 25, 50, 100];
const TIP_PERCENT_PRESETS = [5, 10, 15];
const STRIPE_PERCENT_FEE = 0.029;
const STRIPE_FIXED_FEE_CENTS = 30;
const MAX_TIP_CENTS = 25000; // $250.00 safety cap on rescue-checkout tips

// Cache Stripe.js instances per connected account (required for Direct Charges)
const stripePromiseCache = new Map();

function getStripePromise(connectedAccountId) {
  if (!STRIPE_PUBLISHABLE_KEY) return null;
  const cacheKey = connectedAccountId || 'platform';

  if (!stripePromiseCache.has(cacheKey)) {
    const options = connectedAccountId ? { stripeAccount: connectedAccountId } : undefined;
    stripePromiseCache.set(cacheKey, loadStripe(STRIPE_PUBLISHABLE_KEY, options));
  }

  return stripePromiseCache.get(cacheKey);
}

function formatMoney(cents) {
  return `$${(cents / 100).toFixed(2)}`;
}

function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `donate-${crypto.randomUUID()}`;
  }
  return `donate-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function parseJsonSafe(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { error: `Unexpected server response (${response.status}). Make sure your API server is running.` };
  }
}

function CheckoutStep({ totalCents, recipientLabel, onBack, onSuccess }) {
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handleConfirm = async (e) => {
    e.preventDefault();
    if (!stripe || !elements || isProcessing) return;

    setIsProcessing(true);
    setErrorMessage('');

    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: window.location.href,
      },
      redirect: 'if_required',
    });

    if (error) {
      setErrorMessage(error.message || 'Your payment could not be completed. Please try another payment method.');
      setIsProcessing(false);
      return;
    }

    if (paymentIntent && (paymentIntent.status === 'succeeded' || paymentIntent.status === 'processing')) {
      onSuccess(paymentIntent);
    } else {
      setErrorMessage('Payment requires additional action. Please check your payment method and try again.');
      setIsProcessing(false);
    }
  };

  return (
    <form onSubmit={handleConfirm} className="space-y-4">
      <div className="flex items-center justify-between border-b border-socal-sand-border pb-3">
        <button
          type="button"
          onClick={onBack}
          disabled={isProcessing}
          className="text-xs font-bold text-slate-500 hover:text-socal-ink flex items-center gap-1 disabled:opacity-50"
        >
          <ArrowLeft size={14} /> Edit amount
        </button>
        <span className="text-sm font-black text-socal-ink">
          Total: {formatMoney(totalCents)}
        </span>
      </div>

      <div className="bg-socal-sand/40 p-3.5 rounded-xl border border-socal-sand-border">
        <PaymentElement options={{ layout: 'tabs' }} />
      </div>

      {errorMessage && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium p-3 rounded-xl flex items-start gap-2">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={!stripe || !elements || isProcessing}
        className="w-full bg-socal-plum hover:bg-socal-plum-dark text-white font-black py-3.5 px-4 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <Lock size={15} />
        {isProcessing ? 'Processing Payment...' : `Pay ${formatMoney(totalCents)}`}
      </button>

      <p className="text-[11px] text-slate-400 text-center flex items-center justify-center gap-1">
        <ShieldCheck size={13} className="text-emerald-600 shrink-0" />
        Secured by Stripe · Goes directly to {recipientLabel}
      </p>
    </form>
  );
}

export default function DonationPanel({
  donationType = 'animal', // 'animal' | 'rescue' | 'platform'
  animal = null,
  animalId = null,
  animalName = null,
  rescue = null,
  rescueId = null,
  rescueName = null,
  session: sessionProp = null,
  onSuccess = null,
  onClose = null,
}) {
  const isPlatformDirect = donationType === 'platform';
  const resolvedAnimalId = animalId || animal?.id || null;
  const resolvedAnimalName = animalName || animal?.name || 'this animal';
  const resolvedRescueId = rescueId || rescue?.id || animal?.rescue_partner_id || null;
  const resolvedRescueName = rescueName || rescue?.name || 'the verified rescue';
  const recipientLabel = isPlatformDirect ? 'SoCalStrays' : resolvedRescueName;

  const [session, setSession] = useState(sessionProp);
  const [selectedAmount, setSelectedAmount] = useState(25);
  const [customAmount, setCustomAmount] = useState('');
  const [tipMode, setTipMode] = useState(isPlatformDirect ? 'none' : '10'); // 'none' | '5' | '10' | '15' | 'custom'
  const [customTip, setCustomTip] = useState('');
  const [coverFees, setCoverFees] = useState(true);
  const [donorEmail, setDonorEmail] = useState(sessionProp?.user?.email || '');

  const [isCreatingIntent, setIsCreatingIntent] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [intentData, setIntentData] = useState(null);
  const [completedPayment, setCompletedPayment] = useState(null);

  const idempotencyKeyRef = useRef(null);

  useEffect(() => {
    if (sessionProp) {
      setSession(sessionProp);
      if (sessionProp.user?.email && !donorEmail) {
        setDonorEmail(sessionProp.user.email);
      }
      return;
    }

    supabase.auth.getSession().then(({ data: { session: activeSession } }) => {
      setSession(activeSession);
      if (activeSession?.user?.email) {
        setDonorEmail((prev) => prev || activeSession.user.email);
      }
    });
  }, [sessionProp]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('redirect_status') === 'succeeded' && params.get('payment_intent')) {
      setCompletedPayment({ id: params.get('payment_intent'), status: 'succeeded' });
    }
  }, []);

  const parsedBaseDollars = customAmount !== '' ? Number(customAmount) : Number(selectedAmount);

  const baseCents =
    Number.isFinite(parsedBaseDollars) && parsedBaseDollars > 0
      ? Math.round(parsedBaseDollars * 100)
      : 0;

  const maxAllowedTipCents = Math.min(baseCents, MAX_TIP_CENTS);

  const rawTipCents = useMemo(() => {
    if (isPlatformDirect || baseCents <= 0 || tipMode === 'none') return 0;

    if (tipMode === 'custom') {
      const parsed = Number(customTip);
      return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) : 0;
    }

    const percent = Number(tipMode);
    if (!Number.isFinite(percent) || percent <= 0) return 0;
    return Math.min(Math.round(baseCents * (percent / 100)), maxAllowedTipCents);
  }, [isPlatformDirect, baseCents, tipMode, customTip, maxAllowedTipCents]);

  const tipExceedsCap = !isPlatformDirect && tipMode === 'custom' && rawTipCents > maxAllowedTipCents;

  // Reset idempotency key whenever the donor changes checkout parameters
  useEffect(() => {
    idempotencyKeyRef.current = null;
  }, [baseCents, rawTipCents, coverFees, donorEmail, donationType, resolvedAnimalId, resolvedRescueId]);

  const previewBreakdown = useMemo(() => {
    if (baseCents <= 0) {
      return { baseCents: 0, tipCents: 0, feeCoverageCents: 0, totalCents: 0 };
    }

    const tipCents = rawTipCents;
    let totalCents = baseCents + tipCents;
    let feeCoverageCents = 0;

    if (coverFees) {
      totalCents = Math.round((baseCents + tipCents + STRIPE_FIXED_FEE_CENTS) / (1 - STRIPE_PERCENT_FEE));
      feeCoverageCents = totalCents - baseCents - tipCents;
    }

    return { baseCents, tipCents, feeCoverageCents, totalCents };
  }, [baseCents, rawTipCents, coverFees]);

  const rescueExplicitlyNotReady =
    !isPlatformDirect &&
    rescue &&
    typeof rescue.stripe_card_payments_status === 'string' &&
    rescue.stripe_card_payments_status !== 'active';

  const handleContinueToPayment = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (!STRIPE_PUBLISHABLE_KEY) {
      setErrorMessage('Stripe publishable key is missing. Check VITE_STRIPE_PUBLISHABLE_KEY in your .env file.');
      return;
    }

    if (previewBreakdown.baseCents < 100) {
      setErrorMessage('Please enter a donation of at least $1.00.');
      return;
    }

    if (tipExceedsCap) {
      setErrorMessage(
        `Optional tips on rescue donations are capped at ${formatMoney(maxAllowedTipCents)}. To give more directly to SoCalStrays, use the Support SoCalStrays option.`
      );
      return;
    }

    setIsCreatingIntent(true);

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = createIdempotencyKey();
    }

    try {
      const headers = {
        'Content-Type': 'application/json',
        'X-Idempotency-Key': idempotencyKeyRef.current,
      };

      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }

      const response = await fetch('/api/stripe/create-payment-intent', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          donationType,
          animalId: resolvedAnimalId,
          rescueId: resolvedRescueId,
          baseAmountDollars: previewBreakdown.baseCents / 100,
          tipAmountDollars: previewBreakdown.tipCents / 100,
          coverFees,
          donorEmail: donorEmail.trim() || null,
        }),
      });

      const data = await parseJsonSafe(response);

      if (!response.ok || !data.clientSecret) {
        throw new Error(data.error || 'Unable to start checkout. Please try again.');
      }

      setIntentData(data);
    } catch (err) {
      setErrorMessage(err.message || 'Unable to connect to payment server.');
    } finally {
      setIsCreatingIntent(false);
    }
  };

  const handlePaymentSuccess = (paymentIntent) => {
    setCompletedPayment(paymentIntent);
    if (typeof onSuccess === 'function') {
      onSuccess(paymentIntent);
    }
  };

  const handleReset = () => {
    setCompletedPayment(null);
    setIntentData(null);
    setErrorMessage('');
    idempotencyKeyRef.current = null;
  };

  const stripePromise = useMemo(() => {
    if (!intentData) return null;
    return getStripePromise(intentData.stripeAccountId);
  }, [intentData]);

  const elementsOptions = useMemo(() => {
    if (!intentData?.clientSecret) return null;
    return {
      clientSecret: intentData.clientSecret,
      appearance: {
        theme: 'stripe',
        variables: {
          fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
          colorPrimary: '#692F64',
          colorBackground: '#FFFFFF',
          colorText: '#2B3A4A',
          colorDanger: '#DC2626',
          borderRadius: '10px',
        },
      },
    };
  }, [intentData]);

  // --- THANK YOU STATE ---
  if (completedPayment) {
    return (
      <div className="bg-white rounded-2xl p-6 border border-emerald-200 shadow-sm text-center space-y-4">
        <div className="w-14 h-14 bg-emerald-100 rounded-full flex items-center justify-center mx-auto">
          <CheckCircle2 size={30} className="text-emerald-600" />
        </div>
        <div>
          <h3 className="text-lg font-black text-socal-ink">Thank You for Your Support!</h3>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            {isPlatformDirect
              ? 'Your contribution helps keep SoCalStrays free for rescues and community spotters.'
              : `Your donation to ${recipientLabel} has been received. Care Fund totals update automatically once Stripe confirms.`}
          </p>
        </div>
        {intentData?.breakdown && (
          <div className="bg-socal-sand/70 rounded-xl p-3 text-xs font-bold text-socal-ink border border-socal-sand-border">
            Amount Paid: {formatMoney(intentData.breakdown.totalCents)}
          </div>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="flex-1 bg-socal-sand hover:bg-socal-sand-border text-socal-ink font-bold py-2.5 px-4 rounded-xl text-xs transition-colors"
          >
            Make Another Gift
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-socal-plum hover:bg-socal-plum-dark text-white font-bold py-2.5 px-4 rounded-xl text-xs transition-colors"
            >
              Done
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl p-5 border border-socal-sand-border shadow-sm space-y-5">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="bg-socal-plum-light p-2.5 rounded-xl shrink-0 border border-socal-plum/20">
            <Heart size={20} className="text-socal-plum" />
          </div>
          <div>
            <h3 className="font-black text-socal-ink text-base leading-tight">
              {isPlatformDirect
                ? 'Support SoCalStrays'
                : donationType === 'animal'
                  ? `Fund Care for ${resolvedAnimalName}`
                  : `Donate to ${resolvedRescueName}`}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 leading-snug">
              {isPlatformDirect
                ? '100% goes toward keeping our rescue network running across SoCal.'
                : `Direct Charge via Stripe — funds go straight to ${resolvedRescueName}.`}
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-socal-ink p-1 rounded-full hover:bg-socal-sand"
            aria-label="Close donation panel"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {rescueExplicitlyNotReady ? (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium p-3.5 rounded-xl flex items-start gap-2">
          <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
          <span>
            {resolvedRescueName} is currently completing Stripe verification and cannot accept card donations just yet.
          </span>
        </div>
      ) : intentData && stripePromise && elementsOptions ? (
        /* --- STEP 2: STRIPE PAYMENT ELEMENT --- */
        <Elements stripe={stripePromise} options={elementsOptions}>
          <CheckoutStep
            totalCents={intentData.breakdown.totalCents}
            recipientLabel={recipientLabel}
            onBack={() => setIntentData(null)}
            onSuccess={handlePaymentSuccess}
          />
        </Elements>
      ) : (
        /* --- STEP 1: CONFIGURE DONATION AMOUNT, OPTIONAL TIP & FEE COVERAGE --- */
        <form onSubmit={handleContinueToPayment} className="space-y-4">
          {/* Amount Presets */}
          <div>
            <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-2">
              Choose Amount
            </label>
            <div className="grid grid-cols-4 gap-2 mb-2.5">
              {PRESET_AMOUNTS.map((amt) => {
                const isSelected = customAmount === '' && selectedAmount === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setSelectedAmount(amt);
                      setCustomAmount('');
                    }}
                    className={`py-2.5 rounded-xl text-sm font-black border transition-all ${
                      isSelected
                        ? 'bg-socal-plum text-white border-socal-plum shadow-sm'
                        : 'bg-socal-sand/60 text-socal-ink border-socal-sand-border hover:border-socal-plum/40'
                    }`}
                  >
                    ${amt}
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <span className="absolute left-3.5 top-3 text-sm font-bold text-slate-400">$</span>
              <input
                type="number"
                min="1"
                max="25000"
                step="0.01"
                placeholder="Custom amount"
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                className="w-full bg-socal-sand/60 border border-socal-sand-border py-2.5 pl-8 pr-3 rounded-xl text-sm font-bold text-socal-ink outline-none focus:ring-2 focus:ring-socal-plum"
              />
            </div>
          </div>

          {/* Optional Platform Tip (percentage presets + Custom input) */}
          {!isPlatformDirect && (
            <div className="bg-socal-sand/70 p-3.5 rounded-xl border border-socal-sand-border space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-socal-ink flex items-center gap-1.5">
                  <Sparkles size={14} className="text-socal-orange" /> Optional Tip for SoCalStrays
                </span>
                <span className="text-xs font-black text-socal-plum">
                  {previewBreakdown.tipCents > 0 ? `+${formatMoney(previewBreakdown.tipCents)}` : '$0.00'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 leading-snug">
                SoCalStrays charges 0% platform fees to rescues. An optional tip keeps the platform free for everyone.
              </p>

              <div className="grid grid-cols-5 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setTipMode('none');
                    setCustomTip('');
                  }}
                  className={`py-2 px-1 rounded-lg text-xs font-bold border transition-all flex flex-col items-center justify-center ${
                    tipMode === 'none'
                      ? 'bg-socal-orange text-white border-socal-orange'
                      : 'bg-white text-socal-ink border-socal-sand-border hover:border-socal-orange/50'
                  }`}
                >
                  <span>None</span>
                </button>

                {TIP_PERCENT_PRESETS.map((pct) => {
                  const presetCents =
                    baseCents > 0
                      ? Math.min(Math.round(baseCents * (pct / 100)), maxAllowedTipCents)
                      : 0;
                  const isActive = tipMode === String(pct);

                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        setTipMode(String(pct));
                        setCustomTip('');
                      }}
                      className={`py-1.5 px-1 rounded-lg border transition-all flex flex-col items-center justify-center leading-tight ${
                        isActive
                          ? 'bg-socal-orange text-white border-socal-orange'
                          : 'bg-white text-socal-ink border-socal-sand-border hover:border-socal-orange/50'
                      }`}
                    >
                      <span className="text-xs font-black">{pct}%</span>
                      {presetCents > 0 && (
                        <span className={`text-[10px] font-semibold ${isActive ? 'text-white/90' : 'text-slate-400'}`}>
                          {formatMoney(presetCents)}
                        </span>
                      )}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setTipMode('custom')}
                  className={`py-2 px-1 rounded-lg text-xs font-bold border transition-all flex flex-col items-center justify-center ${
                    tipMode === 'custom'
                      ? 'bg-socal-orange text-white border-socal-orange'
                      : 'bg-white text-socal-ink border-socal-sand-border hover:border-socal-orange/50'
                  }`}
                >
                  <span>Custom</span>
                </button>
              </div>

              {tipMode === 'custom' && (
                <div className="space-y-1">
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">$</span>
                    <input
                      type="number"
                      min="0"
                      max={(maxAllowedTipCents / 100).toFixed(2)}
                      step="0.01"
                      placeholder="Enter custom tip"
                      value={customTip}
                      onChange={(e) => setCustomTip(e.target.value)}
                      className={`w-full bg-white border py-2 pl-7 pr-3 rounded-lg text-xs font-bold text-socal-ink outline-none focus:ring-2 ${
                        tipExceedsCap
                          ? 'border-rose-400 focus:ring-rose-500'
                          : 'border-socal-sand-border focus:ring-socal-orange'
                      }`}
                    />
                  </div>
                  {tipExceedsCap && (
                    <p className="text-[11px] font-semibold text-rose-600">
                      Max tip on this donation is {formatMoney(maxAllowedTipCents)}.
                    </p>
                  )}
                </div>
              )}

              <p className="text-[10px] text-slate-400 leading-snug">
                Optional tips support SoCalStrays operations and are not tax-deductible.
              </p>
            </div>
          )}

          {/* Optional Fee Coverage */}
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-socal-sand-border bg-white cursor-pointer hover:bg-socal-sand/40 transition-colors">
            <input
              type="checkbox"
              checked={coverFees}
              onChange={(e) => setCoverFees(e.target.checked)}
              className="w-4 h-4 mt-0.5 accent-socal-plum rounded"
            />
            <div className="text-xs leading-snug">
              <span className="font-bold text-socal-ink block">
                Cover card processing fees ({formatMoney(previewBreakdown.feeCoverageCents)})
              </span>
              <span className="text-slate-500">
                So 100% of your {formatMoney(previewBreakdown.baseCents)} gift goes directly to {recipientLabel}.
              </span>
            </div>
          </label>

          {/* Receipt Email */}
          <div>
            <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1">
              Email for Receipt (Optional)
            </label>
            <input
              type="email"
              placeholder="you@example.com"
              value={donorEmail}
              onChange={(e) => setDonorEmail(e.target.value)}
              className="w-full bg-socal-sand/60 border border-socal-sand-border py-2.5 px-3 rounded-xl text-sm text-socal-ink outline-none focus:ring-2 focus:ring-socal-plum"
            />
          </div>

          {/* Live Summary */}
          {previewBreakdown.totalCents > 0 && (
            <div className="bg-socal-sand/50 rounded-xl p-3 border border-socal-sand-border space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>{isPlatformDirect ? 'SoCalStrays support' : `Direct to ${resolvedRescueName}`}</span>
                <span className="font-bold text-socal-ink">{formatMoney(previewBreakdown.baseCents)}</span>
              </div>
              {!isPlatformDirect && previewBreakdown.tipCents > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Optional SoCalStrays tip</span>
                  <span className="font-bold text-socal-ink">{formatMoney(previewBreakdown.tipCents)}</span>
                </div>
              )}
              {coverFees && previewBreakdown.feeCoverageCents > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Card processing fee coverage</span>
                  <span className="font-bold text-socal-ink">{formatMoney(previewBreakdown.feeCoverageCents)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-socal-sand-border pt-1.5 text-sm font-black text-socal-ink">
                <span>Total</span>
                <span>{formatMoney(previewBreakdown.totalCents)}</span>
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium p-3 rounded-xl flex items-start gap-2">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isCreatingIntent || previewBreakdown.baseCents < 100 || tipExceedsCap}
            className="w-full bg-socal-plum hover:bg-socal-plum-dark text-white font-black py-3.5 px-4 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <CreditCard size={17} />
            {isCreatingIntent
              ? 'Loading Secure Checkout...'
              : `Continue · ${formatMoney(previewBreakdown.totalCents)}`}
          </button>
        </form>
      )}
    </div>
  );
}