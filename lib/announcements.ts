'use client'

import confetti from 'canvas-confetti'

// =====================================================================
// 📣 ประกาศป๊อปอัปตอนเด็กเข้าสู่ระบบ — ตัวช่วยกลาง
//   ธีมใช้สีแบบ inline (ไม่พึ่ง Tailwind JIT) จึงแสดงถูกต้องแน่นอนไม่ว่าตั้งค่า Tailwind แบบไหน
// =====================================================================

export type ThemeKey = 'monster' | 'gold' | 'rocket' | 'party' | 'forest' | 'night'
export type Frequency = 'once' | 'daily' | 'every_login'

export type AnnouncementItem = {
  id: string
  title: string
  body: string
  hero_emoji: string
  theme: ThemeKey
  cta_label: string | null
  cta_path: string | null
  frequency: Frequency
  priority?: number
}

export type AdminAnnouncement = AnnouncementItem & {
  starts_at: string | null
  ends_at: string | null
  audience_groups: string[] | null
  priority: number
  is_active: boolean
  viewers: number
  created_at: string
}

export const THEMES: Record<ThemeKey, { label: string; bg: string; btn: string; floats: string[] }> = {
  monster: { label: '👹 ปีศาจ', bg: 'linear-gradient(135deg,#6d28d9 0%,#c026d3 55%,#f43f5e 100%)', btn: '#7e22ce', floats: ['👹', '⚔️', '🪙', '✨', '💥'] },
  gold: { label: '🪙 เหรียญทอง', bg: 'linear-gradient(135deg,#f59e0b 0%,#f97316 55%,#ef4444 100%)', btn: '#c2410c', floats: ['🪙', '💰', '⭐', '✨'] },
  rocket: { label: '🚀 จรวด', bg: 'linear-gradient(135deg,#4f46e5 0%,#2563eb 50%,#06b6d4 100%)', btn: '#3730a3', floats: ['🚀', '⭐', '🌟', '✨'] },
  party: { label: '🎉 ปาร์ตี้', bg: 'linear-gradient(135deg,#ec4899 0%,#f472b6 40%,#fbbf24 100%)', btn: '#be185d', floats: ['🎉', '🎈', '🎊', '✨'] },
  forest: { label: '🍀 ป่าสดใส', bg: 'linear-gradient(135deg,#059669 0%,#10b981 50%,#84cc16 100%)', btn: '#047857', floats: ['🍀', '🌟', '🦋', '✨'] },
  night: { label: '🌙 ราตรี', bg: 'linear-gradient(135deg,#0f172a 0%,#312e81 55%,#7c3aed 100%)', btn: '#4c1d95', floats: ['🌙', '⭐', '✨', '🌠'] },
}

export const FREQUENCIES: { key: Frequency; label: string; desc: string }[] = [
  { key: 'daily', label: '📅 ครั้งแรกของวัน', desc: 'เด็กเห็นวันละครั้ง ตอนเข้าเว็บครั้งแรกของวัน (นับตามเวลาไทย)' },
  { key: 'every_login', label: '🔁 ทุกครั้งที่เข้าสู่ระบบ', desc: 'เห็นทุกครั้งที่เข้าเว็บใหม่ (ปิดแท็บแล้วเปิดใหม่ก็เห็นอีก)' },
  { key: 'once', label: '1️⃣ ครั้งเดียวต่อคน', desc: 'เห็นครั้งเดียวแล้วไม่แสดงอีก เหมาะกับประกาศเปิดตัว' },
]

// ปุ่มพาไปหน้าต่างๆ ที่เลือกได้เร็ว (พิมพ์ลิงก์เองได้ แต่ต้องเป็นหน้าในเว็บที่ขึ้นต้นด้วย /)
export const CTA_PRESETS = [
  { label: 'เกมล่าปีศาจ (เล่นคนเดียว)', path: '/monster' },
  { label: 'เกมเล่นกับเพื่อน', path: '/monster/multi' },
  { label: 'คุยกับครู', path: '/chat' },
  { label: 'ตู้จดหมาย', path: '/mailbox' },
  { label: 'หน้าหลัก', path: '/dashboard' },
]

export const EMOJI_PICKS = ['👹', '⚔️', '🪙', '🎮', '🚀', '🎉', '🏆', '⭐', '🎁', '👩‍🏫', '🔥', '📣']

export const TEMPLATES: { name: string; data: Partial<Draft> }[] = [
  {
    name: '👹 เกมล่าปีศาจเลขคณิต',
    data: {
      title: 'เกมล่าปีศาจเลขคณิตมาแล้ว!',
      body: 'ตอนนี้เล่นเกมล่าปีศาจเลขคณิตเพื่อเก็บเหรียญได้แล้วนะ! ตอบโจทย์ให้ถูกเพื่อปราบปีศาจ แล้วรับเหรียญเต็มกระเป๋า',
      hero_emoji: '👹',
      theme: 'monster',
      cta_label: 'ไปล่าปีศาจ!',
      cta_path: '/monster',
      frequency: 'daily',
      priority: '10',
    },
  },
  {
    name: '🎮 ชวนเพื่อนเล่นด้วยกัน',
    data: {
      title: 'ชวนเพื่อนมาเล่นด้วยกัน!',
      body: 'เกมหลายคนเปิดแล้ว สร้างห้อง แล้วส่งรหัสชวนเพื่อนในห้องเรียนมาลุยด้วยกันได้เลย',
      hero_emoji: '🎮',
      theme: 'rocket',
      cta_label: 'ไปเล่นกับเพื่อน',
      cta_path: '/monster/multi',
      frequency: 'daily',
      priority: '5',
    },
  },
  {
    name: '👩‍🏫 ติดโจทย์ ถามครูได้',
    data: {
      title: 'ติดโจทย์? ถามครูได้เลย!',
      body: 'กดปุ่มคุยกับครูได้ทุกเมื่อ ถ้าครูออนไลน์จะตอบทันที ถ้าไม่อยู่ก็ฝากข้อความไว้ได้',
      hero_emoji: '👩‍🏫',
      theme: 'forest',
      cta_label: 'คุยกับครู',
      cta_path: '/chat',
      frequency: 'once',
      priority: '0',
    },
  },
  {
    name: '📣 ประกาศทั่วไป',
    data: { title: '', body: '', hero_emoji: '📣', theme: 'party', cta_label: '', cta_path: '', frequency: 'daily', priority: '0' },
  },
]

// ค่าในฟอร์มของหน้าแอดมิน
export type Draft = {
  id: string | null
  title: string
  body: string
  hero_emoji: string
  theme: ThemeKey
  cta_label: string
  cta_path: string
  frequency: Frequency
  starts_at: string // รูปแบบ datetime-local
  ends_at: string
  groups: string[]
  priority: string
  is_active: boolean
}

export const emptyDraft = (): Draft => ({
  id: null,
  title: '',
  body: '',
  hero_emoji: '📣',
  theme: 'monster',
  cta_label: '',
  cta_path: '',
  frequency: 'daily',
  starts_at: '',
  ends_at: '',
  groups: [],
  priority: '0',
  is_active: true,
})

// ลิงก์ของปุ่มต้องเป็นหน้าในเว็บเท่านั้น (กันลิงก์ภายนอก/javascript:)
export const isSafePath = (p: string | null | undefined): p is string =>
  !!p && /^\/[A-Za-z0-9/_?=&.-]*$/.test(p) && !p.startsWith('//')

const pad = (n: number) => String(n).padStart(2, '0')
export const toLocalInput = (iso: string | null): string => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export const fromLocalInput = (v: string): string => (v ? new Date(v).toISOString() : '')

// ประกาศขึ้นจอ: ยิงคอนเฟตติจากสองข้าง (ข้ามถ้าผู้ใช้ตั้งค่าลดแอนิเมชัน)
export const fireConfetti = () => {
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    confetti({ particleCount: 100, spread: 75, startVelocity: 45, origin: { x: 0.15, y: 0.75 } })
    confetti({ particleCount: 100, spread: 75, startVelocity: 45, origin: { x: 0.85, y: 0.75 } })
    setTimeout(() => confetti({ particleCount: 70, spread: 100, origin: { x: 0.5, y: 0.35 } }), 350)
  } catch {
    /* ไม่เป็นไร */
  }
}
