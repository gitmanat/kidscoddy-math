'use client'

/**
 * AdventureMap.tsx — แผนที่ผจญภัยปราบอสูร (KidsCoddy)
 *
 *  - ด่านเรียงเป็นเส้นทางคดเคี้ยว แบ่งเป็นโซนธีมต่างกัน แต่ละโซนปิดท้ายด้วยบอส
 *  - สถานะด่าน: ผ่านแล้ว (เขียว) · ด่านถัดไป (กะพริบ + ตัวละครของเด็กยืนอยู่) · เล่นได้ · ล็อก (ต้องถึงเลเวล)
 *  - เพื่อนที่พิชิตด่านแล้วจะยืนอยู่ข้างด่านนั้น (ซ้อนทับกัน แสดงทุกคน) — ส่งผ่าน prop clearedBy
 *    และ "ตัวเราเอง" ก็ยืนอยู่ด้านหน้าสุดของกลุ่มในด่านที่เราพิชิตแล้วด้วย (กรอบสีชมพู) แม้ไม่ได้อยู่ใน clearedBy
 *  - ชนะด่านแล้วกลับมาที่แผนที่ ตัวละครจะเดินจากด่านเดิมไปด่านใหม่ พร้อมเอฟเฟกต์ปลดล็อก
 *  - แตะด่านเพื่อเปิดรายละเอียด (ให้หน้าหลักเป็นคนแสดง) — ไม่มีการเรียกฐานข้อมูลในไฟล์นี้
 *
 * ข้อมูลที่ใช้จาก stages (ตามที่หน้าเลือกด่านเดิมมีอยู่แล้ว): id, name, emoji, min_player_level, wins
 * ถ้าฐานข้อมูลมีฟิลด์ is_boss จะใช้ฟิลด์นั้น ถ้าไม่มี ด่านสุดท้ายของแต่ละโซนจะเป็นบอสโดยอัตโนมัติ
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { AvatarDisplay } from '@/components/AvatarDisplay'
import { CoinIcon } from '@/components/CoinIcon'

type MapStage = {
  id: string | number
  name: string
  emoji: string
  min_player_level: number
  wins?: number
  is_boss?: boolean
  /** ถ้าใส่ = ด่านนี้ถูกล็อกด้วยเหตุผลอื่นนอกจากเลเวล (เช่น 'หมดเขต') และจะแสดงข้อความนี้แทน Lv. */
  lock_reason?: string
  /** ถ้าส่งมา = แสดงชื่อด่านเต็มๆ + เหรียญ/XP ใต้ด่านเพื่อสร้างแรงจูงใจ (ใช้ในแผนที่ภารกิจ) */
  reward_coins?: number
  reward_xp?: number
  /** ความคืบหน้าในด่าน (ทำไปกี่ข้อจากทั้งหมด) — แสดงใต้ด่านที่ยังไม่ผ่าน */
  progress?: { done: number; total: number }
}

type Props = {
  stages: MapStage[]
  level: number
  student: any
  onSelect: (stage: any) => void
  /** ดาวรายด่าน จาก monster_stage_stars: { [stage_id]: { stars: 1..3 } } (ไม่ส่ง = ไม่แสดงดาว) */
  stars?: Record<string, { stars: number }> | null
  /** คนที่พิชิตแต่ละด่านแล้ว: { [stage_id]: user[] } (ผู้ใช้ปัจจุบันจะถูกนำมาไว้หน้าสุดของกลุ่มให้เอง ไม่ซ้ำ) — ไม่ส่ง = ไม่แสดง */
  clearedBy?: Record<string, any[]> | null
  onSfx?: (name: 'whoosh' | 'combo' | 'tick') => void
  /** true = ขยายขนาดด่าน/ระยะห่างตามความกว้างของจอ (จอใหญ่ได้แผนที่ใหญ่ขึ้น) — ไม่ส่ง = ขนาดเดิมทุกอย่าง */
  responsive?: boolean
  /** ด่านที่เล่นล่าสุด: ตัวละครจะไปยืนที่ด่านนี้ (ถ้ายังไม่ผ่าน) หรือเดินไปด่านถัดไป (ถ้าผ่านแล้ว) — ไม่ส่ง = ยืนที่ด่านแรกที่ยังไม่ผ่านเหมือนเดิม */
  currentId?: string | number | null
  /** true = เส้นสีเขียวเฉพาะช่วงระหว่างด่านที่ "ผ่านทั้งสองด่าน" เท่านั้น (ใช้กับแผนที่ที่เล่นข้ามด่านได้) */
  strictPath?: boolean
  /** true = โหมดชิด: ระยะห่างแนวตั้งคำนวณจากความสูงจริงของป้ายใต้ด่าน ไม่ขยายตามความกว้างจอ (ใช้กับแผนที่ที่ต้องการเห็นภาพรวมเยอะๆ) — ไม่ส่ง = เหมือนเดิม */
  compact?: boolean
}

type Theme = { name: string; icon: string; bg: string; deco: string[]; text: string }
const THEMES: Theme[] = [
  { name: 'ทุ่งเริ่มต้น', icon: '🌿', bg: 'linear-gradient(180deg,#dcfce7,#bbf7d0)', deco: ['🌳', '🌼', '🍄', '🦋'], text: '#166534' },
  { name: 'ทะเลทรายร้อน', icon: '🏜️', bg: 'linear-gradient(180deg,#fef3c7,#fde68a)', deco: ['🌵', '🐪', '🏺', '☀️'], text: '#92400e' },
  { name: 'ภูเขาน้ำแข็ง', icon: '❄️', bg: 'linear-gradient(180deg,#e0f2fe,#bae6fd)', deco: ['⛄', '🌲', '🧊', '❄️'], text: '#075985' },
  { name: 'ภูเขาไฟเดือด', icon: '🌋', bg: 'linear-gradient(180deg,#fee2e2,#fdba74)', deco: ['🔥', '🪨', '🌋', '💨'], text: '#9a3412' },
  { name: 'ปราสาทจอมมาร', icon: '🏰', bg: 'linear-gradient(180deg,#e9d5ff,#c4b5fd)', deco: ['🦇', '🕯️', '💀', '🌙'], text: '#581c87' },
]
const ROMAN = ['', '', 'II', 'III', 'IV', 'V', 'VI']

const STEP = 112
const ZONE_GAP = 64
const FIRST_Y = 112
const NODE = 62
const BOSS = 84

// กลุ่มอวาตาร์ที่ยืนอยู่ด้วยกัน — ซ้อนทับกันเล็กน้อย แสดง "ทุกคน" (ห่อขึ้นแถวใหม่เมื่อเกิน perRow คน)
const AV = 32
const AV_OVERLAP = 11
function MiniAvatars({ users, perRow = 6, meId, onClick }: { users: any[]; perRow?: number; meId?: string; onClick?: () => void }) {
  const cols = Math.min(users.length, perRow)
  return (
    <div className="flex flex-wrap items-center cursor-pointer" style={{ width: cols * (AV - AV_OVERLAP) + AV_OVERLAP, paddingLeft: AV_OVERLAP, rowGap: 2 }} onClick={onClick}>
      {users.map((u, i) => (
        <span
          key={u.id ?? i}
          title={u.display_name || 'นักเรียน'}
          className={`am-anim relative shrink-0 rounded-full overflow-hidden border-2 bg-white shadow ${meId != null && u.id === meId ? 'border-fuchsia-500' : 'border-white'}`}
          style={{ width: AV, height: AV, marginLeft: -AV_OVERLAP, zIndex: meId != null && u.id === meId ? 2 : undefined, animation: `am-idle 2.4s ease-in-out ${(i % 6) * 0.3}s infinite` }}
        >
          <AvatarDisplay user={u} size="xs" />
        </span>
      ))}
    </div>
  )
}

// ───── โหมดชิด (compact): คำนวณตำแหน่งด่านจาก "ความสูงจริงของป้ายใต้ด่าน" แทนการใช้ระยะคงที่ × ความกว้างจอ ─────
// ด่านที่อยู่คนละฝั่งซ้าย-ขวาพอ (ไม่ทับกันในแนวนอน) จะขยับเข้าใกล้กันในแนวตั้งได้ ด่านที่ซ้อนกันจะถูกกันไม่ให้ทับ
type CompactResult = {
  pts: { x: number; y: number; zone: number; boss: boolean }[]
  zones: { zone: number; top: number; bottom: number; first: number; last: number }[]
  height: number
  hs: number[]
}
function computeCompactLayout(args: {
  stages: MapStage[]
  level: number
  student: any
  stars?: Record<string, { stars: number }> | null
  clearedBy?: Record<string, any[]> | null
  zoneSize: number
  total: number
  W: number
}): CompactResult {
  const { stages, level, student, stars, clearedBy, zoneSize, total, W } = args
  const GAP = 12 // ช่องว่างขั้นต่ำระหว่างป้ายของสองด่านที่ซ้อนกัน
  const MIN_STEP = 90 // ระยะแนวตั้งขั้นต่ำระหว่างด่านติดกัน (กันเส้นทางแออัด)
  const ZONE_PAD = 44 // พื้นที่ป้ายชื่อโซนเหนือด่านแรกของโซน
  const TOP_PAD = 76 // ป้ายโซน + ป้าย "จุดเริ่มต้น" ด้านบนสุดของแผนที่
  const SIDE = 80 // ครึ่งความกว้างของป้ายใต้ด่าน (max 160px)
  const px = (x: number) => (x * W) / 100

  const rows = stages.map((s, i) => {
    const boss = s.is_boss ?? (i % zoneSize === zoneSize - 1 && (zoneSize >= 3 || i === total - 1))
    const x = boss ? 50 : 50 + 25 * Math.sin(i * 1.35 + 0.6)
    const size = boss ? BOSS : NODE
    const cleared = (s.wins || 0) > 0
    const locked = level < s.min_player_level || !!s.lock_reason
    const friends = (clearedBy?.[String(s.id)] || []).filter((u: any) => u && u.id !== student?.id).length
    const standing = friends + (cleared && student ? 1 : 0)

    // ความสูงของบล็อกด่าน (ปุ่มวงกลม + ป้ายชื่อ + รางวัล + ความคืบหน้า + ดาว) — ประเมินแบบเผื่อไว้เล็กน้อย
    let h = size
    h += (s.name || '').length > 20 ? 40 : 25
    if (locked) h += 16
    if (s.reward_coins != null || s.reward_xp != null) h += 26
    if (!cleared && s.progress && s.progress.total > 0) h += s.progress.done > 0 ? 34 : 20
    if (boss && !locked) h += 16
    if (cleared && stars?.[String(s.id)]?.stars != null) h += 14
    if (cleared && (s.wins || 0) > 1) h += 16

    const up = h / 2 + (boss ? 20 : 6) // เผื่อมงกุฎ/เลขด่านที่ยื่นเหนือปุ่ม
    const down = h / 2
    // กลุ่มอวาตาร์ที่ยืนข้างด่าน (ด้านที่ใกล้กลางจอ) ทำให้ด้านนั้นกว้างขึ้น
    const inner = standing > 0 ? size / 2 + 6 + Math.min(standing, 6) * 21 + 22 : 0
    const left = Math.max(SIDE, x > 50 ? inner : 0)
    const right = Math.max(SIDE, x <= 50 ? inner : 0)
    return { boss, x, h, up, down, left, right }
  })

  const ys: number[] = []
  const zoneMaxBottom: number[] = []
  const zoneMinTop: number[] = []
  const pts: CompactResult['pts'] = []

  rows.forEach((r, i) => {
    const zone = Math.floor(i / zoneSize)
    let y = i === 0 ? 0 : ys[i - 1] + MIN_STEP
    for (let j = Math.max(0, i - 8); j < i; j++) {
      const a = rows[j]
      const dx = px(r.x) - px(a.x)
      const overlap = dx >= 0 ? dx < a.right + r.left + 8 : -dx < a.left + r.right + 8
      if (overlap) y = Math.max(y, ys[j] + a.down + GAP + r.up)
    }
    y = Math.max(y, zone === 0 ? TOP_PAD + r.up : (zoneMaxBottom[zone - 1] ?? 0) + ZONE_PAD + r.up)
    ys[i] = y
    zoneMaxBottom[zone] = Math.max(zoneMaxBottom[zone] ?? -Infinity, y + r.down + 20)
    zoneMinTop[zone] = Math.min(zoneMinTop[zone] ?? Infinity, y - r.up - ZONE_PAD)
    pts.push({ x: r.x, y, zone, boss: r.boss })
  })

  const zoneCount = Math.ceil(stages.length / zoneSize)
  const maxBottom = Math.max(...rows.map((r, i) => ys[i] + r.down))
  const height = maxBottom + 84 // เผื่อป้าย "ปลายทาง" ด้านล่าง
  const zones: CompactResult['zones'] = []
  for (let z = 0; z < zoneCount; z++) {
    const first = z * zoneSize
    const last = Math.min(stages.length - 1, first + zoneSize - 1)
    zones.push({
      zone: z,
      top: z === 0 ? 0 : zoneMinTop[z],
      bottom: z === zoneCount - 1 ? height : zoneMinTop[z + 1], // พื้นหลังโซนต่อกันพอดี ไม่มีรอยแยก
      first,
      last,
    })
  }
  return { pts, zones, height, hs: rows.map((r) => r.h) }
}

// จำว่าเด็กแต่ละคนเคยอยู่ด่านไหน เพื่อเล่นแอนิเมชันเดินไปด่านใหม่ตอนกลับมาที่แผนที่
const lastFrontier: Record<string, string> = {}

export default function AdventureMap({ stages, level, student, onSelect, onSfx, stars, clearedBy, responsive, currentId, strictPath, compact: compactProp }: Props) {
  // ตัวคูณพื้นที่แผนที่ (ระยะห่างด่าน/โซน/ฉากตกแต่ง): กว้าง ≤480px = 1 (เหมือนเดิม), กว้างขึ้นขยายสูงสุด 2.2 เท่า — ขนาดไอคอนด่านไม่เปลี่ยน
  const wrapRef = useRef<HTMLDivElement>(null)
  const [k, setK] = useState(1)
  const [W, setW] = useState(480) // ความกว้างจริงของแผนที่ (px) ใช้ในโหมดชิดเพื่อเช็กว่าด่านซ้อนกันในแนวนอนหรือไม่
  useEffect(() => {
    if (!responsive) setK(1)
    if (!responsive && !compactProp) return
    const el = wrapRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => {
      const w = e.contentRect.width
      setW(w)
      if (responsive) setK(Math.min(2.2, Math.max(1, w / 480)))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [responsive, compactProp])
  const NODE_S = NODE // ไอคอนด่านคงขนาดเดิม
  const BOSS_S = BOSS
  // โหมดแสดงรางวัลใต้ด่าน: เพิ่มระยะห่างแนวตั้งให้พอดีกับป้ายหัวข้อ + รางวัล
  const rich = stages.some((s) => s.reward_coins != null || s.reward_xp != null)
  const stepBase = rich ? STEP + 54 : STEP
  const compact = !!compactProp && rich // โหมดชิดใช้ได้เมื่อมีป้ายรางวัลใต้ด่าน (หน้าแผนที่ภารกิจ)
  const sc = k // alias (ในลูปตกแต่งมีตัวแปร k ของมันเอง)

  const total = stages.length
  const zoneSize = total <= 5 ? Math.max(1, total) : total <= 9 ? 3 : 5

  const info = useMemo(() => {
    const cleared = stages.map((s) => (s.wins || 0) > 0)
    const locked = stages.map((s) => level < s.min_player_level || !!s.lock_reason)
    const frontier = stages.findIndex((_, i) => !cleared[i] && !locked[i])
    let marker = frontier
    if (marker < 0) {
      // ผ่านครบเท่าที่เลเวลถึง หรือผ่านหมดทุกด่าน -> ยืนที่ด่านที่ผ่านล่าสุด
      for (let i = stages.length - 1; i >= 0; i--) {
        if (cleared[i]) {
          marker = i
          break
        }
      }
      if (marker < 0) marker = 0
    }
    const clearedCount = cleared.filter(Boolean).length
    // ถ้ารู้ด่านที่เล่นล่าสุด -> ตัวละครไปยืนที่นั่น (ถ้าผ่านแล้วให้ไปด่านถัดไปที่ยังไม่ผ่าน)
    let focus = frontier
    if (currentId != null) {
      const ci = stages.findIndex((s) => String(s.id) === String(currentId))
      if (ci >= 0 && !locked[ci]) {
        if (!cleared[ci]) marker = ci
        else {
          const nx = stages.findIndex((_, i) => i > ci && !cleared[i] && !locked[i])
          marker = nx >= 0 ? nx : ci
        }
        focus = cleared[marker] ? -1 : marker
      }
    }
    return { cleared, locked, frontier, focus, marker, clearedCount }
  }, [stages, level, currentId])

  const layout = useMemo(() => {
    if (compact) return computeCompactLayout({ stages, level, student, stars, clearedBy, zoneSize, total, W })
    const pts: { x: number; y: number; zone: number; boss: boolean }[] = []
    let y = FIRST_Y * k
    stages.forEach((s, i) => {
      const zone = Math.floor(i / zoneSize)
      if (i > 0 && i % zoneSize === 0) y += ZONE_GAP * k
      const boss = s.is_boss ?? (i % zoneSize === zoneSize - 1 && (zoneSize >= 3 || i === total - 1))
      const x = boss ? 50 : 50 + 25 * Math.sin(i * 1.35 + 0.6)
      pts.push({ x, y, zone, boss })
      y += (boss ? stepBase + 12 : stepBase) * k
    })
    const zones: { zone: number; top: number; bottom: number; first: number; last: number }[] = []
    pts.forEach((p, i) => {
      const z = zones[p.zone]
      if (!z) zones[p.zone] = { zone: p.zone, top: p.y - 90 * k, bottom: p.y + (rich ? 130 : 66) * k, first: i, last: i }
      else {
        z.bottom = p.y + (rich ? 130 : 66) * k
        z.last = i
      }
    })
    const height = (pts.length ? pts[pts.length - 1].y : FIRST_Y * k) + 130 * k
    return { pts, zones, height, hs: [] as number[] }
  }, [stages, zoneSize, total, k, rich, compact, level, student, stars, clearedBy, W])

  // ───── ตำแหน่งตัวละคร + แอนิเมชันเดินไปด่านใหม่ ─────
  const userKey = String(student?.id ?? 'me')
  const [markerIdx, setMarkerIdx] = useState(info.marker)
  const [unlocked, setUnlocked] = useState<number | null>(null)
  const [stamped, setStamped] = useState<number | null>(null)
  const nodeRefs = useRef<(HTMLDivElement | null)[]>([])
  const [offscreen, setOffscreen] = useState(false)

  useEffect(() => {
    if (!stages.length) return
    const targetId = String(stages[info.marker]?.id)
    const prevId = lastFrontier[userKey]
    const prevIdx = prevId != null ? stages.findIndex((s) => String(s.id) === prevId) : -1
    lastFrontier[userKey] = targetId
    if (prevIdx >= 0 && prevIdx < info.marker) {
      // เพิ่งชนะ -> เริ่มที่ด่านเดิม แล้วเดินไปด่านใหม่
      setMarkerIdx(prevIdx)
      setStamped(prevIdx)
      const t1 = setTimeout(() => {
        onSfx?.('whoosh')
        setMarkerIdx(info.marker)
      }, 800)
      const t2 = setTimeout(() => {
        setUnlocked(info.marker)
        onSfx?.('combo')
      }, 2000)
      const t3 = setTimeout(() => {
        setUnlocked(null)
        setStamped(null)
      }, 3600)
      return () => {
        clearTimeout(t1)
        clearTimeout(t2)
        clearTimeout(t3)
      }
    }
    setMarkerIdx(info.marker)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info.marker, stages.length])

  // เลื่อนหน้าจอไปหาด่านปัจจุบันเมื่อมันอยู่ไกลจากจอ
  useEffect(() => {
    const el = nodeRefs.current[info.marker]
    if (!el) return
    const t = setTimeout(() => {
      const r = el.getBoundingClientRect()
      if (r.top > window.innerHeight * 0.85 || r.bottom < 0) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 450)
    return () => clearTimeout(t)
  }, [info.marker, stages.length])

  // แสดงปุ่ม "ไปด่านของฉัน" เมื่อด่านปัจจุบันอยู่นอกจอ
  useEffect(() => {
    const el = nodeRefs.current[info.marker]
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setOffscreen(!e.isIntersecting), { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [info.marker, stages.length])

  if (!stages.length) return null

  const { pts, zones, height, hs } = layout
  const cur = stages[info.marker]
  const curZone = pts[info.marker]?.zone ?? 0
  const pct = Math.round((info.clearedCount / total) * 100)
  const starOf = (id: string | number) => stars?.[String(id)]?.stars
  const starsHave = stages.reduce((sum, s) => sum + (starOf(s.id) || 0), 0)

  // เส้นทาง: ทั้งหมด (ประเทียบเส้นประ) + ส่วนที่เดินผ่านแล้ว (เขียว)
  const seg = (a: number, b: number) => {
    const A = pts[a]
    const B = pts[b]
    const my = (B.y - A.y) * 0.55
    return `C ${A.x} ${A.y + my} ${B.x} ${B.y - my} ${B.x} ${B.y}`
  }
  let allD = ''
  let doneD = ''
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) {
      allD += `M ${pts[0].x} ${pts[0].y} `
      doneD += `M ${pts[0].x} ${pts[0].y} `
    } else {
      allD += seg(i - 1, i) + ' '
      if (strictPath) {
        // เขียวเฉพาะช่วงที่ผ่านทั้งสองด่าน — ข้ามด่านไปทำ ช่วงที่ข้ามจะไม่เขียว
        if (info.cleared[i - 1] && info.cleared[i]) doneD += `M ${pts[i - 1].x} ${pts[i - 1].y} ${seg(i - 1, i)} `
      } else if (i <= info.marker) doneD += seg(i - 1, i) + ' '
    }
  }
  const marchD = info.focus > 0 && (!strictPath || info.cleared[info.focus - 1]) ? `M ${pts[info.focus - 1].x} ${pts[info.focus - 1].y} ${seg(info.focus - 1, info.focus)}` : ''

  const themeOf = (z: number) => THEMES[z % THEMES.length]
  const zoneName = (z: number) => {
    const th = themeOf(z)
    const n = Math.floor(z / THEMES.length) + 1
    return n > 1 ? `${th.name} ${ROMAN[n] || n}` : th.name
  }

  return (
    <div ref={wrapRef} className="space-y-3">
      <style>{`
        @keyframes am-pulse{0%,100%{box-shadow:0 0 0 0 rgba(217,70,239,.55)}50%{box-shadow:0 0 0 14px rgba(217,70,239,0)}}
        @keyframes am-bounce{0%,100%{transform:translate(-50%,0)}50%{transform:translate(-50%,-8px)}}
        @keyframes am-march{to{stroke-dashoffset:-24}}
        @keyframes am-pop{0%{transform:scale(.6);opacity:0}60%{transform:scale(1.25);opacity:1}100%{transform:scale(1)}}
        @keyframes am-spark{0%{transform:translate(0,0) scale(.4);opacity:1}100%{transform:translate(var(--sx),var(--sy)) scale(1.1);opacity:0}}
        @keyframes am-idle{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
        @keyframes am-sway{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-4px) rotate(3deg)}}
        @keyframes am-glow{0%,100%{filter:drop-shadow(0 0 4px rgba(244,63,94,.5))}50%{filter:drop-shadow(0 0 14px rgba(244,63,94,.95))}}
        @media (prefers-reduced-motion: reduce){.am-anim{animation:none!important}}
      `}</style>

      {/* สรุปความคืบหน้า */}
      <div className="bg-white/95 rounded-3xl border-2 border-purple-200 p-4 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-black text-gray-800">
            🗺️ แผนที่ผจญภัย • พิชิตแล้ว {info.clearedCount}/{total} ด่าน
          </p>
          <span className="text-xs font-black text-purple-700">{stars ? `⭐ ${starsHave}/${total * 3}` : `${pct}%`}</span>
        </div>
        <div className="h-3 rounded-full bg-purple-100 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-[11px] font-bold text-gray-500">
          {info.focus >= 0
            ? `📍 ด่านถัดไป: ${cur.emoji} ${cur.name} • ${themeOf(curZone).icon} ${zoneName(curZone)}`
            : info.clearedCount >= total
              ? '🌟 พิชิตครบทุกด่านแล้ว! สุดยอดนักล่าอสูร'
              : stages.some((s) => s.lock_reason)
                ? '🔒 ด่านถัดไปยังไม่เปิด รอคุณครูปลดล็อกนะ'
                : '🔒 ด่านต่อไปต้องเลเวลสูงขึ้น เล่นด่านเดิมเพื่อสะสม XP ได้เลย'}
        </p>
      </div>

      {/* ตัวแผนที่ */}
      <div className="relative rounded-[2rem] overflow-hidden border-2 border-white shadow-lg bg-emerald-50" style={{ height }}>
        {/* พื้นหลังแต่ละโซน */}
        {zones.map((z) => {
          const th = themeOf(z.zone)
          const doneZone = Array.from({ length: z.last - z.first + 1 }, (_, k) => z.first + k).every((i) => info.cleared[i])
          const lockedZone = Array.from({ length: z.last - z.first + 1 }, (_, k) => z.first + k).every((i) => info.locked[i])
          const zCleared = Array.from({ length: z.last - z.first + 1 }, (_, k) => z.first + k).filter((i) => info.cleared[i]).length
          const decoCount = Math.max(3, Math.floor((z.bottom - z.top) / 86))
          return (
            <div key={z.zone} className="absolute left-0 right-0" style={{ top: z.top, height: z.bottom - z.top, background: th.bg }}>
              {Array.from({ length: decoCount }).map((_, k) => {
                const left = k % 2 === 0 ? 4 + ((k * 7) % 9) : 86 - ((k * 5) % 8)
                const top = 40 + k * ((z.bottom - z.top - 70) / decoCount) + ((k * 13) % 17)
                return (
                  <span
                    key={k}
                    aria-hidden="true"
                    className="absolute pointer-events-none am-anim"
                    style={{ left: `${left}%`, top, fontSize: (22 + ((k * 5) % 12)) * Math.min(sc, 1.6), opacity: lockedZone ? 0.35 : 0.8, animation: `am-sway ${3 + (k % 3)}s ease-in-out ${(k % 4) * 0.4}s infinite` }}
                  >
                    {th.deco[k % th.deco.length]}
                  </span>
                )
              })}
              <div className="absolute left-1/2 -translate-x-1/2 top-2 px-3 py-1 rounded-full bg-white/85 shadow text-[11px] font-black whitespace-nowrap" style={{ color: th.text }}>
                {th.icon} โซน {z.zone + 1} • {zoneName(z.zone)} {doneZone ? '✅' : lockedZone ? '🔒' : `(${zCleared}/${z.last - z.first + 1})`}
              </div>
              {lockedZone && <div className="absolute inset-0 bg-slate-900/20 pointer-events-none" />}
            </div>
          )
        })}

        {/* ป้ายเริ่มต้น */}
        <div className="absolute left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-black shadow" style={{ top: compact ? 38 : pts[0].y - 64 * k }}>
          🚩 จุดเริ่มต้น
        </div>

        {/* เส้นทาง */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
          <path d={allD} fill="none" stroke="rgba(0,0,0,.18)" strokeWidth={12} strokeLinecap="round" vectorEffect="non-scaling-stroke" transform="translate(0.4 3)" />
          <path d={allD} fill="none" stroke="rgba(255,255,255,.9)" strokeWidth={9} strokeLinecap="round" strokeDasharray="1 14" vectorEffect="non-scaling-stroke" />
          {doneD && <path d={doneD} fill="none" stroke="#10b981" strokeWidth={8} strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
          {marchD && <path d={marchD} className="am-anim" fill="none" stroke="#d946ef" strokeWidth={5} strokeLinecap="round" strokeDasharray="8 16" vectorEffect="non-scaling-stroke" style={{ animation: 'am-march .9s linear infinite' }} />}
        </svg>

        {/* ด่านต่างๆ */}
        {stages.map((s, i) => {
          const p = pts[i]
          const isCleared = info.cleared[i]
          const isLocked = info.locked[i]
          const isCurrent = i === info.focus
          const size = p.boss ? BOSS_S : NODE_S
          const friends = (clearedBy?.[String(s.id)] || []).filter((u: any) => u && u.id !== student?.id)
          // ตัวเราเอง: ยืนข้างด่านที่เราพิชิตแล้ว (ถ้าตัวละครกำลังยืนบนด่านนี้อยู่ ไม่ต้องซ้ำ)
          const showMe = !!student && isCleared && i !== markerIdx
          const standing = showMe ? [student, ...friends] : friends
          const side = p.x > 50 ? 'left' : 'right' // ให้เพื่อนยืนด้านที่ใกล้กลางจอ ไม่ล้นขอบ
          const tone = isCleared
            ? 'bg-gradient-to-br from-emerald-100 to-emerald-400 border-emerald-600'
            : isLocked
              ? 'bg-gray-200 border-gray-300'
              : isCurrent
                ? 'bg-white border-fuchsia-500'
                : 'bg-white border-purple-400'
          return (
            <div
              key={s.id}
              ref={(el) => {
                nodeRefs.current[i] = el
              }}
              className="absolute"
              style={{ left: `${p.x}%`, top: p.y, transform: 'translate(-50%,-50%)', width: rich ? 160 : 120, zIndex: 5 }}
            >
              <div className="flex flex-col items-center">
                <button
                  type="button"
                  aria-label={`${s.name}${isLocked ? ` (${s.lock_reason ?? `ต้องถึงเลเวล ${s.min_player_level}`})` : isCleared ? ' (ผ่านแล้ว)' : ''}`}
                  onClick={() => {
                    onSfx?.('tick')
                    onSelect(s)
                  }}
                  className={`relative rounded-full border-4 flex items-center justify-center shadow-lg active:scale-90 transition-transform cursor-pointer ${tone} ${isCurrent ? 'am-anim' : ''}`}
                  style={{
                    width: size,
                    height: size,
                    animation: isCurrent ? 'am-pulse 1.4s ease-out infinite' : unlocked === i ? 'am-pop .7s ease-out' : p.boss && !isLocked ? 'am-glow 1.8s ease-in-out infinite' : undefined,
                    borderColor: p.boss && !isCleared && !isLocked ? '#e11d48' : undefined,
                  }}
                >
                  <span className={isLocked ? 'grayscale opacity-50' : ''} style={{ fontSize: size * 0.52, lineHeight: 1 }}>
                    {s.emoji}
                  </span>
                  <span className="absolute -top-1.5 -left-1.5 w-6 h-6 rounded-full bg-white border-2 border-purple-300 text-[11px] font-black text-purple-700 flex items-center justify-center shadow">
                    {i + 1}
                  </span>
                  {p.boss && <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-2xl leading-none drop-shadow">👑</span>}
                  {isCleared && (
                    <span
                      className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-emerald-600 border-2 border-white text-white text-xs font-black flex items-center justify-center shadow"
                      style={stamped === i ? { animation: 'am-pop .6s ease-out' } : undefined}
                    >
                      ✓
                    </span>
                  )}
                  {isLocked && <span className="absolute inset-0 flex items-center justify-center text-2xl drop-shadow">🔒</span>}
                  {unlocked === i &&
                    [0, 1, 2, 3, 4, 5].map((k) => (
                      <span
                        key={k}
                        aria-hidden="true"
                        className="absolute left-1/2 top-1/2 text-lg pointer-events-none"
                        style={{ ['--sx' as any]: `${Math.cos((k / 6) * Math.PI * 2) * 60}px`, ['--sy' as any]: `${Math.sin((k / 6) * Math.PI * 2) * 60}px`, animation: 'am-spark 1.1s ease-out forwards' }}
                      >
                        ✨
                      </span>
                    ))}
                </button>
                {rich ? (
                  <>
                    <p
                      className={`mt-1.5 px-2.5 py-0.5 rounded-xl text-[11px] leading-snug font-black max-w-[156px] text-center shadow-sm ${
                        isCurrent ? 'bg-fuchsia-600 text-white' : isLocked ? 'bg-white/70 text-gray-500' : 'bg-white/90 text-gray-800'
                      }`}
                      style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
                      title={s.name}
                    >
                      {isCurrent ? '👉 ' : ''}
                      {s.name}
                    </p>
                    {isLocked && <span className="mt-0.5 px-2 rounded-full bg-white/80 text-[9px] font-black text-gray-500">🔒 {s.lock_reason ?? `Lv.${s.min_player_level}`}</span>}
                    {(s.reward_coins != null || s.reward_xp != null) && (
                      <div className={`mt-1 flex items-center gap-1 text-[10px] font-black ${isLocked ? 'opacity-60' : ''}`}>
                        <span className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-yellow-100 text-yellow-800 border border-yellow-300 shadow-sm">
                          <CoinIcon className="w-3 h-3" />+{s.reward_coins ?? 0}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700 border border-purple-300 shadow-sm">✨ +{s.reward_xp ?? 0} XP</span>
                      </div>
                    )}
                    {!isCleared && s.progress && s.progress.total > 0 &&
                      (s.progress.done > 0 ? (
                        <div className={`mt-1 ${compact ? 'w-[150px]' : 'w-[112px]'}`}>
                          <div className="h-1.5 rounded-full bg-white/80 border border-white overflow-hidden">
                            <div className="h-full bg-gradient-to-r from-amber-400 to-orange-500" style={{ width: `${Math.min(100, (s.progress.done / s.progress.total) * 100)}%` }} />
                          </div>
                          <p className="mt-0.5 text-center text-[10px] font-black text-orange-700 bg-white/90 rounded-full px-1.5 shadow-sm">
                            📝 ทำแล้ว {s.progress.done}/{s.progress.total} • เหลือ {Math.max(0, s.progress.total - s.progress.done)}
                          </p>
                        </div>
                      ) : (
                        <span className="mt-1 px-2 rounded-full bg-white/90 text-[10px] font-black text-gray-600 shadow-sm">📝 {s.progress.total} ข้อ</span>
                      ))}
                  </>
                ) : (
                <p
                  className={`mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-black max-w-[120px] truncate shadow-sm ${
                    isCurrent ? 'bg-fuchsia-600 text-white' : isLocked ? 'bg-white/70 text-gray-500' : 'bg-white/90 text-gray-800'
                  }`}
                >
                  {isLocked ? `🔒 ${s.lock_reason ?? `Lv.${s.min_player_level}`}` : isCurrent ? '👉 ลุยเลย!' : s.name}
                </p>
                )}
                {p.boss && !isLocked && <span className="mt-0.5 px-2 rounded-full bg-rose-600 text-white text-[9px] font-black">BOSS</span>}
                {isCleared && starOf(s.id) != null && (
                  <div className="mt-0.5 flex gap-0.5 text-[11px] leading-none" style={stamped === i ? { animation: 'am-pop .7s ease-out' } : undefined}>
                    {[1, 2, 3].map((n) => (
                      <span key={n} className={n <= (starOf(s.id) || 0) ? '' : 'grayscale opacity-30'}>
                        ⭐
                      </span>
                    ))}
                  </div>
                )}
                {isCleared && (s.wins || 0) > 1 && <span className="mt-0.5 text-[9px] font-black text-emerald-700">ชนะ ×{s.wins}</span>}
              </div>

              {/* เราและเพื่อนที่พิชิตด่านนี้แล้ว ยืนอยู่ข้างด่าน */}
              {standing.length > 0 && (
                <div
                  className="absolute"
                  style={{
                    top: size / 2,
                    transform: 'translateY(-50%)',
                    ...(side === 'right' ? { left: `calc(50% + ${size / 2 + 6}px)` } : { right: `calc(50% + ${size / 2 + 6}px)` }),
                    zIndex: 6,
                  }}
                >
                  <MiniAvatars users={standing} perRow={6} meId={student?.id} onClick={() => onSelect(s)} />
                </div>
              )}
            </div>
          )
        })}

        {/* ตัวละครของเด็ก ยืนบนด่านปัจจุบัน และเดินไปด่านใหม่ */}
        {student && pts[markerIdx] && (
          <div
            className="absolute pointer-events-none"
            style={{
              left: `${pts[markerIdx].x}%`,
              top: compact && hs[markerIdx] != null
                ? pts[markerIdx].y - hs[markerIdx] / 2 + (pts[markerIdx].boss ? BOSS_S : NODE_S) / 2 - 22 // ให้ตัวละครอยู่กึ่งกลางปุ่มด่านแม้ป้ายใต้ด่านสูงไม่เท่ากัน
                : pts[markerIdx].y - (pts[markerIdx].boss ? BOSS_S : NODE_S) / 2 - 30,
              transition: 'left 1.1s ease-in-out, top 1.1s ease-in-out',
              zIndex: 8,
            }}
          >
            <div className="am-anim flex flex-col items-center" style={{ animation: 'am-bounce 1.1s ease-in-out infinite', transform: 'translate(-50%,0)' }}>
              <div className="rounded-full bg-white border-2 border-fuchsia-500 shadow-lg p-0.5">
                <AvatarDisplay user={student} size="xs" />
              </div>
              <span className="w-0 h-0 border-x-[6px] border-x-transparent border-t-[8px] border-t-fuchsia-500" />
            </div>
          </div>
        )}

        {/* ปลายทาง */}
        <div className="absolute left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-purple-700 text-white text-[11px] font-black shadow" style={{ bottom: 40 }}>
          {info.clearedCount >= total ? '🏆 พิชิตครบแล้ว!' : '🏁 ปลายทางยังรออยู่...'}
        </div>
      </div>

      {/* ปุ่มลอย: กลับไปด่านของฉัน */}
      {offscreen && (
        <div className="sticky bottom-4 flex justify-end pointer-events-none z-20">
          <button
            type="button"
            onClick={() => nodeRefs.current[info.marker]?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            className="pointer-events-auto px-4 py-2.5 rounded-full bg-fuchsia-600 text-white text-xs font-black shadow-xl active:scale-95 cursor-pointer"
          >
            📍 ไปด่านของฉัน
          </button>
        </div>
      )}
    </div>
  )
}
