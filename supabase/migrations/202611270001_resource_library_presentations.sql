begin;

update storage.buckets
set file_size_limit = greatest(file_size_limit, 20971520),
    allowed_mime_types = array(
      select distinct mime
      from unnest(coalesce(allowed_mime_types, '{}') || array[
        'image/png','image/jpeg','image/webp','image/gif',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      ]) as types(mime)
    )
where id = 'resource-library';

drop function public.resource_library_list(uuid,boolean,boolean,boolean,text,text,boolean,text,text,text,
  timestamptz,timestamptz,text,boolean,integer,integer);

create function public.resource_library_list(
  folder_id uuid, all_folders boolean, in_trash boolean, folders_only boolean, item_kind text,
  q text, exact boolean, tag text, entered_by text,
  date_field text, from_date timestamptz, to_date timestamptz,
  sort_field text, ascending_order boolean, page_offset integer, page_size integer
)
returns table(id uuid,parent_id uuid,parent jsonb,kind text,name text,tags text[],note text,creator text,
  modifier text,created_at timestamptz,updated_at timestamptz,bytes integer,object_key text,media_type text)
language sql stable set search_path = public, pg_temp as $$
  select e.id,e.parent_id,jsonb_build_object('name',p.name),e.kind,e.name,e.tags,e.note,e.creator,e.modifier,
    e.created_at,e.updated_at,e.bytes,e.object_key,e.media_type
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
