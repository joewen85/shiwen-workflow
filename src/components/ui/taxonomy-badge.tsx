'use client';

import type { CSSProperties } from 'react';

export type TaxonomyType = 'project' | 'platform';

const PROJECT_HUES = [188, 200, 212, 224, 236, 248, 260, 278];

function stableHue(value: string, hues: number[]) {
  let hash = 2166136261;
  const key = value.trim().toLocaleLowerCase('zh-CN');
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hues[(hash >>> 0) % hues.length];
}

function platformHue(value: string) {
  const name = value.trim().toLocaleLowerCase('zh-CN');
  if (name.includes('天猫')) return 2;
  if (name.includes('京东')) return 350;
  if (name.includes('拼多多')) return 330;
  if (name.includes('抖音')) return 190;
  if (name.includes('小红书')) return 342;
  if (name.includes('得物')) return 168;
  if (name.includes('淘宝')) return 24;
  return stableHue(name || '综合', [198, 210, 222, 234]);
}

export function getTaxonomyBadgeStyle(type: TaxonomyType, value: string): CSSProperties {
  const hue = type === 'platform' ? platformHue(value) : stableHue(value || '未设置项目', PROJECT_HUES);
  const saturation = type === 'platform' ? 62 : 38;
  return {
    color: `hsl(${hue} ${type === 'platform' ? 78 : 65}% 78%)`,
    borderColor: `hsl(${hue} ${saturation}% 54% / 0.42)`,
    backgroundColor: `hsl(${hue} ${saturation}% 44% / ${type === 'platform' ? 0.16 : 0.12})`,
  };
}

export function TaxonomyBadge({
  type,
  value,
  compact = false,
}: {
  type: TaxonomyType;
  value?: string | null;
  compact?: boolean;
}) {
  const label = value?.trim();
  if (!label) return <span className="text-slate-500">-</span>;

  return (
    <span
      className={`inline-flex max-w-[170px] items-center rounded-md border font-medium leading-none ${
        compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-1 text-[11px]'
      }`}
      style={getTaxonomyBadgeStyle(type, label)}
      title={label}
    >
      <span className="truncate">{label}</span>
    </span>
  );
}
