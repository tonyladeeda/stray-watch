import React, { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import {
  ShieldCheck, Building, Heart, Users, Check, X, AlertTriangle,
  Home, Megaphone, Plus, Trash2, Eye, EyeOff, ShieldAlert, LogOut, UserPlus,
  Mail, Download, Copy, Search, ClipboardList, ExternalLink, RefreshCw,
  DollarSign, MessageSquare
} from 'lucide-react';

function formatCurrency(value) {
  return `$${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function AdminPortal() {
  const [session, setSession] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchErrors, setFetchErrors] = useState([]);

  // Main CMS Section: 'applications' | 'donations' | 'messages' | 'waitlist' | 'surveys' | 'ads' | 'reports' | 'team'
  const [section, setSection] = useState('applications');

  // Applications sub-state
  const [portalView, setPortalView] = useState('fosters');
  const [activeTab, setActiveTab] = useState('pending');
  const [rescueApps, setRescueApps] = useState([]);
  const [fosterApps, setFosterApps] = useState([]);

  // Donations state
  const [donations, setDonations] = useState([]);
  const [animalNameMap, setAnimalNameMap] = useState({});
  const [donationTypeFilter, setDonationTypeFilter] = useState('all');
  const [donationStatusFilter, setDonationStatusFilter] = useState('all');
  const [donationSearch, setDonationSearch] = useState('');

  // Support Messages state
  const [messages, setMessages] = useState([]);
  const [messageStatusFilter, setMessageStatusFilter] = useState('all');
  const [messageSearch, setMessageSearch] = useState('');

  // Feed Ads state
  const [ads, setAds] = useState([]);
  const [showAdForm, setShowAdForm] = useState(false);
  const [adForm, setAdForm] = useState({
    title: '',
    body: '',
    cta_text: 'Learn More',
    cta_url: '/directory',
    ad_type: 'mission',
    sponsor_name: '',
    image_url: ''
  });

  // Abuse Reports state
  const [abuseReports, setAbuseReports] = useState([]);

  // Admin Team state
  const [adminUsers, setAdminUsers] = useState([]);
  const [newAdminEmail, setNewAdminEmail] = useState('');

  // Waitlist state
  const [waitlist, setWaitlist] = useState([]);
  const [waitlistRoleFilter, setWaitlistRoleFilter] = useState('all');
  const [waitlistSearch, setWaitlistSearch] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  // Surveys state
  const [surveys, setSurveys] = useState([]);
  const [surveyRoleFilter, setSurveyRoleFilter] = useState('all');
  const [surveyOptInOnly, setSurveyOptInOnly] = useState(false);

  const appUrl =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? '/'
      : 'https://app.socalstrays.com';

  useEffect(() => {
    checkAdminAccess();
  }, []);

  const checkAdminAccess = async () => {
    setLoading(true);
    const { data: { session: currentSession } } = await supabase.auth.getSession();
    setSession(currentSession);

    if (!currentSession?.user?.email) {
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    const email = currentSession.user.email.toLowerCase();
    const { data: adminRow } = await supabase
      .from('admin_users')
      .select('id')
      .ilike('email', email)
      .maybeSingle();

    if (adminRow || email === 'asdempsey@gmail.com') {
      setIsAdmin(true);
      await fetchAllCmsData();
    } else {
      setIsAdmin(false);
      setLoading(false);
    }
  };

  const fetchAllCmsData = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);

    const [
      rescues,
      fosters,
      feedAds,
      reports,
      admins,
      signups,
      surveyRes,
      donationsRes,
      inquiriesRes
    ] = await Promise.all([
      supabase.from('rescue_partners').select('*').order('created_at', { ascending: false }),
      supabase.from('foster_applications').select('*').order('created_at', { ascending: false }),
      supabase.from('feed_ads').select('*').order('created_at', { ascending: false }),
      supabase.from('abuse_reports').select('*, animals(name, status)').order('created_at', { ascending: false }),
      supabase.from('admin_users').select('*').order('created_at', { ascending: true }),
      supabase.from('waitlist_signups').select('*').order('created_at', { ascending: false }),
      supabase.from('community_surveys').select('*').order('created_at', { ascending: false }),
      supabase.from('donations').select('*').order('created_at', { ascending: false }),
      supabase.from('support_inquiries').select('*').order('created_at', { ascending: false })
    ]);

    const errors = [];
    if (rescues.error) errors.push(`Rescues: ${rescues.error.message}`);
    if (fosters.error) errors.push(`Fosters: ${fosters.error.message}`);
    if (feedAds.error) errors.push(`Feed Ads: ${feedAds.error.message}`);
    if (reports.error) errors.push(`Reports: ${reports.error.message}`);
    if (signups.error) errors.push(`Waitlist: ${signups.error.message}`);
    if (surveyRes.error) errors.push(`Surveys: ${surveyRes.error.message}`);
    if (donationsRes.error) errors.push(`Donations: ${donationsRes.error.message}`);
    if (inquiriesRes.error) errors.push(`Support Messages: ${inquiriesRes.error.message}`);
    setFetchErrors(errors);

    if (rescues.data) setRescueApps(rescues.data);
    if (fosters.data) setFosterApps(fosters.data);
    if (feedAds.data) setAds(feedAds.data);
    if (reports.data) setAbuseReports(reports.data);
    if (admins.data) setAdminUsers(admins.data);
    if (signups.data) setWaitlist(signups.data);
    if (surveyRes.data) setSurveys(surveyRes.data);
    if (inquiriesRes.data) setMessages(inquiriesRes.data);

    if (donationsRes.data) {
      setDonations(donationsRes.data);

      const animalIds = Array.from(
        new Set(donationsRes.data.map(d => d.animal_id).filter(Boolean))
      );
      if (animalIds.length > 0) {
        const { data: animalsData } = await supabase
          .from('animals')
          .select('id, name')
          .in('id', animalIds);
        if (animalsData) {
          const map = animalsData.reduce((acc, a) => {
            acc[a.id] = a.name || 'Unnamed Animal';
            return acc;
          }, {});
          setAnimalNameMap(map);
        }
      } else {
        setAnimalNameMap({});
      }
    }

    setLoading(false);
    setRefreshing(false);
  };

  const handleGoogleSignIn = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.href }
    });
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setIsAdmin(false);
  };

  const handleCopyText = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      alert(text);
    }
  };

  // --- APPLICATIONS ---
  const handleRescueUpdate = async (id, newStatus) => {
    const { error } = await supabase
      .from('rescue_partners')
      .update({ status: newStatus, is_verified: newStatus === 'approved' })
      .eq('id', id);

    if (!error) {
      setRescueApps(rescueApps.map(app => app.id === id ? { ...app, status: newStatus, is_verified: newStatus === 'approved' } : app));
    }
  };

  const handleFosterUpdate = async (id, userId, newStatus) => {
    const { error: appError } = await supabase
      .from('foster_applications')
      .update({ status: newStatus })
      .eq('id', id);

    const { error: dirError } = await supabase
      .from('directory_profiles')
      .update({ is_approved: newStatus === 'approved' })
      .eq('user_id', userId);

    if (!appError && !dirError) {
      setFosterApps(fosterApps.map(app => app.id === id ? { ...app, status: newStatus } : app));
    } else {
      alert('Failed to update status.');
    }
  };

  // --- DONATIONS ---
  const rescueNameMap = rescueApps.reduce((acc, r) => {
    if (r.id) acc[r.id] = r.name;
    return acc;
  }, {});

  const succeededDonations = donations.filter(d => d.status === 'succeeded');
  const totalProcessedAmount = succeededDonations.reduce((sum, d) => sum + Number(d.total_charged || 0), 0);
  const totalPlatformDirect = succeededDonations
    .filter(d => d.donation_type === 'platform')
    .reduce((sum, d) => sum + Number(d.amount_to_platform_tip || 0), 0);
  const totalCheckoutTips = succeededDonations
    .filter(d => d.donation_type !== 'platform')
    .reduce((sum, d) => sum + Number(d.amount_to_platform_tip || 0), 0);
  const totalToRescues = succeededDonations.reduce((sum, d) => sum + Number(d.amount_to_rescue || 0), 0);

  const filteredDonations = donations.filter(d => {
    const matchesType = donationTypeFilter === 'all' || d.donation_type === donationTypeFilter;
    const matchesStatus = donationStatusFilter === 'all' || d.status === donationStatusFilter;
    const q = donationSearch.trim().toLowerCase();
    const rescueName = (rescueNameMap[d.rescue_partner_id] || '').toLowerCase();
    const animalName = (animalNameMap[d.animal_id] || '').toLowerCase();
    const matchesSearch =
      !q ||
      (d.stripe_payment_intent_id || '').toLowerCase().includes(q) ||
      (d.donation_type || '').toLowerCase().includes(q) ||
      (d.status || '').toLowerCase().includes(q) ||
      rescueName.includes(q) ||
      animalName.includes(q);
    return matchesType && matchesStatus && matchesSearch;
  });

  const handleExportDonationsCsv = () => {
    if (filteredDonations.length === 0) return;

    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Date',
      'Type',
      'Status',
      'Recipient',
      'Animal',
      'Amount to Rescue',
      'Amount to SoCalStrays / Tip',
      'Fee Coverage',
      'Total Charged',
      'Stripe PaymentIntent ID'
    ];
    const rows = filteredDonations.map(d => [
      escapeCsv(d.created_at ? new Date(d.created_at).toISOString() : ''),
      escapeCsv(d.donation_type || ''),
      escapeCsv(d.status || ''),
      escapeCsv(d.donation_type === 'platform' ? 'SoCalStrays' : (rescueNameMap[d.rescue_partner_id] || d.rescue_partner_id || '')),
      escapeCsv(d.animal_id ? (animalNameMap[d.animal_id] || d.animal_id) : ''),
      escapeCsv(Number(d.amount_to_rescue || 0).toFixed(2)),
      escapeCsv(Number(d.amount_to_platform_tip || 0).toFixed(2)),
      escapeCsv(Number(d.amount_fee_coverage || 0).toFixed(2)),
      escapeCsv(Number(d.total_charged || 0).toFixed(2)),
      escapeCsv(d.stripe_payment_intent_id || '')
    ]);

    const csvContent = [headers.map(escapeCsv).join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `socalstrays-donations-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // --- SUPPORT MESSAGES ---
  const newMessagesCount = messages.filter(m => m.status === 'new').length;

  const filteredMessages = messages.filter(m => {
    const matchesStatus = messageStatusFilter === 'all' || m.status === messageStatusFilter;
    const q = messageSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (m.name || '').toLowerCase().includes(q) ||
      (m.email || '').toLowerCase().includes(q) ||
      (m.topic || '').toLowerCase().includes(q) ||
      (m.message || '').toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const handleUpdateMessageStatus = async (id, nextStatus) => {
    const { error } = await supabase
      .from('support_inquiries')
      .update({ status: nextStatus })
      .eq('id', id);

    if (!error) {
      setMessages(messages.map(m => m.id === id ? { ...m, status: nextStatus } : m));
    } else {
      alert(`Failed to update status: ${error.message}`);
    }
  };

  const handleDeleteMessage = async (msg) => {
    if (!window.confirm(`Delete message from ${msg.name} (${msg.email})?`)) return;
    const { error } = await supabase.from('support_inquiries').delete().eq('id', msg.id);
    if (!error) {
      setMessages(messages.filter(m => m.id !== msg.id));
    } else {
      alert(`Failed to delete message: ${error.message}`);
    }
  };

  // --- FEED ADS ---
  const handleCreateAd = async (e) => {
    e.preventDefault();
    const { data, error } = await supabase
      .from('feed_ads')
      .insert([{
        title: adForm.title.trim(),
        body: adForm.body.trim(),
        cta_text: adForm.cta_text.trim() || 'Learn More',
        cta_url: adForm.cta_url.trim() || '/',
        ad_type: adForm.ad_type,
        sponsor_name: adForm.ad_type === 'sponsored' ? adForm.sponsor_name.trim() : null,
        image_url: adForm.image_url.trim() || null,
        is_active: true
      }])
      .select()
      .single();

    if (!error && data) {
      setAds([data, ...ads]);
      setAdForm({ title: '', body: '', cta_text: 'Learn More', cta_url: '/directory', ad_type: 'mission', sponsor_name: '', image_url: '' });
      setShowAdForm(false);
    } else {
      alert(`Error creating ad: ${error?.message || 'Unknown error'}`);
    }
  };

  const handleToggleAd = async (ad) => {
    const { error } = await supabase
      .from('feed_ads')
      .update({ is_active: !ad.is_active })
      .eq('id', ad.id);
    if (!error) {
      setAds(ads.map(item => item.id === ad.id ? { ...item, is_active: !ad.is_active } : item));
    }
  };

  const handleDeleteAd = async (id) => {
    if (!window.confirm('Delete this feed placement?')) return;
    const { error } = await supabase.from('feed_ads').delete().eq('id', id);
    if (!error) setAds(ads.filter(item => item.id !== id));
  };

  // --- ADMIN TEAM ---
  const handleAddAdmin = async (e) => {
    e.preventDefault();
    const cleanEmail = newAdminEmail.trim().toLowerCase();
    if (!cleanEmail) return;
    const { data, error } = await supabase
      .from('admin_users')
      .insert([{ email: cleanEmail, role: 'partner', added_by: session?.user?.email }])
      .select()
      .single();

    if (!error && data) {
      setAdminUsers([...adminUsers, data]);
      setNewAdminEmail('');
    } else {
      alert(`Could not add admin: ${error?.message || 'Email may already exist.'}`);
    }
  };

  const handleRemoveAdmin = async (adminRow) => {
    if (adminRow.email.toLowerCase() === 'asdempsey@gmail.com') {
      return alert('Owner account cannot be removed.');
    }
    if (!window.confirm(`Revoke admin access for ${adminRow.email}?`)) return;
    const { error } = await supabase.from('admin_users').delete().eq('id', adminRow.id);
    if (!error) setAdminUsers(adminUsers.filter(a => a.id !== adminRow.id));
  };

  // --- WAITLIST ---
  const filteredWaitlist = waitlist.filter(entry => {
    const matchesRole = waitlistRoleFilter === 'all' || entry.role === waitlistRoleFilter;
    const q = waitlistSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (entry.email || '').toLowerCase().includes(q) ||
      (entry.role || '').toLowerCase().includes(q);
    return matchesRole && matchesSearch;
  });

  const handleDeleteWaitlistEntry = async (entry) => {
    if (!window.confirm(`Remove ${entry.email} from the waitlist?`)) return;
    const { error } = await supabase.from('waitlist_signups').delete().eq('id', entry.id);
    if (!error) {
      setWaitlist(waitlist.filter(item => item.id !== entry.id));
    } else {
      alert(`Failed to remove signup: ${error.message}`);
    }
  };

  const handleExportWaitlistCsv = () => {
    if (filteredWaitlist.length === 0) return;

    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = ['Email', 'Role', 'Signed Up At'];
    const rows = filteredWaitlist.map(entry => [
      escapeCsv(entry.email),
      escapeCsv(entry.role || 'Neighbor / Supporter'),
      escapeCsv(entry.created_at ? new Date(entry.created_at).toISOString() : '')
    ]);

    const csvContent = [headers.map(escapeCsv).join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `socalstrays-waitlist-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // --- SURVEYS ---
  const filteredSurveys = surveys.filter((entry) => {
    const matchesRole =
      surveyRoleFilter === 'all' || (entry.roles || []).includes(surveyRoleFilter);
    const matchesOptIn = !surveyOptInOnly || entry.wants_updates;
    return matchesRole && matchesOptIn;
  });

  const surveyOptInCount = surveys.filter((s) => s.wants_updates).length;

  const topChallenges = Object.entries(
    filteredSurveys.reduce((acc, s) => {
      (s.challenges || []).forEach((c) => {
        acc[c] = (acc[c] || 0) + 1;
      });
      return acc;
    }, {})
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  const handleDeleteSurvey = async (id) => {
    if (!window.confirm('Delete this survey response?')) return;
    const { error } = await supabase.from('community_surveys').delete().eq('id', id);
    if (!error) {
      setSurveys(surveys.filter((item) => item.id !== id));
    } else {
      alert(`Failed to delete survey: ${error.message}`);
    }
  };

  const handleExportSurveysCsv = () => {
    if (filteredSurveys.length === 0) return;

    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Roles',
      'Challenges',
      'Open Feedback',
      'Early Access Opt-In',
      'Email',
      'Phone',
      'Social Handle',
      'Submitted At',
    ];
    const rows = filteredSurveys.map((s) => [
      escapeCsv((s.roles || []).join('; ')),
      escapeCsv((s.challenges || []).join('; ')),
      escapeCsv(s.open_feedback || ''),
      escapeCsv(s.wants_updates ? 'Yes' : 'No'),
      escapeCsv(s.email || ''),
      escapeCsv(s.phone || ''),
      escapeCsv(s.social_handle || ''),
      escapeCsv(s.created_at ? new Date(s.created_at).toISOString() : ''),
    ]);

    const csvContent = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `socalstrays-surveys-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-socal-sand flex items-center justify-center p-8 font-bold text-slate-500">
        Loading SoCalStrays CMS...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-socal-sand flex items-center justify-center p-6">
        <div className="bg-white max-w-sm w-full rounded-2xl border border-socal-sand-border p-8 text-center shadow-lg">
          <div className="w-12 h-12 rounded-2xl bg-socal-ink text-socal-orange flex items-center justify-center mx-auto mb-4">
            <ShieldCheck size={26} />
          </div>
          <h1 className="text-xl font-black text-socal-ink mb-2">SoCalStrays Admin</h1>
          <p className="text-xs text-slate-500 mb-6">Authorized administrators only. Sign in with your approved account.</p>
          <button
            onClick={handleGoogleSignIn}
            className="w-full bg-socal-ink hover:bg-socal-plum text-white font-bold py-3 rounded-xl text-sm transition-colors"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-socal-sand flex items-center justify-center p-6">
        <div className="p-8 text-center max-w-sm w-full bg-white rounded-2xl border border-socal-sand-border shadow-sm">
          <AlertTriangle size={32} className="mx-auto text-rose-500 mb-3" />
          <h2 className="text-xl font-bold text-socal-ink mb-2">Access Restricted</h2>
          <p className="text-slate-600 text-sm mb-5">
            <strong>{session.user.email}</strong> does not have administrator privileges.
          </p>
          <button onClick={handleSignOut} className="text-xs font-bold text-rose-600 hover:underline">
            Sign out
          </button>
        </div>
      </div>
    );
  }

  const currentApps = portalView === 'rescues' ? rescueApps : fosterApps;
  const filteredApps = currentApps.filter(app => app.status === activeTab);
  const waitlistRoles = ['all', ...Array.from(new Set(waitlist.map(w => w.role).filter(Boolean)))];
  const pendingCount =
    fosterApps.filter(a => a.status === 'pending').length +
    rescueApps.filter(a => a.status === 'pending').length;

  const navItems = [
    { id: 'applications', label: 'Approval Queues', icon: Building, badge: pendingCount },
    { id: 'donations', label: 'Donations', icon: DollarSign, badge: succeededDonations.length },
    { id: 'messages', label: 'Support Messages', icon: MessageSquare, badge: newMessagesCount },
    { id: 'waitlist', label: 'Early Access Waitlist', icon: Mail, badge: waitlist.length },
    { id: 'surveys', label: 'Community Surveys', icon: ClipboardList, badge: surveys.length },
    { id: 'ads', label: 'Feed Ads & CTAs', icon: Megaphone, badge: ads.filter(a => a.is_active).length },
    { id: 'reports', label: 'Abuse Reports', icon: ShieldAlert, badge: abuseReports.length },
    { id: 'team', label: 'Admin Team', icon: Users, badge: adminUsers.length }
  ];

  const activeNav = navItems.find(n => n.id === section);

  return (
    <div className="min-h-screen bg-socal-sand text-socal-ink font-sans flex flex-col lg:flex-row">
      {/* ================= DESKTOP SIDEBAR ================= */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-socal-ink text-white shadow-xl z-30">
        <div className="p-6 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-socal-orange/15 text-socal-orange flex items-center justify-center">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h1 className="text-base font-black tracking-tight leading-tight">SoCalStrays CMS</h1>
              <p className="text-[11px] text-slate-400 truncate max-w-[155px]">{session.user.email}</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map(({ id, label, icon: Icon, badge }) => {
            const active = section === id;
            return (
              <button
                key={id}
                onClick={() => setSection(id)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all ${
                  active
                    ? 'bg-socal-orange text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon size={16} className="shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                <span
                  className={`text-[11px] font-black px-2 py-0.5 rounded-full shrink-0 ${
                    active ? 'bg-white/20 text-white' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {badge}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <a
            href={appUrl}
            className="w-full flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold py-2.5 px-3 rounded-xl transition-colors"
          >
            <ExternalLink size={14} /> Open SoCalStrays App
          </a>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 text-slate-300 hover:text-white hover:bg-white/10 text-xs font-bold py-2 px-3 rounded-xl transition-colors"
          >
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </aside>

      {/* ================= MOBILE / TABLET HEADER ================= */}
      <header className="lg:hidden bg-socal-ink text-white sticky top-0 z-30 shadow-md">
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="text-socal-orange shrink-0" size={20} />
            <div className="min-w-0">
              <h1 className="text-sm font-black tracking-tight truncate">SoCalStrays CMS</h1>
              <p className="text-[10px] text-slate-400 truncate">{session.user.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={appUrl}
              className="text-xs font-bold bg-socal-orange hover:bg-socal-orange-dark px-2.5 py-1.5 rounded-lg flex items-center gap-1"
            >
              <ExternalLink size={13} /> App
            </a>
            <button
              onClick={handleSignOut}
              className="text-xs font-bold bg-white/10 hover:bg-white/20 p-1.5 rounded-lg"
              title="Sign Out"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>

        <div className="px-3 pb-3 flex gap-1.5 overflow-x-auto scrollbar-hide">
          {navItems.map(({ id, label, icon: Icon, badge }) => (
            <button
              key={id}
              onClick={() => setSection(id)}
              className={`whitespace-nowrap px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shrink-0 ${
                section === id ? 'bg-socal-orange text-white shadow-sm' : 'bg-white/10 text-slate-300'
              }`}
            >
              <Icon size={13} /> {label} ({badge})
            </button>
          ))}
        </div>
      </header>

      {/* ================= MAIN WORKSPACE ================= */}
      <div className="flex-1 lg:pl-64 min-w-0">
        {/* Top Utility Bar */}
        <div className="bg-white border-b border-socal-sand-border px-5 lg:px-8 py-4 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div>
            <h2 className="text-lg lg:text-xl font-black text-socal-ink tracking-tight">
              {activeNav?.label}
            </h2>
          </div>
          <button
            onClick={() => fetchAllCmsData(true)}
            disabled={refreshing}
            className="text-xs font-bold bg-socal-sand hover:bg-socal-sand-border text-socal-ink px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            {refreshing ? 'Refreshing...' : 'Refresh Data'}
          </button>
        </div>

        <main className="p-5 lg:p-8 max-w-6xl mx-auto space-y-6">
          {fetchErrors.length > 0 && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-rose-800 space-y-1">
              <p className="font-black uppercase tracking-wider flex items-center gap-1.5">
                <AlertTriangle size={14} /> Database Permission Notice
              </p>
              {fetchErrors.map((err, i) => (
                <p key={i}>{err}</p>
              ))}
            </div>
          )}

          {/* ================= SECTION 1: APPLICATIONS ================= */}
          {section === 'applications' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="flex gap-2 flex-1">
                  <button
                    onClick={() => setPortalView('fosters')}
                    className={`flex-1 py-2.5 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                      portalView === 'fosters' ? 'bg-socal-plum text-white shadow-sm' : 'bg-white border border-socal-sand-border text-slate-600'
                    }`}
                  >
                    <Heart size={16} /> Foster Queues ({fosterApps.length})
                  </button>
                  <button
                    onClick={() => setPortalView('rescues')}
                    className={`flex-1 py-2.5 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                      portalView === 'rescues' ? 'bg-socal-plum text-white shadow-sm' : 'bg-white border border-socal-sand-border text-slate-600'
                    }`}
                  >
                    <Building size={16} /> Rescue Queues ({rescueApps.length})
                  </button>
                </div>

                <div className="flex bg-white border border-socal-sand-border rounded-xl p-1 gap-1 sm:w-80">
                  {['pending', 'approved', 'rejected'].map(status => (
                    <button
                      key={status}
                      onClick={() => setActiveTab(status)}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-lg capitalize transition-all ${
                        activeTab === status ? 'bg-socal-ink text-white shadow-sm' : 'text-slate-500 hover:text-socal-ink'
                      }`}
                    >
                      {status} ({currentApps.filter(a => a.status === status).length})
                    </button>
                  ))}
                </div>
              </div>

              {filteredApps.length === 0 ? (
                <div className="bg-white p-10 rounded-2xl text-center border border-socal-sand-border shadow-sm">
                  <p className="text-slate-500 font-bold text-sm">No {activeTab} {portalView} found.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {filteredApps.map((app) => (
                    <div key={app.id} className="bg-white rounded-2xl border border-socal-sand-border shadow-sm overflow-hidden flex flex-col">
                      <div className="p-4 border-b border-socal-sand-border bg-socal-sand/40 flex justify-between items-start">
                        <div>
                          <h3 className="text-base font-black text-socal-ink flex items-center gap-2">
                            {portalView === 'rescues' ? <Building size={16} className="text-socal-plum" /> : <Heart size={16} className="text-socal-orange" />}
                            {app.name || app.full_name}
                          </h3>
                          <p className="text-xs font-medium text-slate-500 mt-0.5">
                            Applied: {new Date(app.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${
                          app.status === 'pending' ? 'bg-amber-100 text-amber-800' :
                          app.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {app.status}
                        </span>
                      </div>

                      <div className="p-4 space-y-3 flex-1">
                        {portalView === 'rescues' ? (
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <span className="block text-[10px] font-bold text-slate-400 uppercase mb-1">EIN</span>
                              <p className="text-sm font-mono bg-socal-sand px-2 py-1 rounded inline-block">{app.ein || 'None'}</p>
                            </div>
                            <div>
                              <span className="block text-[10px] font-bold text-slate-400 uppercase mb-1">References</span>
                              <p className="text-sm text-slate-700">{app.reference_info || 'None provided'}</p>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-4 border-b border-socal-sand-border/60 pb-3">
                              <div>
                                <span className="block text-[10px] font-bold text-slate-400 uppercase mb-1 flex items-center gap-1"><Home size={12} /> Environment</span>
                                <p className="text-sm text-slate-700">{app.dwelling_type} ({app.rent_or_own})</p>
                                {app.rent_or_own === 'Rent' && (
                                  <p className={`text-xs font-bold mt-1 ${app.landlord_permission ? 'text-emerald-600' : 'text-rose-600'}`}>
                                    {app.landlord_permission ? 'Landlord Approved' : 'No Landlord Proof'}
                                  </p>
                                )}
                              </div>
                              <div>
                                <span className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Yard Security</span>
                                <p className="text-sm text-slate-700">{app.fenced_yard ? `Fenced: ${app.fence_details}` : 'No Fence'}</p>
                              </div>
                            </div>
                            <div>
                              <span className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Experience & Pets</span>
                              <p className="text-sm text-slate-700 bg-socal-sand/50 p-2 rounded border border-socal-sand-border">{app.current_pets || 'No current pets listed.'}</p>
                            </div>
                          </div>
                        )}
                      </div>

                      {activeTab === 'pending' && (
                        <div className="p-3 bg-socal-sand/40 border-t border-socal-sand-border flex gap-2">
                          <button
                            onClick={() => portalView === 'rescues' ? handleRescueUpdate(app.id, 'approved') : handleFosterUpdate(app.id, app.user_id, 'approved')}
                            className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 rounded-lg text-sm flex items-center justify-center gap-1.5"
                          >
                            <Check size={16} /> Approve
                          </button>
                          <button
                            onClick={() => portalView === 'rescues' ? handleRescueUpdate(app.id, 'rejected') : handleFosterUpdate(app.id, app.user_id, 'rejected')}
                            className="flex-1 bg-white hover:bg-rose-50 border border-socal-sand-border text-rose-600 font-bold py-2 rounded-lg text-sm flex items-center justify-center gap-1.5"
                          >
                            <X size={16} /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================= SECTION 2: DONATIONS ================= */}
          {section === 'donations' && (
            <div className="space-y-4">
              {/* Summary Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-socal-sand-border shadow-sm">
                  <span className="block text-[11px] font-bold text-slate-400 uppercase">Total Charged (Succeeded)</span>
                  <span className="text-2xl font-black text-socal-ink mt-1 block">{formatCurrency(totalProcessedAmount)}</span>
                  <span className="text-[11px] text-slate-500">{succeededDonations.length} completed payment{succeededDonations.length === 1 ? '' : 's'}</span>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-socal-sand-border shadow-sm">
                  <span className="block text-[11px] font-bold text-slate-400 uppercase">SoCalStrays Direct + Tips</span>
                  <span className="text-2xl font-black text-socal-plum mt-1 block">{formatCurrency(totalPlatformDirect + totalCheckoutTips)}</span>
                  <span className="text-[11px] text-slate-500">
                    Direct: {formatCurrency(totalPlatformDirect)} · Tips: {formatCurrency(totalCheckoutTips)}
                  </span>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-socal-sand-border shadow-sm">
                  <span className="block text-[11px] font-bold text-slate-400 uppercase">Direct to Verified Rescues</span>
                  <span className="text-2xl font-black text-emerald-600 mt-1 block">{formatCurrency(totalToRescues)}</span>
                  <span className="text-[11px] text-slate-500">Animal &amp; Rescue Care Funds</span>
                </div>
                <div className="flex items-stretch">
                  <button
                    onClick={handleExportDonationsCsv}
                    disabled={filteredDonations.length === 0}
                    className="w-full bg-socal-ink hover:bg-socal-plum disabled:opacity-40 text-white font-bold text-sm py-3 px-4 rounded-2xl flex items-center justify-center gap-2 shadow-sm transition-colors"
                  >
                    <Download size={16} /> Export CSV ({filteredDonations.length})
                  </button>
                </div>
              </div>

              {/* Filters */}
              <div className="bg-white p-3.5 rounded-2xl border border-socal-sand-border shadow-sm flex flex-col md:flex-row gap-3 md:items-center justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'all', label: 'All Types' },
                    { id: 'platform', label: 'SoCalStrays Direct' },
                    { id: 'animal', label: 'Animal Fund' },
                    { id: 'rescue', label: 'Rescue Gift' }
                  ].map(item => (
                    <button
                      key={item.id}
                      onClick={() => setDonationTypeFilter(item.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        donationTypeFilter === item.id
                          ? 'bg-socal-ink text-white'
                          : 'bg-socal-sand text-slate-600 hover:text-socal-ink'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={donationSearch}
                      onChange={e => setDonationSearch(e.target.value)}
                      placeholder="Search rescue, animal, or pi_..."
                      className="w-full sm:w-56 bg-socal-sand/60 border border-socal-sand-border pl-8 pr-3 py-1.5 rounded-lg text-xs outline-none focus:ring-2 focus:ring-socal-plum"
                    />
                  </div>
                  <select
                    value={donationStatusFilter}
                    onChange={e => setDonationStatusFilter(e.target.value)}
                    aria-label="Filter donations by status"
                    className="bg-socal-sand/60 border border-socal-sand-border px-3 py-1.5 rounded-lg text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-socal-plum"
                  >
                    <option value="all">All Statuses</option>
                    <option value="succeeded">Succeeded</option>
                    <option value="pending">Pending</option>
                    <option value="refunded">Refunded</option>
                    <option value="disputed">Disputed</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
              </div>

              {/* Table */}
              {filteredDonations.length === 0 ? (
                <div className="bg-white p-10 rounded-2xl text-center border border-socal-sand-border shadow-sm">
                  <DollarSign size={26} className="mx-auto text-slate-300 mb-2" />
                  <p className="text-slate-500 font-bold text-sm">No donations match your current filters.</p>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-socal-sand-border shadow-sm overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-socal-sand-border bg-socal-sand/40 text-[11px] font-black uppercase text-slate-500">
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4">Type &amp; Recipient</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Breakdown</th>
                        <th className="py-3 px-4">Total</th>
                        <th className="py-3 px-4 text-right">Stripe ID</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-socal-sand-border text-sm">
                      {filteredDonations.map(d => {
                        const isPlatform = d.donation_type === 'platform';
                        const rescueLabel = rescueNameMap[d.rescue_partner_id] || 'Verified Rescue';
                        const animalLabel = d.animal_id ? (animalNameMap[d.animal_id] || 'Animal') : null;
                        const statusStyle =
                          d.status === 'succeeded'
                            ? 'bg-emerald-100 text-emerald-800'
                            : d.status === 'pending'
                            ? 'bg-amber-100 text-amber-800'
                            : d.status === 'refunded'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-rose-100 text-rose-800';
                        const piKey = `pi-${d.id}`;

                        return (
                          <tr key={d.id} className="hover:bg-socal-sand/30 transition-colors">
                            <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                              {d.created_at ? new Date(d.created_at).toLocaleString() : '—'}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-block text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full mb-1 ${
                                  isPlatform
                                    ? 'bg-socal-plum-light text-socal-plum'
                                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                }`}
                              >
                                {isPlatform
                                  ? 'SoCalStrays Direct'
                                  : d.donation_type === 'animal'
                                  ? 'Animal Care Fund'
                                  : 'Rescue Gift'}
                              </span>
                              <p className="text-xs font-bold text-socal-ink">
                                {isPlatform ? 'SoCalStrays Platform' : rescueLabel}
                              </p>
                              {animalLabel && (
                                <p className="text-[11px] text-slate-500">Animal: {animalLabel}</p>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <span className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full ${statusStyle}`}>
                                {d.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 space-y-0.5 whitespace-nowrap">
                              {!isPlatform && (
                                <div>Rescue: <strong className="text-socal-ink">{formatCurrency(d.amount_to_rescue)}</strong></div>
                              )}
                              <div>
                                {isPlatform ? 'Platform:' : 'Tip:'}{' '}
                                <strong className="text-socal-plum">{formatCurrency(d.amount_to_platform_tip)}</strong>
                              </div>
                              {Number(d.amount_fee_coverage || 0) > 0 && (
                                <div className="text-[11px] text-slate-400">
                                  Fee Cover: {formatCurrency(d.amount_fee_coverage)}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 font-black text-socal-ink whitespace-nowrap">
                              {formatCurrency(d.total_charged)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {d.stripe_payment_intent_id ? (
                                <button
                                  onClick={() => handleCopyText(d.stripe_payment_intent_id, piKey)}
                                  title={d.stripe_payment_intent_id}
                                  className="inline-flex items-center gap-1 bg-socal-sand hover:bg-socal-sand-border px-2.5 py-1 rounded-lg text-[11px] font-mono text-slate-600"
                                >
                                  {copiedId === piKey ? (
                                    <>
                                      <Check size={12} className="text-emerald-600" /> Copied
                                    </>
                                  ) : (
                                    <>
                                      {d.stripe_payment_intent_id.slice(0, 14)}… <Copy size={11} />
                                    </>
                                  )}
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ================= SECTION 3: SUPPORT MESSAGES ================= */}
          {section === 'messages' && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-2xl border border-socal-sand-border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-black text-socal-ink text-base">
                    Support &amp; Get Involved Messages ({filteredMessages.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Questions, volunteer offers, and rescue partnership inquiries submitted from /support.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs font-bold">
                  <span className="bg-socal-orange-light text-socal-orange-dark px-2.5 py-1 rounded-full">
                    {newMessagesCount} New
                  </span>
                  <span className="bg-socal-sand text-slate-600 px-2.5 py-1 rounded-full">
                    {messages.length} Total
                  </span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search size={15} className="absolute left-3 top-3 text-slate-400" />
                  <input
                    type="text"
                    value={messageSearch}
                    onChange={e => setMessageSearch(e.target.value)}
                    placeholder="Search sender, email, topic, or message..."
                    className="w-full bg-white border border-socal-sand-border pl-9 pr-3 py-2.5 rounded-xl text-sm outline-none focus:ring-2 focus:ring-socal-plum"
                  />
                </div>
                <div className="flex bg-white border border-socal-sand-border rounded-xl p-1 gap-1">
                  {['all', 'new', 'reviewed', 'replied'].map(st => (
                    <button
                      key={st}
                      onClick={() => setMessageStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors ${
                        messageStatusFilter === st
                          ? 'bg-socal-ink text-white shadow-sm'
                          : 'text-slate-500 hover:text-socal-ink'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {filteredMessages.length === 0 ? (
                <div className="bg-white p-10 rounded-2xl text-center border border-socal-sand-border shadow-sm">
                  <MessageSquare size={26} className="mx-auto text-slate-300 mb-2" />
                  <p className="text-slate-500 font-bold text-sm">No support messages match your filter.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {filteredMessages.map(msg => {
                    const copyKey = `msg-${msg.id}`;
                    const mailtoHref = `mailto:${encodeURIComponent(msg.email)}?subject=${encodeURIComponent(
                      `Re: ${msg.topic || 'SoCalStrays Inquiry'}`
                    )}`;

                    return (
                      <div
                        key={msg.id}
                        className={`bg-white rounded-2xl border shadow-sm p-5 flex flex-col gap-3 ${
                          msg.status === 'new' ? 'border-socal-orange/50 ring-1 ring-socal-orange/20' : 'border-socal-sand-border'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-socal-plum-light text-socal-plum">
                                {msg.topic || 'General Inquiry'}
                              </span>
                              <span
                                className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full ${
                                  msg.status === 'new'
                                    ? 'bg-amber-100 text-amber-800'
                                    : msg.status === 'replied'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {msg.status}
                              </span>
                            </div>
                            <h4 className="font-black text-socal-ink text-sm truncate">{msg.name}</h4>
                            <p className="text-xs text-slate-500 truncate">{msg.email}</p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[11px] text-slate-400">
                              {msg.created_at ? new Date(msg.created_at).toLocaleDateString() : ''}
                            </span>
                            <button
                              onClick={() => handleDeleteMessage(msg)}
                              title="Delete message"
                              className="p-1.5 bg-rose-50 hover:bg-rose-100 rounded-lg text-rose-600"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        <p className="text-sm text-socal-ink bg-socal-sand/50 p-3.5 rounded-xl border border-socal-sand-border whitespace-pre-wrap flex-1">
                          {msg.message}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-socal-sand-border/60">
                          <div className="flex items-center gap-1.5">
                            <a
                              href={mailtoHref}
                              className="inline-flex items-center gap-1 bg-socal-ink hover:bg-socal-plum text-white text-xs font-bold px-3 py-1.5 rounded-lg transition-colors"
                            >
                              <Mail size={13} /> Reply
                            </a>
                            <button
                              onClick={() => handleCopyText(msg.email, copyKey)}
                              className="inline-flex items-center gap-1 bg-socal-sand hover:bg-socal-sand-border text-socal-ink text-xs font-bold px-2.5 py-1.5 rounded-lg transition-colors"
                            >
                              {copiedId === copyKey ? (
                                <>
                                  <Check size={13} className="text-emerald-600" /> Copied
                                </>
                              ) : (
                                <>
                                  <Copy size={13} /> Email
                                </>
                              )}
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            {['new', 'reviewed', 'replied'].map(st => (
                              <button
                                key={st}
                                onClick={() => handleUpdateMessageStatus(msg.id, st)}
                                className={`text-[11px] font-bold px-2.5 py-1 rounded-lg capitalize transition-colors ${
                                  msg.status === st
                                    ? 'bg-socal-orange text-white'
                                    : 'bg-socal-sand text-slate-600 hover:bg-socal-sand-border'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ================= SECTION 4: WAITLIST ================= */}
          {section === 'waitlist' && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-2xl border border-socal-sand-border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-black text-socal-ink text-base">Launch Waitlist ({filteredWaitlist.length})</h3>
                  <p className="text-xs text-slate-500">Emails captured from the landing page for early access &amp; rollout notifications.</p>
                </div>
                <button
                  onClick={handleExportWaitlistCsv}
                  disabled={filteredWaitlist.length === 0}
                  className="bg-socal-ink hover:bg-socal-plum disabled:opacity-40 text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-colors shrink-0"
                >
                  <Download size={14} /> Export CSV
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search size={15} className="absolute left-3 top-3 text-slate-400" />
                  <input
                    type="text"
                    value={waitlistSearch}
                    onChange={e => setWaitlistSearch(e.target.value)}
                    placeholder="Search by email or role..."
                    className="w-full bg-white border border-socal-sand-border pl-9 pr-3 py-2.5 rounded-xl text-sm outline-none focus:ring-2 focus:ring-socal-orange"
                  />
                </div>
                <select
                  value={waitlistRoleFilter}
                  onChange={e => setWaitlistRoleFilter(e.target.value)}
                  aria-label="Filter waitlist by role"
                  className="bg-white border border-socal-sand-border px-3 py-2.5 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-socal-orange"
                >
                  {waitlistRoles.map(role => (
                    <option key={role} value={role}>
                      {role === 'all' ? 'All Roles' : role}
                    </option>
                  ))}
                </select>
              </div>

              {filteredWaitlist.length === 0 ? (
                <div className="bg-white p-10 rounded-2xl text-center border border-socal-sand-border shadow-sm">
                  <Mail size={24} className="mx-auto text-slate-300 mb-2" />
                  <p className="text-slate-500 font-bold text-sm">No waitlist signups match your filter.</p>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-socal-sand-border shadow-sm overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-socal-sand-border bg-socal-sand/40 text-[11px] font-black uppercase text-slate-500">
                        <th className="py-3 px-4">Email</th>
                        <th className="py-3 px-4">Role</th>
                        <th className="py-3 px-4">Signed Up</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-socal-sand-border text-sm">
                      {filteredWaitlist.map(entry => (
                        <tr key={entry.id} className="hover:bg-socal-sand/30 transition-colors">
                          <td className="py-3 px-4 font-bold text-socal-ink">{entry.email}</td>
                          <td className="py-3 px-4">
                            <span className="text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full bg-socal-orange-light text-socal-orange-dark">
                              {entry.role || 'Neighbor / Supporter'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                            {entry.created_at ? new Date(entry.created_at).toLocaleString() : ''}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleCopyText(entry.email, entry.id)}
                                title="Copy email"
                                className="px-2.5 py-1.5 bg-socal-sand hover:bg-socal-sand-border rounded-lg text-xs font-bold text-socal-ink flex items-center gap-1"
                              >
                                {copiedId === entry.id ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                                {copiedId === entry.id ? 'Copied' : 'Copy'}
                              </button>
                              <button
                                onClick={() => handleDeleteWaitlistEntry(entry)}
                                title="Delete signup"
                                className="p-2 bg-rose-50 hover:bg-rose-100 rounded-lg text-rose-600"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* ================= SECTION 5: COMMUNITY SURVEYS ================= */}
          {section === 'surveys' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white p-4 rounded-2xl border border-socal-sand-border shadow-sm">
                  <span className="block text-[11px] font-bold text-slate-400 uppercase">Total Responses</span>
                  <span className="text-3xl font-black text-socal-ink">{surveys.length}</span>
                </div>
                <div className="bg-white p-4 rounded-2xl border border-socal-sand-border shadow-sm">
                  <span className="block text-[11px] font-bold text-slate-400 uppercase">Early Access Opt-Ins</span>
                  <span className="text-3xl font-black text-socal-orange">{surveyOptInCount}</span>
                </div>
                <div className="flex items-stretch">
                  <button
                    onClick={handleExportSurveysCsv}
                    disabled={filteredSurveys.length === 0}
                    className="w-full bg-socal-ink hover:bg-socal-plum disabled:opacity-40 text-white font-bold text-sm py-3 px-4 rounded-2xl flex items-center justify-center gap-2 shadow-sm transition-colors"
                  >
                    <Download size={16} /> Export CSV ({filteredSurveys.length})
                  </button>
                </div>
              </div>

              {topChallenges.length > 0 && (
                <div className="bg-white p-5 rounded-2xl border border-socal-sand-border shadow-sm space-y-2.5">
                  <h3 className="text-xs font-black text-socal-ink uppercase tracking-wider">Top Reported Challenges</h3>
                  <div className="space-y-2">
                    {topChallenges.map(([challenge, count]) => (
                      <div key={challenge} className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-slate-700">{challenge}</span>
                        <span className="bg-socal-plum-light text-socal-plum font-black text-xs px-2.5 py-0.5 rounded-full shrink-0">
                          {count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white p-3.5 rounded-2xl border border-socal-sand-border shadow-sm flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {['all', 'foster', 'rescue', 'volunteer', 'advocate', 'spotter', 'other'].map((role) => (
                    <button
                      key={role}
                      onClick={() => setSurveyRoleFilter(role)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors ${
                        surveyRoleFilter === role
                          ? 'bg-socal-ink text-white'
                          : 'bg-socal-sand text-slate-600 hover:text-socal-ink'
                      }`}
                    >
                      {role}
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-xs font-bold text-socal-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={surveyOptInOnly}
                    onChange={(e) => setSurveyOptInOnly(e.target.checked)}
                    className="h-4 w-4 accent-socal-orange rounded"
                  />
                  Opted-in for Early Access only
                </label>
              </div>

              {filteredSurveys.length === 0 ? (
                <div className="bg-white p-10 rounded-2xl text-center border border-socal-sand-border shadow-sm">
                  <ClipboardList size={28} className="mx-auto text-slate-300 mb-2" />
                  <p className="text-slate-500 font-bold text-sm">No survey responses match these filters.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {filteredSurveys.map((entry) => (
                    <div key={entry.id} className="bg-white rounded-2xl border border-socal-sand-border shadow-sm p-5 space-y-3 flex flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {(entry.roles || []).map((role) => (
                            <span
                              key={role}
                              className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-socal-orange-light text-socal-orange-dark"
                            >
                              {role}
                            </span>
                          ))}
                          {entry.wants_updates && (
                            <span className="text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                              Early Access Opt-In
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs text-slate-400">
                            {entry.created_at ? new Date(entry.created_at).toLocaleDateString() : ''}
                          </span>
                          <button
                            onClick={() => handleDeleteSurvey(entry.id)}
                            title="Delete response"
                            className="p-1.5 bg-rose-50 hover:bg-rose-100 rounded-lg text-rose-600"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>

                      {entry.challenges?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {entry.challenges.map((c) => (
                            <span key={c} className="text-xs bg-socal-sand text-slate-700 px-2.5 py-1 rounded-md border border-socal-sand-border">
                              {c}
                            </span>
                          ))}
                        </div>
                      )}

                      {entry.open_feedback && (
                        <p className="text-sm text-socal-ink bg-socal-sand/50 p-3.5 rounded-xl border border-socal-sand-border whitespace-pre-wrap flex-1">
                          {entry.open_feedback}
                        </p>
                      )}

                      {entry.wants_updates && (entry.email || entry.phone || entry.social_handle) && (
                        <div className="flex flex-wrap gap-x-4 gap-y-1 pt-2 text-xs font-semibold text-socal-plum border-t border-socal-sand-border/60">
                          {entry.email && <span>Email: {entry.email}</span>}
                          {entry.phone && <span>Phone: {entry.phone}</span>}
                          {entry.social_handle && <span>Social: {entry.social_handle}</span>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================= SECTION 6: FEED ADS & CTAS ================= */}
          {section === 'ads' && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="font-black text-socal-ink text-base">Feed Placements &amp; Sponsored Ads</h3>
                  <p className="text-xs text-slate-500">Rotated organically into the feed every 5 posts.</p>
                </div>
                <button
                  onClick={() => setShowAdForm(!showAdForm)}
                  className="bg-socal-orange hover:bg-socal-orange-dark text-white font-bold text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow-sm"
                >
                  <Plus size={15} /> New Placement
                </button>
              </div>

              {showAdForm && (
                <form onSubmit={handleCreateAd} className="bg-white p-5 rounded-2xl border border-socal-sand-border shadow-sm space-y-3 max-w-2xl">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Type</label>
                      <select
                        value={adForm.ad_type}
                        onChange={e => setAdForm({ ...adForm, ad_type: e.target.value })}
                        className="w-full bg-socal-sand/60 border border-socal-sand-border p-2.5 rounded-lg text-sm"
                      >
                        <option value="mission">Mission CTA (Foster / Volunteer)</option>
                        <option value="sponsored">Sponsored Ad</option>
                      </select>
                    </div>
                    {adForm.ad_type === 'sponsored' && (
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Sponsor Name</label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. SoCal Pet Supply"
                          value={adForm.sponsor_name}
                          onChange={e => setAdForm({ ...adForm, sponsor_name: e.target.value })}
                          className="w-full bg-socal-sand/60 border border-socal-sand-border p-2.5 rounded-lg text-sm"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Headline</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Open your home. Save a life."
                      value={adForm.title}
                      onChange={e => setAdForm({ ...adForm, title: e.target.value })}
                      className="w-full bg-socal-sand/60 border border-socal-sand-border p-2.5 rounded-lg text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Body Copy</label>
                    <textarea
                      required
                      rows={2}
                      placeholder="Short, mission-aligned message..."
                      value={adForm.body}
                      onChange={e => setAdForm({ ...adForm, body: e.target.value })}
                      className="w-full bg-socal-sand/60 border border-socal-sand-border p-2.5 rounded-lg text-sm resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Button Text</label>
                      <input
                        type="text"
                        required
                        value={adForm.cta_text}
                        onChange={e => setAdForm({ ...adForm, cta_text: e.target.value })}
                        className="w-full bg-socal-sand/60 border border-socal-sand-border p-2.5 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Link URL</label>
                      <input
                        type="text"
                        required
                        value={adForm.cta_url}
                        onChange={e => setAdForm({ ...adForm, cta_url: e.target.value })}
                        className="w-full bg-socal-sand/60 border border-socal-sand-border p-2.5 rounded-lg text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button type="submit" className="flex-1 bg-socal-ink text-white font-bold py-2.5 rounded-xl text-sm">
                      Save Placement
                    </button>
                    <button type="button" onClick={() => setShowAdForm(false)} className="px-4 bg-socal-sand text-slate-600 font-bold rounded-xl text-sm">
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {ads.map(ad => (
                  <div key={ad.id} className={`bg-white p-4 rounded-2xl border shadow-sm flex justify-between items-start gap-3 ${ad.is_active ? 'border-socal-sand-border' : 'border-slate-200 opacity-60'}`}>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                          ad.ad_type === 'sponsored' ? 'bg-socal-plum-light text-socal-plum' : 'bg-socal-orange-light text-socal-orange-dark'
                        }`}>
                          {ad.ad_type === 'sponsored' ? `Sponsored • ${ad.sponsor_name || 'Partner'}` : 'Mission CTA'}
                        </span>
                        <span className={`text-[10px] font-bold ${ad.is_active ? 'text-emerald-600' : 'text-slate-400'}`}>
                          {ad.is_active ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <h4 className="font-bold text-socal-ink text-sm">{ad.title}</h4>
                      <p className="text-xs text-slate-600 mt-0.5">{ad.body}</p>
                      <p className="text-[11px] font-mono text-slate-400 mt-1">{ad.cta_text} → {ad.cta_url}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => handleToggleAd(ad)}
                        title={ad.is_active ? 'Pause' : 'Activate'}
                        className="p-2 bg-socal-sand hover:bg-socal-sand-border rounded-lg text-socal-ink"
                      >
                        {ad.is_active ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                      <button
                        onClick={() => handleDeleteAd(ad.id)}
                        title="Delete"
                        className="p-2 bg-rose-50 hover:bg-rose-100 rounded-lg text-rose-600"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= SECTION 7: ABUSE REPORTS ================= */}
          {section === 'reports' && (
            <div className="space-y-4">
              {abuseReports.length === 0 ? (
                <div className="bg-white p-10 rounded-2xl text-center border border-socal-sand-border">
                  <p className="text-slate-500 font-bold text-sm">No abuse reports submitted.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {abuseReports.map(rep => (
                    <div key={rep.id} className="bg-white p-5 rounded-2xl border border-rose-200 shadow-sm">
                      <div className="flex justify-between items-start mb-1.5">
                        <span className="text-xs font-extrabold text-rose-700 uppercase">{rep.category}</span>
                        <span className="text-xs text-slate-400">{new Date(rep.created_at).toLocaleDateString()}</span>
                      </div>
                      <p className="text-sm text-socal-ink mb-2">{rep.details}</p>
                      <p className="text-xs text-slate-500">
                        Animal: <strong>{rep.animals?.name || rep.animal_id}</strong> ({rep.animals?.status || 'Unknown'})
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================= SECTION 8: ADMIN TEAM ================= */}
          {section === 'team' && (
            <div className="space-y-4 max-w-2xl">
              <div className="bg-white p-5 rounded-2xl border border-socal-sand-border shadow-sm">
                <h3 className="font-black text-socal-ink text-base mb-1">Grant Partner Admin Access</h3>
                <p className="text-xs text-slate-500 mb-3">Added emails can log in to manage.socalstrays.com or /manage.</p>
                <form onSubmit={handleAddAdmin} className="flex gap-2">
                  <input
                    type="email"
                    required
                    placeholder="partner@email.com"
                    value={newAdminEmail}
                    onChange={e => setNewAdminEmail(e.target.value)}
                    className="flex-1 bg-socal-sand/60 border border-socal-sand-border p-2.5 rounded-xl text-sm outline-none focus:ring-2 focus:ring-socal-orange"
                  />
                  <button type="submit" className="bg-socal-ink hover:bg-socal-plum text-white font-bold px-4 rounded-xl text-sm flex items-center gap-1.5">
                    <UserPlus size={15} /> Add
                  </button>
                </form>
              </div>

              <div className="bg-white rounded-2xl border border-socal-sand-border shadow-sm divide-y divide-socal-sand-border">
                {adminUsers.map(admin => (
                  <div key={admin.id} className="p-4 flex items-center justify-between">
                    <div>
                      <p className="font-bold text-sm text-socal-ink">{admin.email}</p>
                      <p className="text-[11px] text-slate-400 uppercase font-bold">{admin.role}</p>
                    </div>
                    {admin.email.toLowerCase() !== 'asdempsey@gmail.com' && (
                      <button
                        onClick={() => handleRemoveAdmin(admin)}
                        className="text-xs font-bold text-rose-600 hover:bg-rose-50 px-3 py-1.5 rounded-lg"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}