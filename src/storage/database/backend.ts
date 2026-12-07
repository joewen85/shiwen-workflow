export function usesPostgres() {
  return Boolean(process.env.DATABASE_URL?.trim()) &&
    !process.env.COZE_SUPABASE_URL?.trim() && !process.env.COZE_SUPABASE_ANON_KEY?.trim();
}
