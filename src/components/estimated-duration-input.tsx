'use client';

import { useId } from 'react';
import { Input } from '@/components/ui/input';

type Props = {
  value: number | null;
  onChange: (value: number | null) => void;
  className?: string;
};

// null 是明确选择的未知时长；0/空白不是有效的确定时长。
export function EstimatedDurationInput({ value, onChange, className }: Props) {
  const id = useId();
  const unknown = value === null;
  const invalid = !unknown && (!Number.isFinite(value) || Number(value) <= 0);
  return (
    <div className="space-y-1">
      <Input
        id={id}
        type="number"
        min="0.001"
        step="any"
        inputMode="decimal"
        value={unknown || !Number.isFinite(value) ? '' : value}
        disabled={unknown}
        aria-invalid={invalid}
        onChange={(event) => onChange(event.target.value.trim() ? Number(event.target.value) : Number.NaN)}
        placeholder={unknown ? '时长不确定' : '输入大于 0 的分钟数'}
        className={className}
      />
      <label className="flex items-center gap-1 text-xs text-slate-300">
        <input type="checkbox" checked={unknown} onChange={(event) => onChange(event.target.checked ? null : 60)} />
        时长不确定
      </label>
      {invalid && <span className="text-xs text-red-400">请输入大于 0 的分钟数，或选择时长不确定</span>}
    </div>
  );
}
