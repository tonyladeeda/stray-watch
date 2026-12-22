import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const KEEP_LOGGED_IN_KEY = 'socalstrays_keep_logged_in';

export const setKeepLoggedInPreference = (keepLoggedIn) => {
  localStorage.setItem(KEEP_LOGGED_IN_KEY, keepLoggedIn ? 'true' : 'false');

  // If switching off persistence, clear any existing Supabase tokens from localStorage
  if (!keepLoggedIn) {
    Object.keys(localStorage).forEach((key) => {
      if (key.startsWith('sb-') && key.endsWith('-auth-token')) {
        localStorage.removeItem(key);
      }
    });
  }
};

export const getKeepLoggedInPreference = () => {
  return localStorage.getItem(KEEP_LOGGED_IN_KEY) === 'true';
};

const dynamicAuthStorage = {
  getItem: (key) => {
    // Check sessionStorage first, then localStorage
    return window.sessionStorage.getItem(key) ?? window.localStorage.getItem(key);
  },
  setItem: (key, value) => {
    if (getKeepLoggedInPreference()) {
      window.localStorage.setItem(key, value);
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, value);
      window.localStorage.removeItem(key);
    }
  },
  removeItem: (key) => {
    window.localStorage.removeItem(key);
    window.sessionStorage.removeItem(key);
  },
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: dynamicAuthStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});