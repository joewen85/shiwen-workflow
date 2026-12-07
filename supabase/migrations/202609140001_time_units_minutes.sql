-- Convert task duration storage from hours to minutes exactly once.
-- health_check stores the durable migration marker used by both SQL and the
-- guarded REST migration script.
do $$
declare
  marker text := 'time-unit-minutes-v1-complete';
begin
  if exists (select 1 from public.health_check where status = marker) then
    return;
  end if;

  insert into public.health_check(status) values ('time-unit-minutes-v1-in-progress');

  alter table public.workflows
    alter column estimated_time type numeric(10, 2)
    using estimated_time::numeric(10, 2);

  update public.workflows
  set
    estimated_time = case
      when estimated_time is null then null
      else round(estimated_time * 60, 2)
    end,
    canvas_data = case
      when canvas_data ? 'activityTask'
        and canvas_data->'activityTask' ? 'estimatedHours'
        and jsonb_typeof(canvas_data->'activityTask'->'estimatedHours') = 'number'
      then jsonb_set(
        jsonb_set(coalesce(canvas_data, '{}'::jsonb), '{timeUnit}', '"minutes"'::jsonb, true),
        '{activityTask,estimatedHours}',
        to_jsonb(round((canvas_data->'activityTask'->>'estimatedHours')::numeric * 60, 2)),
        true
      )
      else jsonb_set(coalesce(canvas_data, '{}'::jsonb), '{timeUnit}', '"minutes"'::jsonb, true)
    end
  where coalesce(canvas_data->>'timeUnit', '') <> 'minutes';

  update public.fixed_works
  set duration = (round(trim(duration)::numeric * 60, 2))::text
  where trim(coalesce(duration, '')) ~ '^[0-9]+([.][0-9]+)?$';

  update public.meeting_registrations
  set duration = (round(trim(duration)::numeric * 60, 2))::text
  where trim(coalesce(duration, '')) ~ '^[0-9]+([.][0-9]+)?$';

  update public.meeting_registers
  set estimated_time = (round(trim(estimated_time)::numeric * 60, 2))::text
  where trim(coalesce(estimated_time, '')) ~ '^[0-9]+([.][0-9]+)?$';

  update public.estimated_time_weights
  set
    hours_from = case when hours_from is null then null else round(hours_from * 60, 2) end,
    hours_to = case when hours_to is null then null else round(hours_to * 60, 2) end;

  update public.health_check
  set status = marker, checked_at = now()
  where status = 'time-unit-minutes-v1-in-progress';
end
$$;

comment on column public.workflows.estimated_time is '预估时间（分钟）';
comment on column public.estimated_time_weights.hours_from is '起始分钟（兼容旧字段名）';
comment on column public.estimated_time_weights.hours_to is '结束分钟（兼容旧字段名）';
