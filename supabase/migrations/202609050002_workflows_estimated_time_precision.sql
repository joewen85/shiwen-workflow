-- 支持任务预估时间为 0 小时，并保留最多 3 位小数。
-- USING 子句兼容当前字段为 integer、numeric 或 decimal 的情况，已有数据不会丢失。
ALTER TABLE public.workflows
  ALTER COLUMN estimated_time TYPE numeric(8, 3)
  USING estimated_time::numeric(8, 3);

COMMENT ON COLUMN public.workflows.estimated_time IS '预估时间（小时），允许 0，最多 3 位小数';
