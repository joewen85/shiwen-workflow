begin;

-- Keep reads available. Server-side administration uses service_role.
revoke insert, update, delete, truncate on public.roles, public.permissions, public.role_permissions
  from public, anon, authenticated;
revoke insert, update, delete, truncate on public.profiles from public, anon, authenticated;

-- The existing self-update policy still limits these columns to the caller's row.
grant update (username, display_name, phone, avatar_url, updated_at) on public.profiles to authenticated;

commit;