import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../supabaseClient';

export default function LandingPage() {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Neighbor / Supporter');
  const [status, setStatus] = useState('idle'); // 'idle' | 'submitting' | 'success' | 'error'
  const [errorMsg, setErrorMsg] = useState('');

  const handleWaitlistSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim()) return;

    setStatus('submitting');
    setErrorMsg('');

    const { error } = await supabase
      .from('waitlist_signups')
      .insert([{ email: email.trim().toLowerCase(), role }]);

    if (error) {
      // Handle duplicate email gracefully so users still feel welcomed
      if (error.code === '23505') {
        setStatus('success');
        setEmail('');
        return;
      }
      setStatus('error');
      setErrorMsg('Something went wrong. Please try again in a moment.');
      return;
    }

    setStatus('success');
    setEmail('');
  };

  return (
    <div className="min-h-screen bg-[#F6F5F2] text-[#111827] flex flex-col font-sans antialiased selection:bg-[#D95D39]/20">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center shrink-0" aria-label="SoCalStrays Home">
            <picture>
              <source srcSet="/socalstrays-header-horizontal.webp" type="image/webp" />
              <img
                src="/socalstrays-header-horizontal.png"
                alt="SoCalStrays"
                className="h-9 sm:h-10 w-auto object-contain"
              />
            </picture>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-600">
            <a href="#why" className="hover:text-[#111827] transition-colors">
              The Need
            </a>
            <a href="#how-it-works" className="hover:text-[#111827] transition-colors">
              How It Works
            </a>
            <a href="#transparency" className="hover:text-[#111827] transition-colors">
              Transparency
            </a>
            <Link
              to="/share"
              className="text-[#D95D39] font-bold hover:text-[#c5502e] transition-colors"
            >
              Community Survey
            </Link>
            <a
              href="#waitlist"
              className="bg-[#111827] text-white px-5 py-2.5 rounded-full hover:bg-slate-800 transition-colors"
            >
              Get Notified
            </a>
          </nav>

          <div className="md:hidden flex items-center gap-2">
            <Link
              to="/share"
              className="bg-[#D95D39] text-white text-xs font-bold px-3.5 py-2 rounded-full hover:bg-[#c5502e] transition-colors"
            >
              Take Survey
            </Link>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-16 sm:pt-20 sm:pb-24">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider px-3.5 py-1.5 rounded-full bg-[#F4A261]/20 text-[#111827] border border-[#F4A261]/40">
                <span className="w-2 h-2 rounded-full bg-[#D95D39] animate-pulse" />
                Private Beta Testing • Southern California
              </span>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08] text-[#111827]">
                Bridging the gaps that leave SoCal’s animals behind.
              </h1>

              <p className="text-lg text-slate-600 leading-relaxed max-w-2xl">
                SoCalStrays is a unified rescue, foster, and public accountability network built for
                Southern California. We replace scattered comment threads and opaque shelter lists
                with one transparent system—tracking every animal from street sighting or shelter
                countdown to safe placement.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to="/share"
                  className="bg-[#D95D39] text-white font-bold px-7 py-3.5 rounded-xl shadow-sm hover:bg-[#c5502e] transition-colors"
                >
                  Share What’s Broken (2-Min Survey) →
                </Link>
                <a
                  href="#waitlist"
                  className="bg-white border border-slate-300 text-[#111827] font-bold px-7 py-3.5 rounded-xl hover:bg-slate-50 transition-colors"
                >
                  Join the Launch List
                </a>
              </div>

              <p className="text-xs font-medium text-slate-500 pt-1">
                Foster, rescue, or volunteer? Tell us anonymously what would actually make your life easier.
              </p>
            </div>

            <div className="lg:col-span-5 flex justify-center">
              <div className="bg-white rounded-3xl p-8 sm:p-10 shadow-sm border border-slate-200/80 w-full max-w-md flex flex-col items-center text-center">
                <picture>
                  <source srcSet="/socalstrays-logo-full-transparent.webp" type="image/webp" />
                  <img
                    src="/socalstrays-logo-full-transparent.png"
                    alt="SoCalStrays Logo"
                    className="w-52 h-auto object-contain mb-6"
                  />
                </picture>
                <div className="w-full pt-6 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#D95D39]">
                    Our Mission
                  </p>
                  <p className="text-sm font-medium text-slate-600 leading-relaxed">
                    To protect, care for, and transparently track at-risk animals across Southern
                    California—connecting spotters, fosters, rescues, and civic advocates on one
                    shared ledger.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* The Problem / Why There's a Need */}
        <section id="why" className="bg-white border-y border-slate-200/80 py-16 sm:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="max-w-2xl mb-12">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#D95D39] mb-3">
                The Crisis &amp; Why We Built This
              </h2>
              <p className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] mb-4">
                Saving an animal shouldn’t depend on catching the right Instagram comment.
              </p>
              <p className="text-slate-600 leading-relaxed">
                Across Los Angeles and Southern California, the animal welfare gap runs much deeper
                than lost pets. Good people want to help, but the current system works against them.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="bg-[#F6F5F2] rounded-2xl p-6 border border-slate-200/70">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#D95D39] mb-2">
                  01 • Fragmented Data
                </div>
                <h3 className="font-bold text-[#111827] mb-2">No Central Tracking</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Urgent sightings, euthanasia deadlines, and rescue pleas are scattered across
                  expiring social stories and buried DMs—causing duplicated work and missed windows.
                </p>
              </div>

              <div className="bg-[#F6F5F2] rounded-2xl p-6 border border-slate-200/70">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#4A90E2] mb-2">
                  02 • Foster Bottleneck
                </div>
                <h3 className="font-bold text-[#111827] mb-2">Volunteer Burnout</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Rescues can’t pull animals without open foster beds, yet willing fosters are
                  forced to fill out repetitive forms over and over just to offer a safe space.
                </p>
              </div>

              <div className="bg-[#F6F5F2] rounded-2xl p-6 border border-slate-200/70">
                <div className="text-xs font-extrabold uppercase tracking-wider text-[#4A314D] mb-2">
                  03 • Neglect &amp; Abuse
                </div>
                <h3 className="font-bold text-[#111827] mb-2">Limited Enforcement</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Abandoned strays, backyard breeding, and suspected abuse often disappear into
                  “black-box” 311 queues with zero public visibility or follow-up accountability.
                </p>
              </div>

              <div className="bg-[#F6F5F2] rounded-2xl p-6 border border-slate-200/70">
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700 mb-2">
                  04 • Shelter Opacity
                </div>
                <h3 className="font-bold text-[#111827] mb-2">Inconsistent Numbers</h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Discrepancies around euthanasia counts, “no-kill” claims, and fundraising leave
                  advocates and donors without verifiable records they can actually audit.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#4A90E2] mb-3">
              How It Works
            </h2>
            <p className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] mb-4">
              One living profile from street to safety
            </p>
            <p className="text-slate-600 leading-relaxed">
              Instead of expiring flyers, every animal gets a persistent timeline that moves through
              the community with clear custody handoffs.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="bg-white rounded-2xl p-7 border border-slate-200/80 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-[#D95D39]/10 text-[#D95D39] font-extrabold flex items-center justify-center mb-5">
                1
              </div>
              <h3 className="text-lg font-bold text-[#111827] mb-2">
                Spot, Log &amp; Alert
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Community spotters log GPS-tagged stray sightings in seconds, while advocates post
                urgent shelter dogs with official Shelter IDs and live euthanasia deadlines.
              </p>
            </div>

            <div className="bg-white rounded-2xl p-7 border border-slate-200/80 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-[#4A90E2]/10 text-[#4A90E2] font-extrabold flex items-center justify-center mb-5">
                2
              </div>
              <h3 className="text-lg font-bold text-[#111827] mb-2">
                Match Open Foster Beds
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Fosters complete one universal profile—home setup, pets, yard, and a live
                availability toggle—so verified rescues can proactively match open beds to urgent
                animals.
              </p>
            </div>

            <div className="bg-white rounded-2xl p-7 border border-slate-200/80 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-[#4A314D]/10 text-[#4A314D] font-extrabold flex items-center justify-center mb-5">
                3
              </div>
              <h3 className="text-lg font-bold text-[#111827] mb-2">
                Track Handoffs &amp; Outcomes
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Every custody transition (<em>Spotted → In-Care → Fostered → Adopted</em>) is logged
                with timestamps so helpers always know an animal is safe, accounted for, and cared
                for.
              </p>
            </div>
          </div>
        </section>

        {/* Transparency & Audits */}
        <section id="transparency" className="bg-[#111827] text-white py-16 sm:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6">
            <div className="grid lg:grid-cols-12 gap-12 items-start">
              <div className="lg:col-span-5 space-y-4">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#F4A261]">
                  Audits &amp; Transparency
                </h2>
                <h3 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                  Built to earn public trust—and keep systems accountable.
                </h3>
                <p className="text-slate-300 leading-relaxed">
                  Rescuers, fosters, and donors deserve to know where animals go and how every dollar
                  is spent. Accountability isn’t an afterthought in SoCalStrays—it’s the foundation.
                </p>
              </div>

              <div className="lg:col-span-7 grid sm:grid-cols-2 gap-6">
                <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
                  <h4 className="font-bold text-white mb-2">Vetted Rescue Partners</h4>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Organizations undergo verification (501(c)(3) EIN checks, references, and
                    veterinary standing) before unlocking custody transfers or fundraising tools.
                  </p>
                </div>

                <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
                  <h4 className="font-bold text-white mb-2">Receipt-Backed Care Funds</h4>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Zero platform fees for rescues. Donations route directly to verified rescue
                    accounts and are tied to uploaded veterinary invoices for public visibility.
                  </p>
                </div>

                <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
                  <h4 className="font-bold text-white mb-2">Chain-of-Custody Logs</h4>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Clear, date-stamped status updates track who has responsibility for an animal at
                    every step, preventing animals from slipping through the cracks.
                  </p>
                </div>

                <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
                  <h4 className="font-bold text-white mb-2">Civic Evidence &amp; Advocacy</h4>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Structured neglect and abuse incident logs help advocates compile verifiable data
                    to present to local officials and animal services commissions.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Community Survey Callout */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-20 pb-6">
          <div className="bg-[#FDF1E6] border border-[#F4A261]/50 rounded-3xl p-8 sm:p-12 max-w-3xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6 shadow-sm">
            <div className="text-center sm:text-left space-y-2">
              <span className="inline-block text-xs font-extrabold uppercase tracking-wider text-[#D95D39]">
                Help Shape SoCalStrays
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111827]">
                Are you a foster, rescue, or volunteer?
              </h2>
              <p className="text-sm text-slate-700 leading-relaxed max-w-lg">
                Before we finalize our tools, we want to hear directly from the people on the ground.
                Take our anonymous 2-minute check-in and tell us what’s actually broken.
              </p>
            </div>
            <Link
              to="/share"
              className="shrink-0 bg-[#D95D39] hover:bg-[#c5502e] text-white font-bold px-7 py-3.5 rounded-xl shadow-sm transition-colors text-sm whitespace-nowrap"
            >
              Share Your Experience →
            </Link>
          </div>
        </section>

        {/* Waitlist Section */}
        <section id="waitlist" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <div className="bg-white border border-slate-200/80 rounded-3xl p-8 sm:p-14 text-center max-w-3xl mx-auto shadow-sm">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-[#F4A261]/20 text-[#111827] mb-5">
              Early Access
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#111827] mb-4">
              Be the first to know when we launch
            </h2>
            <p className="text-slate-600 text-sm sm:text-base max-w-xl mx-auto mb-8 leading-relaxed">
              We’re currently testing SoCalStrays with select local users to make sure every workflow
              is reliable before opening to the public. Leave your email to get notified when we go
              live across Southern California.
            </p>

            {status === 'success' ? (
              <div className="bg-[#4A90E2]/10 border border-[#4A90E2]/30 text-[#111827] rounded-2xl p-6 max-w-md mx-auto">
                <p className="font-extrabold text-base mb-1">You’re on the list!</p>
                <p className="text-sm text-slate-600">
                  Thanks for supporting SoCalStrays. We’ll reach out as soon as public access opens.
                </p>
              </div>
            ) : (
              <form
                onSubmit={handleWaitlistSubmit}
                className="flex flex-col gap-3 max-w-md mx-auto text-left"
              >
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    aria-label="Email address"
                    className="flex-1 px-4 py-3.5 rounded-xl text-[#111827] bg-[#F6F5F2] border border-slate-300 outline-none focus:ring-2 focus:ring-[#D95D39] focus:border-transparent text-sm font-medium"
                  />
                  <button
                    type="submit"
                    disabled={status === 'submitting'}
                    className="bg-[#D95D39] hover:bg-[#c5502e] disabled:opacity-60 text-white font-bold px-6 py-3.5 rounded-xl transition-colors text-sm whitespace-nowrap shadow-sm"
                  >
                    {status === 'submitting' ? 'Saving...' : 'Notify Me'}
                  </button>
                </div>

                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  aria-label="How would you like to get involved?"
                  className="w-full px-4 py-2.5 rounded-xl text-slate-700 bg-white border border-slate-200 outline-none focus:ring-2 focus:ring-[#D95D39] text-xs font-semibold"
                >
                  <option value="Neighbor / Supporter">I’m a Neighbor / Animal Supporter</option>
                  <option value="Foster Volunteer">I’m interested in Fostering</option>
                  <option value="Rescue Organization">I represent a Rescue / 501(c)(3)</option>
                  <option value="Civic Advocate">I’m an Animal Welfare Advocate</option>
                </select>

                {status === 'error' && (
                  <p className="text-xs font-semibold text-red-600 text-center pt-1">{errorMsg}</p>
                )}

                <p className="text-[11px] text-slate-400 text-center pt-1">
                  No spam. Launch updates only—and you can opt out anytime.
                </p>
              </form>
            )}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div className="flex items-center gap-2.5">
            <img
              src="/socalstrays-icon.svg"
              alt="SoCalStrays icon"
              className="w-5 h-5 object-contain"
            />
            <span className="font-bold text-[#111827]">SoCalStrays</span>
            <span>&copy; 2026</span>
          </div>
          <div className="flex items-center gap-6 text-xs font-semibold">
            <a href="#why" className="hover:text-[#111827] transition-colors">
              The Need
            </a>
            <a href="#how-it-works" className="hover:text-[#111827] transition-colors">
              How It Works
            </a>
            <a href="#transparency" className="hover:text-[#111827] transition-colors">
              Transparency
            </a>
            <Link to="/share" className="text-[#D95D39] hover:text-[#c5502e] transition-colors">
              Community Survey
            </Link>
            <a href="#waitlist" className="hover:text-[#111827] transition-colors">
              Get Notified
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}