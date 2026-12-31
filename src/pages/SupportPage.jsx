import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import DonationPanel from '../components/DonationPanel';
import {
  Heart,
  HandHeart,
  MessageSquare,
  Send,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Users,
  Sparkles,
  ArrowRight,
} from 'lucide-react';

const INQUIRY_TOPICS = [
  'How I Can Help / Volunteer',
  'Rescue Partnership',
  'Sponsorship / Grants',
  'Question About SoCalStrays',
  'Feedback or Issue',
];

export default function SupportPage({ session: sessionProp = null }) {
  const location = useLocation();
  const [session, setSession] = useState(sessionProp);

  // Inquiry form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState(sessionProp?.user?.email || '');
  const [topic, setTopic] = useState(INQUIRY_TOPICS[0]);
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState('idle'); // 'idle' | 'success' | 'error'
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    if (sessionProp) {
      setSession(sessionProp);
      if (sessionProp.user?.email) {
        setEmail((prev) => prev || sessionProp.user.email);
      }
      return;
    }

    supabase.auth.getSession().then(({ data: { session: activeSession } }) => {
      setSession(activeSession);
      if (activeSession?.user?.email) {
        setEmail((prev) => prev || activeSession.user.email);
      }
    });
  }, [sessionProp]);

  useEffect(() => {
    if (location.hash === '#contact-section') {
      const el = document.getElementById('contact-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [location.hash]);

  const handleInquirySubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedMessage = message.trim();

    if (!trimmedName || !trimmedEmail || !trimmedMessage) {
      setSubmitError('Please fill out your name, email, and message.');
      return;
    }

    setIsSubmitting(true);

    try {
      const { error } = await supabase.from('support_inquiries').insert([
        {
          name: trimmedName,
          email: trimmedEmail,
          topic,
          message: trimmedMessage,
        },
      ]);

      if (error) {
        throw error;
      }

      setSubmitStatus('success');
      setMessage('');
    } catch (err) {
      console.error('[SupportPage] Failed to submit inquiry:', err);
      setSubmitStatus('error');
      setSubmitError('Something went wrong sending your message. Please try again in a moment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="px-4 pt-4 pb-8 space-y-5">
      {/* Hero / Mission Card */}
      <section className="bg-white rounded-2xl border border-socal-sand-border shadow-sm overflow-hidden">
        <div className="bg-gradient-to-br from-socal-plum via-socal-plum-dark to-socal-ink p-5 text-white">
          <div className="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur-sm text-white text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full mb-2.5">
            <Sparkles size={12} className="text-socal-orange" />
            Community-Powered Network
          </div>
          <h1 className="text-2xl font-black tracking-tight leading-tight">
            Support SoCalStrays
          </h1>
          <p className="text-xs text-white/85 mt-2 leading-relaxed">
            We charge <span className="font-bold text-white">0% platform fees</span> to verified
            501(c)(3) rescues and keep SoCalStrays free for spotters and fosters. Direct support
            funds our hosting, maps, rescue verification, and outreach across Southern California.
          </p>

          <div className="flex flex-wrap gap-2 mt-4">
            <a
              href="#donate-section"
              className="inline-flex items-center gap-1.5 bg-socal-orange hover:bg-socal-orange-dark text-white text-xs font-black px-3.5 py-2 rounded-xl shadow-sm transition-colors"
            >
              <Heart size={13} /> Donate Now
            </a>
            <a
              href="#contact-section"
              className="inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition-colors"
            >
              <MessageSquare size={13} /> How to Help / Ask Us
            </a>
          </div>
        </div>

        {/* Quick Transparency Strip */}
        <div className="divide-y divide-socal-sand-border bg-socal-sand/40 text-xs">
          <div className="p-3.5 flex items-start gap-2.5">
            <ShieldCheck size={16} className="text-socal-plum shrink-0 mt-0.5" />
            <div>
              <p className="font-black text-socal-ink">0% Rescue Platform Fees</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Donations on animal &amp; rescue profiles still go straight to verified rescues.
              </p>
            </div>
          </div>
          <div className="p-3.5 flex items-start gap-2.5">
            <Users size={16} className="text-socal-orange shrink-0 mt-0.5" />
            <div>
              <p className="font-black text-socal-ink">Free for Fosters &amp; Spotters</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Keeps urgent shelter lists, foster matching, and sighting logs open to everyone.
              </p>
            </div>
          </div>
          <div className="p-3.5 flex items-start gap-2.5">
            <HandHeart size={16} className="text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-black text-socal-ink">More Ways to Help</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Fostering, transport, rescue introductions, and feedback make a huge impact too.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 1: Direct Donation to SoCalStrays */}
      <section id="donate-section" className="space-y-2.5 scroll-mt-20">
        <DonationPanel donationType="platform" session={session} />

        <div className="bg-white/80 rounded-2xl p-3.5 border border-socal-sand-border text-[11px] text-slate-500 leading-relaxed space-y-1.5">
          <p>
            <span className="font-bold text-socal-ink">Where this goes:</span> Contributions here go
            directly to SoCalStrays operations (hosting, mapping, rescue vetting, and outreach) and
            are not tax-deductible.
          </p>
          <p>
            Want to donate directly to a specific animal or verified 501(c)(3) rescue instead? Open
            any animal or rescue profile from the{' '}
            <Link to="/" className="font-bold text-socal-plum hover:underline">
              Feed
            </Link>{' '}
            or{' '}
            <Link to="/directory" className="font-bold text-socal-plum hover:underline">
              Directory
            </Link>
            .
          </p>
        </div>
      </section>

      {/* Section 2: How Can I Help / General Inquiries */}
      <section
        id="contact-section"
        className="bg-white rounded-2xl p-5 border border-socal-sand-border shadow-sm space-y-4 scroll-mt-20"
      >
        <div className="flex items-start gap-3">
          <div className="bg-socal-orange-light p-2.5 rounded-xl shrink-0 border border-socal-orange/25">
            <MessageSquare size={20} className="text-socal-orange" />
          </div>
          <div>
            <h2 className="font-black text-socal-ink text-base leading-tight">
              Get Involved or Ask a Question
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 leading-snug">
              Want to volunteer, partner as a rescue, sponsor, or ask about SoCalStrays? Drop us a
              note below.
            </p>
          </div>
        </div>

        {submitStatus === 'success' ? (
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-center space-y-3">
            <div className="w-12 h-12 bg-emerald-100 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 size={26} className="text-emerald-600" />
            </div>
            <div>
              <h3 className="text-base font-black text-socal-ink">Message Received!</h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Thank you for reaching out to SoCalStrays. We&apos;ll follow up with you at{' '}
                <span className="font-bold text-socal-ink">{email}</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSubmitStatus('idle')}
              className="bg-white hover:bg-socal-sand border border-socal-sand-border text-socal-ink font-bold text-xs px-4 py-2 rounded-xl transition-colors"
            >
              Send Another Message
            </button>
          </div>
        ) : (
          <form onSubmit={handleInquirySubmit} className="space-y-3.5">
            {/* Topic Selector */}
            <div>
              <label className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                Topic
              </label>
              <div className="flex flex-wrap gap-1.5">
                {INQUIRY_TOPICS.map((item) => {
                  const active = topic === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setTopic(item)}
                      className={`text-[11px] font-bold px-2.5 py-1.5 rounded-lg border transition-all ${
                        active
                          ? 'bg-socal-ink text-white border-socal-ink shadow-sm'
                          : 'bg-socal-sand/60 text-socal-ink border-socal-sand-border hover:border-socal-ink/40'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Name */}
            <div>
              <label
                htmlFor="support-name"
                className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1"
              >
                Your Name
              </label>
              <input
                id="support-name"
                type="text"
                required
                placeholder="Alex Rivera"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-socal-sand/60 border border-socal-sand-border py-2.5 px-3 rounded-xl text-sm text-socal-ink outline-none focus:ring-2 focus:ring-socal-plum"
              />
            </div>

            {/* Email */}
            <div>
              <label
                htmlFor="support-email"
                className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1"
              >
                Email Address
              </label>
              <input
                id="support-email"
                type="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-socal-sand/60 border border-socal-sand-border py-2.5 px-3 rounded-xl text-sm text-socal-ink outline-none focus:ring-2 focus:ring-socal-plum"
              />
            </div>

            {/* Message */}
            <div>
              <label
                htmlFor="support-message"
                className="block text-[11px] font-black text-slate-500 uppercase tracking-wider mb-1"
              >
                How Can We Help?
              </label>
              <textarea
                id="support-message"
                rows={4}
                required
                placeholder="Tell us how you'd like to help, your rescue org, or any questions you have..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full bg-socal-sand/60 border border-socal-sand-border py-2.5 px-3 rounded-xl text-sm text-socal-ink outline-none focus:ring-2 focus:ring-socal-plum resize-y"
              />
            </div>

            {submitError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium p-3 rounded-xl flex items-start gap-2">
                <AlertTriangle size={15} className="shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-socal-ink hover:bg-slate-800 text-white font-black py-3.5 px-4 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send size={15} />
              {isSubmitting ? 'Sending...' : 'Send Message'}
            </button>
          </form>
        )}
      </section>

      {/* Bottom Quick Links */}
      <section className="bg-white rounded-2xl p-4 border border-socal-sand-border shadow-sm space-y-3">
        <div>
          <h3 className="text-sm font-black text-socal-ink">
            Ready to help local animals today?
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Check active sightings or browse verified SoCal rescues and local shelters.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/"
            className="flex-1 inline-flex items-center justify-center gap-1.5 bg-socal-sand hover:bg-socal-sand-border text-socal-ink text-xs font-bold px-3 py-2.5 rounded-xl transition-colors"
          >
            Live Feed <ArrowRight size={14} />
          </Link>
          <Link
            to="/directory"
            className="flex-1 inline-flex items-center justify-center gap-1.5 bg-socal-plum-light hover:bg-socal-plum/20 text-socal-plum text-xs font-bold px-3 py-2.5 rounded-xl transition-colors"
          >
            Directory <ArrowRight size={14} />
          </Link>
        </div>
      </section>
    </div>
  );
}