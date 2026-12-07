import type { SupabaseClient } from '@supabase/supabase-js';

export async function getRolePermissions(db: SupabaseClient, roleId: string | null): Promise<Set<string>> {
  if (!roleId) return new Set();
  const { data, error } = await db.from('role_permissions')
    .select('permissions!inner(code)').eq('role_id', roleId);
  if (error) throw error;
  const grants = (data ?? []) as { permissions: { code: string } | { code: string }[] }[];
  return new Set(grants.flatMap(grant => [grant.permissions].flat().map(item => item.code)));
}

export async function getAccountPermissions(db: SupabaseClient, userId: string) {
  const { data, error } = await db.from('profiles').select('is_active,role_id').eq('id', userId).maybeSingle();
  if (error) throw error;
  return data?.is_active ? getRolePermissions(db, data.role_id) : new Set<string>();
}