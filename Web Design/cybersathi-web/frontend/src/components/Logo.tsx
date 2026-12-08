import { useId } from 'react'

/** CyberSathi mark: a shield holding a four-point "companion" spark. */
export function Logo({ size = 44 }: { size?: number }) {
  const id = useId().replace(/:/g, '')
  return <svg className="logo-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={`bg-${id}`} x1="6" y1="4" x2="42" y2="46" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#2a9077" />
        <stop offset="1" stopColor="#0d4a3f" />
      </linearGradient>
      <linearGradient id={`shine-${id}`} x1="24" y1="0" x2="24" y2="26" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="#fff" stopOpacity=".28" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
    </defs>
    <rect width="48" height="48" rx="14" fill={`url(#bg-${id})`} />
    <rect width="48" height="26" rx="14" fill={`url(#shine-${id})`} />
    <path d="M24 9.5 35 13.6v9.1c0 7.3-4.6 12.6-11 15.3-6.4-2.7-11-8-11-15.3v-9.1L24 9.5Z" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" />
    <path d="M24 17.2c.5 3.4 1.7 4.6 5.1 5.1-3.4.5-4.6 1.7-5.1 5.1-.5-3.4-1.7-4.6-5.1-5.1 3.4-.5 4.6-1.7 5.1-5.1Z" fill="#c8f5e6" />
  </svg>
}
