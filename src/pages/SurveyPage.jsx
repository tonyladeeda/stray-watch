import React, { useState, useRef } from 'react';
import { Heart, CheckCircle2, ArrowLeft, Shield, Send, Loader2 } from 'lucide-react';
import { supabase } from '../supabaseClient';

const ROLES = [
  { id: 'foster', label: 'Foster' },
  { id: 'rescue', label: 'Rescue / 501(c)(3) Coordinator' },
  { id: 'volunteer', label: 'Volunteer (Transport, Walking, Events)' },
  { id: 'advocate', label: 'Advocate / Activist' },
  { id: 'spotter', label: 'Community Spotter / Neighbor' },
  { id: 'other', label: 'Other' },
];

const CHALLENGES_BY_ROLE = {
  foster: [
    'Repetitive foster applications for every rescue',
    'Lack of clear medical or behavior history upfront',
    'Poor communication or support after placement',
    'Finding rescues that cover vet & supply costs',
  ],
  rescue: [
    'Severe shortage of reliable fosters',
    'Juggling DMs, spreadsheets, and scattered forms',
    'Fundraising skepticism & rising vet bills',
    'Duplicated triage efforts across rescues',
  ],
  volunteer: [
    'Euthanasia lists buried on social media',
    'No central place to track updates or handoffs',
    'Coordinating transport & last-minute pulls',
  ],
  advocate: [
    'Shelter opacity & ignored reports',
    'Hard to get reliable data to push for change',
    'Burnout from chasing urgent cases alone',
  ],
  spotter: [
    'Not knowing who to call when I see a stray',
    '311 / shelter reports going into a black hole',
    'Losing track of what happened to the animal',
  ],
  other: [
    'Information is too scattered across Instagram/Facebook',
    'Hard to know which rescues or requests are verified',
  ],
};

export default function SurveyPage() {
  const formLoadedAt = useRef(Date.now());

  const [selectedRoles, setSelectedRoles] = useState([]);
  const [selectedChallenges, setSelectedChallenges] = useState([]);
  const [openFeedback, setOpenFeedback] = useState('');
  const [wantsUpdates, setWantsUpdates] = useState(false);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [socialHandle, setSocialHandle] = useState('');

  // Honeypot field for bots (hidden via CSS)
  const [websiteUrl, setWebsiteUrl] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const toggleRole = (roleId) => {
    setSelectedRoles((prev) =>
      prev.includes(roleId) ? prev.filter((r) => r !== roleId) : [...prev, roleId]
    );
  };

  const toggleChallenge = (challenge) => {
    setSelectedChallenges((prev) =>
      prev.includes(challenge) ? prev.filter((c) => c !== challenge) : [...prev, challenge]
    );
  };

  const availableChallenges = Array.from(
    new Set(selectedRoles.flatMap((roleId) => CHALLENGES_BY_ROLE[roleId] || []))
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    // Silent bot trap: honeypot filled or submitted unrealistically fast (<2.5s)
    if (websiteUrl.trim() !== '' || Date.now() - formLoadedAt.current < 2500) {
      setSubmitted(true);
      return;
    }

    if (selectedRoles.length === 0) {
      setErrorMsg('Please select at least one option for who you are.');
      return;
    }

    if (wantsUpdates && !email.trim() && !phone.trim() && !socialHandle.trim()) {
      setErrorMsg('Please share at least one way to reach you—or uncheck the opt-in box to stay anonymous.');
      return;
    }

    setIsSubmitting(true);

    const { error } = await supabase.from('community_surveys').insert([
      {
        roles: selectedRoles,
        challenges: selectedChallenges,
        open_feedback: openFeedback.trim() || null,
        wants_updates: wantsUpdates,
        email: wantsUpdates ? email.trim() || null : null,
        phone: wantsUpdates ? phone.trim() || null : null,
        social_handle: wantsUpdates ? socialHandle.trim() || null : null,
      },
    ]);

    setIsSubmitting(false);

    if (error) {
      console.error('Survey submit error:', error);
      setErrorMsg('Something went wrong sending your response. Please try again.');
      return;
    }

    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-socal-sand text-socal-ink flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 shadow-sm border border-socal-sand-border text-center space-y-5">
          <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle2 size={36} />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">Thank you for sharing.</h1>
          <p className="text-slate-600 text-sm leading-relaxed">
            Every honest answer helps us build something that actually takes weight off the people fighting for SoCal’s animals every day.
          </p>
          <div className="pt-2">
            <a
              href="https://socalstrays.com"
              className="inline-flex items-center justify-center gap-2 w-full bg-socal-ink hover:bg-socal-plum text-white font-bold py-3.5 px-6 rounded-xl transition-colors"
            >
              Back to SoCalStrays
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-socal-sand text-socal-ink py-8 px-4 sm:px-6">
      <div className="max-w-xl mx-auto">
        <a
          href="https://socalstrays.com"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-socal-ink mb-6 transition-colors"
        >
          <ArrowLeft size={16} /> Back to SoCalStrays
        </a>

        <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-sm border border-socal-sand-border">
          {/* Header & Purpose */}
          <div className="flex items-center gap-2 text-socal-orange font-extrabold text-sm tracking-tight mb-3">
            <Heart size={18} className="fill-socal-orange" /> SoCalStrays Community Check-In
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-socal-ink mb-3">
            Help us build what actually helps.
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            We’re building SoCalStrays to support the animals on our streets and in our shelters—and the people fighting for them every day. No pitch, no spam, completely anonymous: tell us what’s actually broken and what would make your life easier.
          </p>

          <form onSubmit={handleSubmit} className="space-y-7">
            {/* Honeypot (hidden from humans) */}
            <div className="hidden" aria-hidden="true">
              <label htmlFor="website_url">Website</label>
              <input
                id="website_url"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
              />
            </div>

            {/* Step 1: Role Selection */}
            <div>
              <label className="block text-sm font-extrabold text-socal-ink mb-1">
                1. Who are you in the rescue world?
              </label>
              <p className="text-xs text-slate-500 mb-3">Select all that apply.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {ROLES.map((role) => {
                  const active = selectedRoles.includes(role.id);
                  return (
                    <button
                      type="button"
                      key={role.id}
                      onClick={() => toggleRole(role.id)}
                      className={`text-left px-4 py-3 rounded-xl border text-sm font-bold transition-all ${
                        active
                          ? 'bg-socal-orange-light border-socal-orange text-socal-orange-dark shadow-sm'
                          : 'bg-socal-sand/50 border-socal-sand-border text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {role.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Role-Adaptive Challenges */}
            {availableChallenges.length > 0 && (
              <div>
                <label className="block text-sm font-extrabold text-socal-ink mb-1">
                  2. What are your biggest frustrations right now?
                </label>
                <p className="text-xs text-slate-500 mb-3">Check any that hit close to home.</p>
                <div className="space-y-2">
                  {availableChallenges.map((challenge) => {
                    const checked = selectedChallenges.includes(challenge);
                    return (
                      <button
                        type="button"
                        key={challenge}
                        onClick={() => toggleChallenge(challenge)}
                        className={`w-full text-left px-4 py-3 rounded-xl border text-sm font-medium transition-all flex items-start gap-3 ${
                          checked
                            ? 'bg-socal-plum-light border-socal-plum/40 text-socal-ink font-semibold'
                            : 'bg-white border-socal-sand-border text-slate-600 hover:bg-socal-sand/40'
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded shrink-0 border flex items-center justify-center ${
                            checked ? 'bg-socal-plum border-socal-plum text-white' : 'border-slate-300'
                          }`}
                        >
                          {checked && <span className="text-[10px] font-black">✓</span>}
                        </span>
                        <span>{challenge}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step 3: Open Feedback */}
            <div>
              <label htmlFor="open_feedback" className="block text-sm font-extrabold text-socal-ink mb-1">
                {availableChallenges.length > 0 ? '3.' : '2.'} Anything else you want to share?
              </label>
              <p className="text-xs text-slate-500 mb-2.5">
                If you could wave a magic wand and fix one thing about saving animals in SoCal—or just vent—tell us here.
              </p>
              <textarea
                id="open_feedback"
                rows={4}
                value={openFeedback}
                onChange={(e) => setOpenFeedback(e.target.value)}
                placeholder="Write as much or as little as you want..."
                className="w-full bg-socal-sand/50 border border-socal-sand-border rounded-xl p-3.5 text-sm outline-none focus:ring-2 focus:ring-socal-orange resize-none"
              />
            </div>

            {/* Step 4: Optional Opt-In */}
            <div className="bg-socal-sand/60 border border-socal-sand-border rounded-2xl p-4 space-y-4">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={wantsUpdates}
                  onChange={(e) => setWantsUpdates(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-socal-orange rounded"
                />
                <div>
                  <span className="block text-sm font-bold text-socal-ink">
                    Keep me in the loop (optional)
                  </span>
                  <span className="block text-xs text-slate-500 mt-0.5">
                    Leave unchecked to stay 100% anonymous. Check this if you’d like early access, a quick demo, or future check-ins.
                  </span>
                </div>
              </label>

              {wantsUpdates && (
                <div className="grid grid-cols-1 gap-3 pt-1">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className="w-full bg-white border border-socal-sand-border rounded-xl px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-socal-orange"
                  />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Phone number"
                    className="w-full bg-white border border-socal-sand-border rounded-xl px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-socal-orange"
                  />
                  <input
                    type="text"
                    value={socialHandle}
                    onChange={(e) => setSocialHandle(e.target.value)}
                    placeholder="Instagram / social handle (e.g. @yourhandle)"
                    className="w-full bg-white border border-socal-sand-border rounded-xl px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-socal-orange"
                  />
                </div>
              )}
            </div>

            {errorMsg && (
              <p className="text-sm font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-gradient-to-br from-[#FF6B2B] to-[#DC4405] hover:brightness-105 disabled:opacity-60 text-white font-extrabold py-4 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 text-base"
            >
              {isSubmitting ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
              {isSubmitting ? 'Sending...' : 'Share Anonymously'}
            </button>

            <p className="text-center text-xs text-slate-400 flex items-center justify-center gap-1.5">
              <Shield size={13} /> We never sell or share your responses.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}