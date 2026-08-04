export function LiveBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
      style={{ background: 'var(--success-soft)', color: 'var(--success)' }}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ background: 'currentColor', animation: 'pulse 2s ease infinite' }}
      />
      Live
    </span>
  )
}
