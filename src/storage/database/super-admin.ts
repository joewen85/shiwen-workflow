import type { SupabaseClient } from '@supabase/supabase-js';

export async function isActiveSuperAdmin(db: SupabaseClient, userId: string) {
  const { data, error } = await db.from('profiles')
    .select('is_active, roles(name)')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;
  const roles = Array.isArray(data?.roles) ? data.roles : [data?.roles];
  return Boolean(data?.is_active && roles.some(role => role?.name === 'super_admin'));
}
