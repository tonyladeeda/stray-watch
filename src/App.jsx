import React, { useState, useEffect } from 'react';
import { Routes, Route, Link, useNavigate, useLocation } from 'react-router-dom';
import { Camera, Plus, Clock, X, Heart, Shield, AlertTriangle } from 'lucide-react';
import { supabase } from './supabaseClient';
import Auth from './Auth';
import Header from './components/Header';
import AuthModal from './components/AuthModal';
import ReportModal from './components/ReportModal';
import BottomNav from './components/BottomNav';
import Feed from './pages/Feed';
import Directory from './pages/Directory';
import DirectoryProfile from './pages/DirectoryProfile';
import AnimalProfile from './pages/AnimalProfile';
import ProfileSettings from './pages/ProfileSettings';
import Dashboard from './pages/Dashboard';
import AdminPortal from './pages/AdminPortal';
import RescueDashboard from './pages/RescueDashboard';
import FosterApplication from './pages/FosterApplication';
import MasterProfileWizard from './pages/MasterProfileWizard';
import RescueProfile from './pages/RescueProfile';
import SurveyPage from './pages/SurveyPage';
import LandingPage from './pages/LandingPage';
import SupportPage from './pages/SupportPage';

function RequireAuth({ session, authLoading, onOpenAuth, children }) {
  if (authLoading) {
    return (
      <div className="p-8 text-center font-bold text-slate-500">
        Checking session...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="p-6 mt-10 mx-4 bg-white rounded-2xl border border-socal-sand-border shadow-sm text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-socal-orange-light text-socal-orange flex items-center justify-center mx-auto">
          <Shield size={24} />
        </div>
        <h2 className="text-xl font-extrabold text-socal-ink">Account Required</h2>
        <p className="text-sm text-slate-600">
          Please log in or create a free account to view animal profiles, comments, directory listings, and rescue tools.
        </p>
        <div className="flex flex-col gap-2 pt-2">
          <button
            onClick={onOpenAuth}
            className="w-full bg-socal-ink hover:bg-socal-plum text-white font-bold py-3 rounded-xl shadow-sm transition-colors"
          >
            Log In / Sign Up
          </button>
          <Link
            to="/"
            className="w-full bg-socal-sand hover:bg-socal-sand-border text-socal-ink font-bold py-3 rounded-xl transition-colors"
          >
            Back to Feed
          </Link>
        </div>
      </div>
    );
  }

  return children;
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isReporting, setIsReporting] = useState(false);
  const [reportType, setReportType] = useState('Stray');
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [showAuth, setShowAuth] = useState(false);

  const [pendingReportType, setPendingReportType] = useState(null);
  const [userRescueId, setUserRescueId] = useState(null);

  useEffect(() => {
    const handleSession = async (currentSession) => {
      setSession(currentSession);

      if (currentSession) {
        if (!currentSession.user.user_metadata?.onboarding_complete) {
          setIsAuthModalOpen(true);
        } else if (pendingReportType) {
          setReportType(pendingReportType);
          setIsReporting(true);
          setIsAuthModalOpen(false);
          setPendingReportType(null);
        }

        const { data: teamData } = await supabase
          .from('rescue_team_members')
          .select('rescue_id')
          .eq('user_id', currentSession.user.id)
          .maybeSingle();

        if (teamData) {
          setUserRescueId(teamData.rescue_id);
        } else {
          setUserRescueId(null);
        }
      } else {
        setUserRescueId(null);
      }

      setAuthLoading(false);
    };

    supabase.auth.getSession().then(({ data: { session } }) => handleSession(session));
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => handleSession(session));
    return () => subscription.unsubscribe();
  }, [pendingReportType]);

  const openReportModal = (type) => {
    setIsMenuOpen(false);

    if (!session) {
      setPendingReportType(type);
      setIsAuthModalOpen(true);
    } else {
      setReportType(type);
      setIsReporting(true);
    }
  };

  const handleLogOut = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const openAuth = () => setIsAuthModalOpen(true);

  const cleanPath = location.pathname.replace(/\/$/, '') || '/';

  // Standalone public survey (works on socalstrays.com/share and localhost:5173/share)
  if (cleanPath === '/share') {
    return <SurveyPage />;
  }

  const path = window.location.pathname;
  if (
    window.location.hostname.startsWith('manage.') ||
    path === '/manage' ||
    path === '/admin'
  ) {
    return <AdminPortal />;
  }

  // Standalone marketing landing page (live on socalstrays.com, or preview locally at /landing)
  const isMarketingDomain =
    window.location.hostname === 'socalstrays.com' ||
    window.location.hostname === 'www.socalstrays.com';

  if (isMarketingDomain || cleanPath === '/landing') {
    return <LandingPage />;
  }

  if (showAuth && !session) {
    return (
      <div className="relative max-w-md mx-auto min-h-screen bg-socal-sand">
        <button
          onClick={() => setShowAuth(false)}
          className="absolute top-6 right-6 z-20 text-slate-500 bg-socal-sand-border rounded-full p-2 hover:bg-slate-300 transition-colors"
        >
          <X size={20} />
        </button>
        <Auth />
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto bg-socal-sand min-h-screen relative font-sans text-socal-ink shadow-2xl flex flex-col">
      <Header
        session={session}
        userRescueId={userRescueId}
        onOpenAuth={openAuth}
        onLogOut={handleLogOut}
      />
      {/* Private Beta Notice Banner */}
      <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-[11px] font-semibold text-amber-900 leading-snug">
        <span className="font-black uppercase tracking-wider text-amber-700 mr-1.5">Private Beta</span>
        Early preview for select testers — not yet a 24/7 monitored rescue board.{' '}
        <a
          href="https://socalstrays.com/share"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-bold text-socal-orange-dark hover:text-socal-ink whitespace-nowrap"
        >
          Share feedback →
        </a>
      </div>

      <main className="pb-24 min-h-[calc(100vh-4rem)] bg-socal-sand flex-grow">
        <Routes>
          <Route path="/" element={<Feed onRequireAuth={openAuth} />} />
          <Route path="/support" element={<SupportPage session={session} />} />
          <Route path="/admin" element={<AdminPortal />} />
          <Route path="/share" element={<SurveyPage />} />
          <Route
            path="/directory"
            element={
              <RequireAuth session={session} authLoading={authLoading} onOpenAuth={openAuth}>
                <Directory />
              </RequireAuth>
            }
          />
          <Route
            path="/directory/:id"
            element={
              <RequireAuth session={session} authLoading={authLoading} onOpenAuth={openAuth}>
                <DirectoryProfile />
              </RequireAuth>
            }
          />
          <Route
            path="/animal/:id"
            element={
              <RequireAuth session={session} authLoading={authLoading} onOpenAuth={openAuth}>
                <AnimalProfile />
              </RequireAuth>
            }
          />
          <Route
            path="/profile"
            element={
              <RequireAuth session={session} authLoading={authLoading} onOpenAuth={openAuth}>
                <ProfileSettings />
              </RequireAuth>
            }
          />
          <Route
            path="/settings"
            element={
              <RequireAuth session={session} authLoading={authLoading} onOpenAuth={openAuth}>
                <ProfileSettings />
              </RequireAuth>
            }
          />
          <Route
            path="/dashboard"
            element={
              <RequireAuth session={session} authLoading={authLoading} onOpenAuth={openAuth}>
                <Dashboard />
              </RequireAuth>
            }
          />
          <Route
            path="/rescue/:id?"
            element={
              <RequireAuth session={session} authLoading={authLoading} onOpenAuth={openAuth}>
                <RescueProfile />
              </RequireAuth>
            }
          />
          <Route
            path="/rescue-dashboard"
            element={
              <RequireAuth session={session} authLoading={authLoading} onOpenAuth={openAuth}>
                <RescueDashboard />
              </RequireAuth>
            }
          />
          <Route
            path="/foster-application"
            element={
              <RequireAuth session={session} authLoading={authLoading} onOpenAuth={openAuth}>
                <FosterApplication />
              </RequireAuth>
            }
          />
          <Route
            path="/foster-profile-setup"
            element={
              <RequireAuth session={session} authLoading={authLoading} onOpenAuth={openAuth}>
                <MasterProfileWizard />
              </RequireAuth>
            }
          />
        </Routes>
      </main>

      {!isReporting && cleanPath !== '/support' && (
        <>
          {isMenuOpen && (
            <div
              className="fixed inset-0 bg-socal-ink/45 backdrop-blur-sm z-20 max-w-md mx-auto"
              onClick={() => setIsMenuOpen(false)}
            />
          )}

          <div className="fixed bottom-24 right-4 sm:right-[calc(50%-224px+16px)] z-30 flex flex-col items-end gap-3">
            {isMenuOpen && (
              <div className="flex flex-col items-end gap-3 mb-2 animate-in fade-in slide-in-from-bottom-4">
                {userRescueId && (
                  <button
                    onClick={() => openReportModal('Rescue Intake')}
                    className="flex items-center gap-3 bg-white hover:bg-socal-plum-light text-socal-ink font-bold py-3 pl-5 pr-3.5 rounded-full shadow-xl border border-socal-plum/25 transition-all"
                  >
                    Add Rescue Animal
                    <div className="bg-socal-plum text-white p-2 rounded-full shadow-sm">
                      <Heart size={16} />
                    </div>
                  </button>
                )}
                <button
                  onClick={() => openReportModal('Lost')}
                  className="flex items-center gap-3 bg-white hover:bg-amber-50 text-socal-ink font-bold py-3 pl-5 pr-3.5 rounded-full shadow-xl border border-amber-300 transition-all"
                >
                  Report Lost / Stolen Pet
                  <div className="bg-amber-500 text-white p-2 rounded-full shadow-sm">
                    <AlertTriangle size={16} />
                  </div>
                </button>
                <button
                  onClick={() => openReportModal('Shelter Urgent')}
                  className="flex items-center gap-3 bg-white hover:bg-socal-urgent-light text-socal-ink font-bold py-3 pl-5 pr-3.5 rounded-full shadow-xl border border-red-200 transition-all"
                >
                  Post Urgent Shelter Dog
                  <div className="bg-socal-urgent text-white p-2 rounded-full shadow-sm">
                    <Clock size={16} />
                  </div>
                </button>
                <button
                  onClick={() => openReportModal('Stray')}
                  className="flex items-center gap-3 bg-white hover:bg-socal-orange-light text-socal-ink font-bold py-3 pl-5 pr-3.5 rounded-full shadow-xl border border-socal-orange/30 transition-all"
                >
                  Report Stray Sighting
                  <div className="bg-socal-orange text-white p-2 rounded-full shadow-sm">
                    <Camera size={16} />
                  </div>
                </button>
              </div>
            )}
            <button
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className={`w-14 h-14 rounded-full flex items-center justify-center transition-all duration-300 text-white ring-4 ring-white ${
                isMenuOpen
                  ? 'bg-socal-ink rotate-45 shadow-xl'
                  : 'bg-gradient-to-br from-[#FF6B2B] to-[#DC4405] hover:brightness-105 shadow-[0_8px_20px_-4px_rgba(242,92,25,0.65)] hover:scale-105 active:scale-95'
              }`}
              aria-label="Report Animal"
            >
              <Plus size={28} strokeWidth={2.75} />
            </button>
          </div>
        </>
      )}

      <BottomNav />
      <ReportModal
        isOpen={isReporting}
        onClose={() => setIsReporting(false)}
        reportType={reportType}
        rescueId={userRescueId}
        onSuccess={() => window.dispatchEvent(new Event('socalstrays:animal-added'))}
      />
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => {
          setIsAuthModalOpen(false);
          setPendingReportType(null);
        }}
      />
    </div>
  );
}