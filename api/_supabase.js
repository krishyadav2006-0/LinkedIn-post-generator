// Shared helpers for talking to Supabase from the server.
export const SUPABASE_URL = (process.env.SUPABASE_URL || 'https://mytlebvgevjsowfvtjxx.supabase.co').trim();
export const SUPABASE_ANON = (process.env.SUPABASE_ANON_KEY || 'sb_publishable_tS0vcTHUSrD2ko1dXAeWPw_40KFBRvo').trim();
export const SERVICE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

// Checks the sign-in token the browser sent, and returns the user, or null.
export async function getUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return null;
  try {
    const r = await fetch(SUPABASE_URL + '/auth/v1/user', {
      headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + token }
    });
    if (!r.ok) return null;
    const user = await r.json();
    return user && user.id ? user : null;
  } catch (e) {
    return null;
  }
}
