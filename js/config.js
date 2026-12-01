// js/config.js
const SUPABASE_CONFIG = {
  URL: 'https://dngoojawvdawywkvreeb.supabase.co',
  ANON_KEY: 'sb_publishable_CaOWYdOUvQDSqZR3t7vv7A_oLDbVcBV'
};

// Inisialisasi global Supabase client
const supabaseClient = window.supabase.createClient(
  SUPABASE_CONFIG.URL,
  SUPABASE_CONFIG.ANON_KEY
);
