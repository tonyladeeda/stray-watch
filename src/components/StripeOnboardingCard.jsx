import React, { useState, useEffect, useCallback } from 'react';
import { loadConnectAndInitialize } from '@stripe/connect-js';
import {
  ConnectComponentsProvider,
  ConnectAccountOnboarding,
  ConnectNotificationBanner,
} from '@stripe/react-connect-js';
import {
  CreditCard,
  ShieldCheck,
  AlertTriangle,
  Clock,
  RefreshCw,
  CheckCircle2,
  X,
} from 'lucide-react';

const STRIPE_PUBLISHABLE_KEY = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;

async function parseJsonSafe(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return { error: `Unexpected server response (${response.status}). Make sure the API server is running.` };
  }
}

export default function StripeOnboardingCard({
  rescueId,
  isVerified,
  teamRole,
  session,
  initialStripeState,
}) {
  const isOwner = teamRole === 'owner';
  const accessToken = session?.access_token;

  const [status, setStatus] = useState({
    hasAccount: Boolean(initialStripeState?.stripeAccountId),
    cardPaymentsStatus: initialStripeState?.cardPaymentsStatus || 'inactive',
    payoutsStatus: initialStripeState?.payoutsStatus || 'inactive',
    requirementsStatus: initialStripeState?.requirementsStatus || 'currently_due',
    isReadyToCharge: initialStripeState?.cardPaymentsStatus === 'active',
    hasOutstandingRequirements: initialStripeState?.requirementsStatus !== 'none',
  });

  const [connectInstance, setConnectInstance] = useState(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const fetchAccountStatus = useCallback(async () => {
    if (!rescueId || !accessToken) return null;

    setIsRefreshing(true);
    setErrorMessage('');

    try {
      const response = await fetch(`/api/stripe/account-status?rescueId=${encodeURIComponent(rescueId)}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });
      const data = await parseJsonSafe(response);

      if (!response.ok) {
        throw new Error(data.error || 'Could not refresh Stripe account status.');
      }

      setStatus({
        hasAccount: Boolean(data.hasAccount),
        cardPaymentsStatus: data.cardPaymentsStatus || 'inactive',
        payoutsStatus: data.payoutsStatus || 'inactive',
        requirementsStatus: data.requirementsStatus || 'currently_due',
        isReadyToCharge: Boolean(data.isReadyToCharge),
        hasOutstandingRequirements: Boolean(data.hasOutstandingRequirements),
      });

      return data;
    } catch (err) {
      setErrorMessage(err.message);
      return null;
    } finally {
      setIsRefreshing(false);
    }
  }, [rescueId, accessToken]);

  // Refresh live v2 capability status from Stripe on mount if an account already exists
  useEffect(() => {
    if (rescueId && accessToken && initialStripeState?.stripeAccountId) {
      fetchAccountStatus();
    }
  }, [rescueId, accessToken, initialStripeState?.stripeAccountId, fetchAccountStatus]);

  // Initialize Connect.js once the rescue owner has a connected v2 account
  useEffect(() => {
    if (!status.hasAccount || !isOwner || !rescueId || !accessToken) {
      return;
    }

    if (!STRIPE_PUBLISHABLE_KEY) {
      setErrorMessage('Missing VITE_STRIPE_PUBLISHABLE_KEY in environment configuration.');
      return;
    }

    const instance = loadConnectAndInitialize({
      publishableKey: STRIPE_PUBLISHABLE_KEY,
      fetchClientSecret: async () => {
        const response = await fetch('/api/stripe/account-session', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ rescueId }),
        });

        const data = await parseJsonSafe(response);
        if (!response.ok || !data.client_secret) {
          throw new Error(data.error || 'Unable to start Stripe embedded session.');
        }

        return data.client_secret;
      },
      appearance: {
        overlays: 'dialog',
        variables: {
          fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
          colorPrimary: '#692F64',
          colorBackground: '#FFFFFF',
          colorText: '#2B3A4A',
          colorSecondaryText: '#64748B',
          colorDanger: '#DC2626',
          borderRadius: '12px',
          buttonPrimaryColorBackground: '#692F64',
          buttonPrimaryColorText: '#FFFFFF',
          buttonSecondaryColorBackground: '#FAF7F2',
          buttonSecondaryColorText: '#2B3A4A',
        },
      },
    });

    setConnectInstance(instance);
  }, [status.hasAccount, isOwner, rescueId, accessToken]);

  const handleStartOnboarding = async () => {
    if (!isOwner || !isVerified || !accessToken) return;

    setIsLoading(true);
    setErrorMessage('');

    try {
      // Create the v2 connected account server-side first if one does not exist yet
      if (!status.hasAccount) {
        const response = await fetch('/api/stripe/create-account', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ rescueId }),
        });

        const data = await parseJsonSafe(response);
        if (!response.ok) {
          throw new Error(data.error || 'Failed to create Stripe Connect account.');
        }

        setStatus({
          hasAccount: true,
          cardPaymentsStatus: data.cardPaymentsStatus || 'inactive',
          payoutsStatus: data.payoutsStatus || 'inactive',
          requirementsStatus: data.requirementsStatus || 'currently_due',
          isReadyToCharge: Boolean(data.isReadyToCharge),
          hasOutstandingRequirements: Boolean(data.hasOutstandingRequirements),
        });
      }

      setShowOnboarding(true);
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOnboardingExit = async () => {
    setShowOnboarding(false);
    // Always re-verify card_payments capability from Stripe instead of assuming exit means ready
    await fetchAccountStatus();
  };

  const renderStatusBadge = () => {
    if (!status.hasAccount) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-socal-sand text-slate-600 border border-socal-sand-border">
          Not Connected
        </span>
      );
    }

    if (status.isReadyToCharge && !status.hasOutstandingRequirements) {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
          <CheckCircle2 size={12} /> Ready for Donations
        </span>
      );
    }

    if (status.cardPaymentsStatus === 'pending') {
      return (
        <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
          <Clock size={12} /> Verification Pending
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
        <AlertTriangle size={12} /> Action Required
      </span>
    );
  };

  const getButtonLabel = () => {
    if (!isOwner) return 'Owner Access Required';
    if (!isVerified) return 'Rescue Verification Required First';
    if (isLoading) return 'Preparing Stripe...';
    if (!status.hasAccount) return 'Set Up Stripe Payouts';
    if (!status.isReadyToCharge || status.hasOutstandingRequirements) {
      return 'Complete Stripe Verification';
    }
    return 'Update Payout Details';
  };

  return (
    <div className="bg-white rounded-2xl p-5 border border-socal-sand-border shadow-sm mt-6 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="bg-socal-plum-light p-2.5 rounded-xl shrink-0 border border-socal-plum/20">
            <CreditCard size={22} className="text-socal-plum" />
          </div>
          <div>
            <h3 className="font-black text-socal-ink">Stripe Payouts & Donations</h3>
            <p className="text-xs text-slate-500 leading-relaxed mt-1">
              Connect your rescue's bank account via Stripe so donors can fund your animals directly into your account.
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 bg-socal-sand/70 p-3 rounded-xl border border-socal-sand-border">
        <div className="flex items-center gap-2 flex-wrap">
          {renderStatusBadge()}
          {status.hasAccount && (
            <span className="text-[11px] font-semibold text-slate-500">
              Card payments: <strong className="text-socal-ink">{status.cardPaymentsStatus}</strong>
            </span>
          )}
        </div>

        {status.hasAccount && (
          <button
            type="button"
            onClick={fetchAccountStatus}
            disabled={isRefreshing}
            className="text-xs font-bold text-socal-plum hover:text-socal-plum-dark flex items-center gap-1 disabled:opacity-50"
          >
            <RefreshCw size={13} className={isRefreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
        )}
      </div>

      {errorMessage && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium p-3 rounded-xl flex items-start gap-2">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Embedded Notification Banner + Onboarding Flow (Owners with a v2 Account) */}
      {connectInstance && isOwner && (
        <ConnectComponentsProvider connectInstance={connectInstance}>
          <div className="rounded-xl overflow-hidden">
            <ConnectNotificationBanner />
          </div>

          {showOnboarding && (
            <div className="border border-socal-plum/25 rounded-2xl p-4 bg-white shadow-inner space-y-3">
              <div className="flex items-center justify-between border-b border-socal-sand-border pb-2">
                <span className="text-xs font-black uppercase tracking-wider text-socal-plum flex items-center gap-1.5">
                  <ShieldCheck size={15} /> Secure Stripe Onboarding
                </span>
                <button
                  type="button"
                  onClick={handleOnboardingExit}
                  className="text-slate-400 hover:text-socal-ink p-1 rounded-full hover:bg-socal-sand"
                  aria-label="Close Stripe onboarding"
                >
                  <X size={16} />
                </button>
              </div>
              <ConnectAccountOnboarding onExit={handleOnboardingExit} />
            </div>
          )}
        </ConnectComponentsProvider>
      )}

      {!showOnboarding && (
        <button
          type="button"
          onClick={handleStartOnboarding}
          disabled={!isVerified || !isOwner || isLoading}
          className={`w-full text-sm font-bold py-3 px-4 rounded-xl shadow-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed ${
            status.isReadyToCharge && !status.hasOutstandingRequirements
              ? 'bg-socal-sand hover:bg-socal-sand-border text-socal-ink border border-socal-sand-border'
              : 'bg-socal-plum hover:bg-socal-plum-dark text-white'
          }`}
        >
          <CreditCard size={16} />
          {getButtonLabel()}
        </button>
      )}

      {status.isReadyToCharge && (
        <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1.5">
          <ShieldCheck size={14} className="shrink-0" />
          Card payments are active. Donors can now pledge directly to your Care Funds.
        </p>
      )}
    </div>
  );
}