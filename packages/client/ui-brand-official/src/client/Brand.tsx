import type { SidebarBrandMarkOwnerProps } from '@deepseek-ai/dsh-client-ui-sidebar/client'

/** CactusCode mark: a simple cactus glyph drawn inline, no upstream artwork. */
export function OfficialBrandMark({ size }: SidebarBrandMarkOwnerProps) {
  const s = size ?? 24
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" role="img" aria-label="CactusCode">
      <rect x="10" y="3" width="4" height="15" rx="2" fill="#3da35d" />
      <rect x="4" y="8" width="3" height="7" rx="1.5" fill="#3da35d" />
      <rect x="4" y="12" width="7" height="3" rx="1.5" fill="#3da35d" />
      <rect x="17" y="6" width="3" height="7" rx="1.5" fill="#3da35d" />
      <rect x="13" y="10" width="7" height="3" rx="1.5" fill="#3da35d" />
      <rect x="7" y="19" width="10" height="3" rx="1" fill="#b07a45" />
    </svg>
  )
}

/** CactusCode wordmark. */
export function OfficialBrandName() {
  return <span style={{ fontWeight: 700, letterSpacing: 0.2 }}>CactusCode</span>
}
