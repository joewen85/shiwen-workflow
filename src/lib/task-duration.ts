export function formatTaskDuration(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(Number(value)) || Number(value) <= 0) return '时长不确定';
  return Number(value).toLocaleString('zh-CN', { maximumFractionDigits: 3 }) + '分钟';
}
