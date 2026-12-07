begin;
create extension if not exists pg_trgm with schema extensions;

create table public.resource_library_entries (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.resource_library_entries(id),
  kind text not null check (kind in ('folder','image','table')),
  name text not null check (length(btrim(name)) between 1 and 150),
  note text not null default '',
  tags text[] not null default '{}',
  created_by uuid not null,
  creator text not null,
  modifier text not null,
  modified_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default clock_timestamp(),
  trash_root uuid references public.resource_library_entries(id),
  grid jsonb,
  object_key text,
  media_type text,
  bytes integer,
  check ((kind = 'table') = (grid is not null)),
  check ((kind = 'image') = (object_key is not null and media_type is not null and bytes > 0))
);
create unique index resource_library_names on public.resource_library_entries
  (coalesce(parent_id,'00000000-0000-0000-0000-000000000000'::uuid),kind,lower(name)) where trash_root is null;
create index resource_library_parent on public.resource_library_entries(parent_id);
create index resource_library_updated on public.resource_library_entries(updated_at,id) where trash_root is null;
do $$
declare extension_schema text;
begin
  select n.nspname into strict extension_schema from pg_catalog.pg_extension e
    join pg_catalog.pg_namespace n on n.oid = e.extnamespace where e.extname = 'pg_trgm';
  execute format(
    'create index resource_library_search on public.resource_library_entries using gin (name %I.gin_trgm_ops) where trash_root is null',
    extension_schema
  );
end;
$$;
create index resource_library_tags on public.resource_library_entries using gin (tags);
create index resource_library_trash on public.resource_library_entries(trash_root) where trash_root is not null;
alter table public.resource_library_entries enable row level security;
revoke all on public.resource_library_entries from anon, authenticated;
grant select,insert,update,delete on public.resource_library_entries to service_role;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('resource-library','resource-library',false,8388608,array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do nothing;

insert into public.permissions (id,code,display_name,module,description)
select 'perm-resource-library-' || action,'resource_library:' || action,label,'resource_library',label
from (values ('view','查看资料库'),('create','录入资料'),('edit','编辑资料'),
  ('download','下载或导出资料'),('delete','删除或恢复资料')) p(action,label)
on conflict (code) do nothing;
insert into public.role_permissions(role_id,permission_id)
select r.id,p.id from public.roles r cross join public.permissions p
where p.module = 'resource_library' and (r.name in ('admin','super_admin') or (r.name = 'user' and p.code = 'resource_library:view'))
on conflict (role_id,permission_id) do nothing;

create function public.resource_library_mutate(actor uuid, action text, payload jsonb)
returns jsonb language plpgsql set search_path = public, pg_temp as $$
declare
  actor_name text;
  stamp timestamptz;
  destination uuid := (payload->>'parent_id')::uuid;
  ids uuid[] := array(select jsonb_array_elements_text(coalesce(payload->'ids','[]'))::uuid);
  item_id uuid;
  item public.resource_library_entries;
  clash uuid;
  title text;
  base_title text;
  item_kind text;
  strategy text := coalesce(payload->>'conflict','error');
  suffix integer;
  result jsonb;
begin
  perform pg_advisory_xact_lock(1582112501);
  stamp := clock_timestamp();
  select coalesce(nullif(display_name,''),nullif(username,''),'已注册用户')
    into actor_name from public.profiles where id = actor and is_active;
  if actor_name is null then raise exception '账号不可用' using errcode = '42501'; end if;
  if destination is not null and not exists (
    select 1 from resource_library_entries where id = destination and kind = 'folder' and trash_root is null
  ) then raise exception '目标文件夹不存在'; end if;

  if action = 'create' then
    ids := array[gen_random_uuid()];
  elsif cardinality(ids) = 0 or (select count(*) from resource_library_entries
    where id = any(ids) and case when action = 'restore' then trash_root = id else trash_root is null end) <> cardinality(ids)
  then raise exception '所选资料已变化，请刷新后重试'; end if;

  if action = 'trash' then
    with recursive lineage as (
      select id as selected_id,parent_id from resource_library_entries where id = any(ids)
      union all
      select l.selected_id,e.parent_id from lineage l join resource_library_entries e on e.id = l.parent_id
    )
    select array_agg(chosen) into ids from unnest(ids) chosen
      where not exists (select 1 from lineage where selected_id = chosen and parent_id = any(ids));
  end if;
  foreach item_id in array ids loop
    select * into item from resource_library_entries where id = item_id;
    if action in ('create','copy','move','restore') then
      item_kind := case when action = 'create' then payload->>'kind' else item.kind end;
      title := case when action in ('create','copy') then payload->>'name' else coalesce(payload->>'name',item.name) end;
      if action = 'copy' and item.kind <> 'table' then raise exception '只能复制表格'; end if;
      if action = 'restore' then
        destination := (select id from resource_library_entries where id = item.parent_id and trash_root is null);
        strategy := 'keep';
      end if;
      if action = 'move' and exists (
        with recursive ancestors as (
          select id,parent_id from resource_library_entries where id = destination
          union all
          select e.id,e.parent_id from resource_library_entries e join ancestors a on a.parent_id = e.id
        ) select 1 from ancestors where id = item_id
      ) then raise exception '不能将文件夹移入自身或其子文件夹'; end if;

      base_title := title;
      suffix := 2;
      loop
        select id into clash from resource_library_entries where parent_id is not distinct from destination
          and kind = item_kind and lower(name) = lower(title) and trash_root is null
          and (action <> 'move' or id <> item_id);
        exit when clash is null;
        if strategy = 'replace' and item_kind = 'image' and not (clash = any(ids)) then
          update resource_library_entries set trash_root = id, modifier = actor_name,modified_by = actor, updated_at = stamp where id = clash;
          exit;
        elsif strategy = 'keep' then
          title := left(base_title,137) || ' (' || suffix || ')';
          suffix := suffix + 1;
        else raise exception '目标文件夹已有同名资料' using errcode = '23505'; end if;
      end loop;

      if action in ('create','copy') then
        insert into resource_library_entries(parent_id,kind,name,created_by,creator,modifier,modified_by,object_key,media_type,bytes,grid,tags,note)
        values(destination,item_kind,title,actor,actor_name,actor_name,actor,payload->>'object_key',payload->>'media_type',
          (payload->>'bytes')::integer,case when action = 'copy' then item.grid else payload->'grid' end,
          coalesce(item.tags,'{}'),coalesce(item.note,''))
        returning jsonb_build_object('id',id,'updated_at',updated_at) into result;
      elsif action = 'move' then
        update resource_library_entries set parent_id = destination,name = title,modifier = actor_name,modified_by = actor,updated_at = stamp where id = item_id;
      else
        update resource_library_entries set trash_root = null,modifier = actor_name,modified_by = actor,updated_at = stamp,
          parent_id = case when id = item_id then destination else parent_id end,
          name = case when id = item_id then title else name end where trash_root = item_id;
      end if;
    elsif action = 'trash' then
      with recursive contents as (
        select id from resource_library_entries where id = item_id and trash_root is null
        union all
        select e.id from resource_library_entries e join contents c on e.parent_id = c.id where e.trash_root is null
      )
      update resource_library_entries set trash_root = item_id,modifier = actor_name,modified_by = actor,updated_at = stamp
        where id in (select id from contents);
    elsif action = 'tags' then
      update resource_library_entries e set tags = array(
        select distinct tag from unnest(e.tags || array(select jsonb_array_elements_text(payload->'tags'))) t(tag)
        order by tag limit 30
      ),modifier = actor_name,modified_by = actor,updated_at = stamp where id = item_id;
    elsif action in ('edit','save') then
      update resource_library_entries
        set name = case when action = 'edit' then payload->>'name' else name end,
            note = case when action = 'edit' then payload->>'note' else note end,
            tags = case when action = 'edit' then array(select jsonb_array_elements_text(payload->'tags')) else tags end,
            grid = case when action = 'save' then payload->'grid' else grid end,
            modifier = actor_name,modified_by = actor,updated_at = stamp
        where id = item_id and (action = 'edit' or (kind = 'table' and updated_at = (payload->>'version')::timestamptz))
        returning jsonb_build_object('id',id,'updated_at',updated_at) into result;
      if not found then raise exception '表格已被更新，请保留当前修改并重新打开核对' using errcode = '40001'; end if;
    else raise exception '不支持此操作'; end if;
  end loop;
  return coalesce(result,'{}'::jsonb);
end;
$$;
revoke all on function public.resource_library_mutate(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.resource_library_mutate(uuid,text,jsonb) to service_role;

create function public.resource_library_ancestors(folder_id uuid)
returns table(id uuid,name text) language sql stable set search_path = public, pg_temp as $$
  with recursive trail as (
    select e.id,e.name,e.parent_id,0 as depth from resource_library_entries e
      where e.id = folder_id and e.kind = 'folder' and e.trash_root is null
    union all
    select e.id,e.name,e.parent_id,t.depth + 1 from resource_library_entries e join trail t on t.parent_id = e.id
      where e.trash_root is null
  ) select trail.id,trail.name from trail order by depth desc;
$$;
revoke all on function public.resource_library_ancestors(uuid) from public,anon,authenticated;
grant execute on function public.resource_library_ancestors(uuid) to service_role;

create function public.resource_library_list(
  folder_id uuid, all_folders boolean, in_trash boolean, folders_only boolean, item_kind text,
  q text, exact boolean, tag text, entered_by text,
  date_field text, from_date timestamptz, to_date timestamptz,
  sort_field text, ascending_order boolean, page_offset integer, page_size integer
)
returns table(id uuid,parent_id uuid,parent jsonb,kind text,name text,tags text[],note text,creator text,
  modifier text,created_at timestamptz,updated_at timestamptz,bytes integer,object_key text)
language sql stable set search_path = public, pg_temp as $$
  select e.id,e.parent_id,jsonb_build_object('name',p.name),e.kind,e.name,e.tags,e.note,e.creator,e.modifier,
    e.created_at,e.updated_at,e.bytes,e.object_key
  from resource_library_entries e left join resource_library_entries p on p.id = e.parent_id
  where (
    (in_trash and e.trash_root = e.id)
    or (not in_trash and e.trash_root is null and (e.kind = 'folder' or (not folders_only and e.kind = item_kind))
      and (all_folders or e.parent_id = folder_id or (e.parent_id is null and folder_id is null)))
  )
  and (q is null or e.name ilike
    (case when exact then '' else '%' end) || replace(replace(replace(q,chr(92),chr(92)||chr(92)),'%',chr(92)||'%'),'_',chr(92)||'_')
    || (case when exact then '' else '%' end))
  and (tag is null or e.tags @> array[tag])
  and (entered_by is null or strpos(lower(e.creator), lower(entered_by)) > 0)
  and (from_date is null or (case when date_field = 'updated_at' then e.updated_at else e.created_at end) >= from_date)
  and (to_date is null or (case when date_field = 'updated_at' then e.updated_at else e.created_at end) < to_date)
  order by
    case when ascending_order and sort_field = 'name' then lower(e.name) end asc,
    case when not ascending_order and sort_field = 'name' then lower(e.name) end desc,
    case when ascending_order and sort_field = 'created_at' then e.created_at end asc,
    case when not ascending_order and sort_field = 'created_at' then e.created_at end desc,
    case when ascending_order and sort_field = 'updated_at' then e.updated_at end asc,
    case when not ascending_order and sort_field = 'updated_at' then e.updated_at end desc,
    e.id
  limit page_size offset page_offset;
$$;
revoke all on function public.resource_library_list(uuid,boolean,boolean,boolean,text,text,boolean,text,text,text,timestamptz,timestamptz,text,boolean,integer,integer)
  from public,anon,authenticated;
grant execute on function public.resource_library_list(uuid,boolean,boolean,boolean,text,text,boolean,text,text,text,timestamptz,timestamptz,text,boolean,integer,integer)
  to service_role;

commit;
