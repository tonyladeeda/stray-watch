import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell, Settings as SettingsIcon, Bug, LogOut, Edit2, User, Building, Heart,
  MessageSquare, CheckCheck
} from 'lucide-react';
import { supabase } from '../supabaseClient';

export default function Header({ session, userRescueId, onOpenAuth, onLogOut }) {
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [avatarError, setAvatarError] = useState(false);

  const userMetadata = session?.user?.user_metadata || {};
  const avatarUrl = userMetadata.avatar_url || userMetadata.picture;
  const userInitial =
    userMetadata.first_name?.[0] ||
    userMetadata.full_name?.[0] ||
    session?.user?.email?.[0] ||
    'U';
  const userFullName =
    [userMetadata.first_name, userMetadata.last_name].filter(Boolean).join(' ') ||
    userMetadata.full_name ||
    userMetadata.name ||
    'User';

  const publicProfileRoute = userRescueId ? `/rescue/${userRescueId}` : '/profile';

  const fetchNotifications = useCallback(async () => {
    if (!session?.user?.id) {
      setNotifications([]);
      return;
    }

    const { data, error } = await supabase
      .from('contact_messages')
      .select('*, animal:animals(id, name, type, location, record_type)')
      .eq('recipient_id', session.user.id)
      .order('created_at', { ascending: false })
      .limit(20);

    if (!error && data) {
      setNotifications(data);
    }
  }, [session?.user?.id]);

  useEffect(() => {
    setAvatarError(false);
  }, [avatarUrl]);

  useEffect(() => {
    fetchNotifications();

    if (!session?.user?.id) return;

    const handleFocus = () => fetchNotifications();
    window.addEventListener('focus', handleFocus);

    const channel = supabase
      .channel(`contact-messages-${session.user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'contact_messages',
          filter: `recipient_id=eq.${session.user.id}`,
        },
        () => {
          fetchNotifications();
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener('focus', handleFocus);
      supabase.removeChannel(channel);
    };
  }, [session?.user?.id, fetchNotifications]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markAsRead = async (messageId) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === messageId ? { ...n, is_read: true } : n))
    );
    await supabase
      .from('contact_messages')
      .update({ is_read: true })
      .eq('id', messageId);
  };

  const markAllAsRead = async () => {
    if (!session?.user?.id || unreadCount === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await supabase
      .from('contact_messages')
      .update({ is_read: true })
      .eq('recipient_id', session.user.id)
      .eq('is_read', false);
  };

  const handleLogOutClick = async () => {
    setIsProfileMenuOpen(false);
    setIsNotificationsOpen(false);
    await onLogOut();
  };

  return (
    <header className="h-16 bg-white/95 backdrop-blur-sm px-4 border-b border-socal-sand-border sticky top-0 z-50 flex items-center justify-between shadow-sm shrink-0">
      <Link to="/" className="flex items-center gap-2 shrink-0">
        <picture>
          <source srcSet="/socalstrays-header-horizontal.webp" type="image/webp" />
          <img
            src="/socalstrays-header-horizontal.png"
            alt="SoCalStrays"
            className="h-9 w-auto object-contain"
          />
        </picture>
      </Link>

      {session ? (
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline-block bg-socal-orange-light text-socal-orange-dark border border-socal-orange/30 text-[10px] font-black uppercase tracking-wider px-2 py-1 rounded shadow-sm">
            SoCal Beta
          </span>

          {/* NOTIFICATIONS BELL */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setIsProfileMenuOpen(false);
                setIsNotificationsOpen((prev) => !prev);
                if (!isNotificationsOpen) fetchNotifications();
              }}
              className="text-slate-400 hover:text-socal-ink transition-colors relative p-1"
              aria-label="Notifications"
            >
              <Bell size={20} className={unreadCount > 0 ? 'text-socal-ink' : ''} />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-rose-600 text-white text-[10px] font-black rounded-full flex items-center justify-center shadow-sm">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {isNotificationsOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsNotificationsOpen(false)}
                />
                <div className="absolute top-12 -right-12 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-xl border border-socal-sand-border z-50 overflow-hidden animate-in fade-in slide-in-from-top-2">
                  <div className="px-4 py-3 border-b border-socal-sand-border flex items-center justify-between bg-socal-sand/50">
                    <span className="font-black text-socal-ink text-sm flex items-center gap-1.5">
                      <MessageSquare size={15} className="text-socal-orange" />
                      Messages
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllAsRead}
                        className="text-[11px] font-bold text-socal-orange-dark hover:underline flex items-center gap-1"
                      >
                        <CheckCheck size={13} /> Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-socal-sand-border/70">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No private messages yet. When someone reaches out about an animal you&apos;re holding, it will show up here.
                      </div>
                    ) : (
                      notifications.map((msg) => {
                        const animalLabel =
                          msg.animal?.name ||
                          `${msg.animal?.type || 'Animal'}${msg.animal?.location ? ` • ${msg.animal.location}` : ''}`;

                        return (
                          <Link
                            key={msg.id}
                            to={`/animal/${msg.animal_id}`}
                            onClick={() => {
                              if (!msg.is_read) markAsRead(msg.id);
                              setIsNotificationsOpen(false);
                            }}
                            className={`block p-3.5 hover:bg-socal-sand/60 transition-colors ${
                              !msg.is_read ? 'bg-amber-50/70' : 'bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2 mb-1">
                              <p className="text-xs font-extrabold text-socal-ink truncate flex items-center gap-1.5">
                                {!msg.is_read && (
                                  <span className="w-2 h-2 rounded-full bg-socal-orange shrink-0" />
                                )}
                                {animalLabel}
                              </p>
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {new Date(msg.created_at).toLocaleDateString(undefined, {
                                  month: 'short',
                                  day: 'numeric',
                                })}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 line-clamp-2 leading-snug">
                              {msg.message}
                            </p>
                            {msg.sender_contact && (
                              <p className="text-[11px] font-bold text-socal-orange-dark mt-1 truncate">
                                Contact: {msg.sender_contact}
                              </p>
                            )}
                          </Link>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* PROFILE MENU */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setIsNotificationsOpen(false);
                setIsProfileMenuOpen(!isProfileMenuOpen);
              }}
              className="rounded-full flex items-center justify-center transition-transform hover:scale-105 focus:ring-2 focus:ring-socal-orange/40 outline-none"
            >
              {avatarUrl && !avatarError ? (
                <img
                  src={avatarUrl}
                  alt="Profile"
                  onError={() => setAvatarError(true)}
                  className="w-9 h-9 rounded-full object-cover border-2 border-socal-orange shadow-sm bg-socal-sand"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-socal-orange-light border-2 border-socal-orange flex items-center justify-center text-socal-orange-dark font-bold shadow-sm">
                  {userInitial.toUpperCase()}
                </div>
              )}
            </button>

            {isProfileMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsProfileMenuOpen(false)}
                />
                <div className="absolute top-12 right-0 w-64 bg-white rounded-2xl shadow-xl border border-socal-sand-border z-50 overflow-hidden animate-in fade-in slide-in-from-top-2">
                  <div className="p-4 border-b border-socal-sand-border flex justify-between items-start bg-socal-sand/50">
                    <div className="pr-4 min-w-0">
                      <p className="font-bold text-socal-ink truncate">{userFullName}</p>
                      <p className="text-sm text-slate-500 truncate">{session.user.email}</p>
                    </div>
                    <Link
                      to="/profile"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="text-slate-400 hover:text-socal-orange mt-1 shrink-0"
                    >
                      <Edit2 size={16} />
                    </Link>
                  </div>

                  <div className="p-2 space-y-1">
                    {userRescueId && (
                      <Link
                        to="/rescue-dashboard"
                        onClick={() => setIsProfileMenuOpen(false)}
                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-socal-plum-light hover:bg-socal-plum/15 text-socal-plum font-black text-sm transition-colors mb-1"
                      >
                        <Building size={18} className="text-socal-plum" /> My Rescue
                      </Link>
                    )}
                    <Link
                      to="/support"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-socal-plum-light/60 hover:bg-socal-plum-light text-socal-plum font-bold text-sm transition-colors"
                    >
                      <Heart size={18} className="text-socal-plum" /> Support SoCalStrays
                    </Link>
                    <Link
                      to={publicProfileRoute}
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-socal-sand text-socal-ink font-bold text-sm transition-colors"
                    >
                      <User size={18} className="text-slate-400" /> View Public Profile
                    </Link>
                    <Link
                      to="/profile"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-socal-sand text-socal-ink font-bold text-sm transition-colors"
                    >
                      <SettingsIcon size={18} className="text-slate-400" /> Settings
                    </Link>
                    <Link
                      to="/support#contact-section"
                      onClick={() => setIsProfileMenuOpen(false)}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-socal-sand text-socal-ink font-bold text-sm transition-colors"
                    >
                      <Bug size={18} className="text-slate-400" /> Give Feedback
                    </Link>
                  </div>

                  <div className="p-2 border-t border-socal-sand-border">
                    <button
                      type="button"
                      onClick={handleLogOutClick}
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-rose-50 text-rose-600 font-bold text-sm transition-colors"
                    >
                      <LogOut size={18} /> Log Out
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Link
            to="/support"
            className="text-xs font-extrabold text-socal-plum bg-socal-plum-light hover:bg-socal-plum/15 border border-socal-plum/20 px-3 py-1.5 rounded-full transition-colors flex items-center gap-1"
          >
            <Heart size={13} /> Support
          </Link>
          <button
            type="button"
            onClick={onOpenAuth}
            className="text-sm font-bold text-white bg-socal-orange hover:bg-socal-orange-dark px-4 py-1.5 rounded-full shadow-sm transition-colors"
          >
            Log In
          </button>
        </div>
      )}
    </header>
  );
}