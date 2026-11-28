interface AvatarProps {
  name: string;
  isOnline?: boolean;
  isOwner?: boolean;
  size?: 'sm' | 'md';
}

const COLORS = [
  'bg-indigo-600 text-white',
  'bg-emerald-600 text-white',
  'bg-amber-600 text-white',
  'bg-rose-600 text-white',
  'bg-cyan-600 text-white',
  'bg-violet-600 text-white',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function getColorClass(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return COLORS[Math.abs(hash) % COLORS.length]!;
}

export function Avatar({ name, isOnline, isOwner, size = 'md' }: AvatarProps) {
  const sizeClass = size === 'sm' ? 'h-7 w-7 text-xs' : 'h-9 w-9 text-xs';

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      title={`${name}${isOwner ? ' (Owner)' : ''}${isOnline ? ' • Online' : ' • Offline'}`}
    >
      <div
        className={`${sizeClass} ${getColorClass(name)} rounded-full font-semibold flex items-center justify-center ring-2 ring-white dark:ring-slate-900 select-none`}
      >
        {getInitials(name)}
      </div>
      {typeof isOnline === 'boolean' && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${
            isOnline ? 'bg-emerald-500' : 'bg-slate-400'
          }`}
        />
      )}
    </div>
  );
}
