'use client';

const PERSON_HUES = [
  190, 198, 206, 214, 222, 230, 238, 246,
  254, 262, 270, 278, 286, 294, 302, 310,
  318, 326, 334, 174, 182, 202, 242, 282,
];

function normalizePersonKey(value: string) {
  return value.trim().toLocaleLowerCase('zh-CN');
}

export function getStablePersonHue(personKey: string) {
  const key = normalizePersonKey(personKey || '未知人员');
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return PERSON_HUES[(hash >>> 0) % PERSON_HUES.length];
}

export function splitPersonNames(value?: string | null) {
  if (!value) return [];
  return [...new Set(value.split(/[,，、;；]/).map(name => name.trim()).filter(Boolean))];
}

export function PersonBadge({
  name,
  compact = false,
}: {
  name: string;
  compact?: boolean;
}) {
  const displayName = name.trim() || '未知人员';
  const hue = getStablePersonHue(displayName);

  return (
    <span
      className={`inline-flex max-w-[150px] shrink-0 items-center rounded-full border font-semibold leading-none shadow-sm ${
        compact ? 'gap-1 px-1.5 py-0.5 text-[9px]' : 'gap-1.5 px-2 py-1 text-[11px]'
      }`}
      style={{
        color: `hsl(${hue} 78% 78%)`,
        borderColor: `hsl(${hue} 68% 54% / 0.45)`,
        backgroundColor: `hsl(${hue} 68% 48% / 0.18)`,
        boxShadow: `inset 0 1px 0 hsl(${hue} 80% 88% / 0.07)`,
      }}
      title={displayName}
    >
      <span
        className={`${compact ? 'h-1 w-1' : 'h-1.5 w-1.5'} shrink-0 rounded-full`}
        style={{ backgroundColor: `hsl(${hue} 72% 64%)` }}
      />
      <span className="truncate">{displayName}</span>
    </span>
  );
}

export function PersonBadgeList({
  names,
  compact = false,
  emptyText = '-',
  className = '',
}: {
  names: string[];
  compact?: boolean;
  emptyText?: string;
  className?: string;
}) {
  const uniqueNames = [...new Set(names.map(name => name.trim()).filter(Boolean))];
  if (uniqueNames.length === 0) return <span className="text-slate-500">{emptyText}</span>;

  return (
    <span className={`inline-flex min-w-0 flex-wrap items-center gap-1 ${className}`}>
      {uniqueNames.map(name => <PersonBadge key={name} name={name} compact={compact} />)}
    </span>
  );
}
