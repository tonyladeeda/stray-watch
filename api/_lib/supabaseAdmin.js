import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
import { createClient } from '@supabase/supabase-js';

let adminClient = null;

export function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variable.');
  }

  if (!adminClient) {
    adminClient = createClient(url, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  return adminClient;
}

export async function requireAuthenticatedUser(req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    const err = new Error('Missing Authorization token.');
    err.statusCode = 401;
    throw err;
  }

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data?.user) {
    console.error('[auth] supabase.auth.getUser failed:', {
      message: error?.message,
      status: error?.status,
      url: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
    });
    const err = new Error(error?.message || 'Invalid or expired session. Please log in again.');
    err.statusCode = 401;
    throw err;
  }

  return data.user;
}

export async function requireRescueMember(userId, rescueId, allowedRoles = ['owner']) {
  if (!rescueId) {
    const err = new Error('Missing rescueId.');
    err.statusCode = 400;
    throw err;
  }

  const supabase = getSupabaseAdmin();

  const { data: membership, error: memberError } = await supabase
    .from('rescue_team_members')
    .select('role, rescue_id')
    .eq('user_id', userId)
    .eq('rescue_id', rescueId)
    .maybeSingle();

  if (memberError || !membership || !allowedRoles.includes(membership.role)) {
    const err = new Error('Forbidden: you do not have permission to manage Stripe for this rescue.');
    err.statusCode = 403;
    throw err;
  }

  const { data: rescue, error: rescueError } = await supabase
    .from('rescue_partners')
    .select('*')
    .eq('id', rescueId)
    .single();

  if (rescueError || !rescue) {
    const err = new Error('Rescue organization not found.');
    err.statusCode = 404;
    throw err;
  }

  return { rescue, role: membership.role };
}