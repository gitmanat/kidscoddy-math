'use client'

/**
 * HomeworkMap.tsx — แผนที่การบ้านรายสัปดาห์ (KidsCoddy)
 *
 *  - 1 สัปดาห์ (เสาร์ → ศุกร์) = 1 แผนที่ / 1 หัวข้อ (เช่น เศษส่วน, ทศนิยม)
 *  - 1 ชุดโจทย์ = 1 ด่าน เรียงตามวันที่ ด่านสุดท้ายของสัปดาห์ = บอสประจำสัปดาห์
 *  - ชุดที่ตั้งเป็น "ทางเลือก" (problem_sets.is_optional = true เช่น วิทยาศาสตร์) ไม่ใช่การบ้านบังคับ:
 *    แสดงเป็น "ด่านเสริม" ในโซนแยกด้านล่าง ไม่นับเป็นงานค้าง ไม่นับในความคืบหน้า/อันดับของสัปดาห์
 *  - เพื่อนที่พิชิตด่านแล้วจะ "ยืน" อยู่ข้างด่านนั้น และคนที่พิชิตครบทั้งสัปดาห์ยืนอยู่ที่เส้นชัย
 *    (รวม "ตัวเราเอง" ด้วย — อยู่หน้าสุดของกลุ่ม กรอบสีชมพู)
 *  - ไม่มีการล็อกด่านตามวัน: เด็กที่มาทำรวดเดียววันศุกร์ก็กดเล่นด่านไหนก่อนก็ได้
 *  - สถานะเห็นชัดในแวบเดียว: พิชิตแล้ว (ทอง) · ทำค้างครึ่งทาง (ส้ม) · ค้างเลยกำหนด (แดง)
 *    · วันนี้ (ม่วงคราม) · ล่วงหน้า (ฟ้า) · ด่านที่ตัวละครยืนอยู่ = ด่านแรกที่ยังไม่เต็ม
 *  - แถบเลือกสัปดาห์ด้านบน + แจ้งเตือนสัปดาห์ที่ยังมีงานค้าง
 *  - อันดับประจำสัปดาห์ (คำนวณจากข้อมูลที่หน้าหลักมีอยู่แล้ว ไม่ต้อง query เพิ่ม)
 *  - แตะด่าน → เปิดการ์ดชุดโจทย์เดิม (renderCard) ซึ่งมีปุ่มเริ่มทำ / แถบผู้ที่ทำแล้ว / ตัวเลือกแอดมิน ครบเหมือนเดิม
 *
 * ไม่มีการเรียกฐานข้อมูลในไฟล์นี้ (แอดมินบันทึกหัวข้อผ่าน onSaveWeekTopics ที่หน้าหลักส่งมา)
 * หัวข้อสัปดาห์แยกตาม "สัปดาห์ × ระดับชั้น" (weekTopics: { 'YYYY-MM-DD|ป.4': 'เศษส่วน' }) — ป.4 ป.5 ป.6 ตั้งหัวข้อต่างกันได้
 *  - มุมมองระดับชั้นเดียว → โชว์หัวข้อของชั้นนั้น
 *  - มุมมอง "ทุกระดับชั้น" → โชว์รวม เช่น "ป.4 เศษส่วน • ป.5 ทศนิยม"
 *  - ไม่ตั้ง = ใช้ problem_sets.week_topic (ของเดิม) หรือ "สัปดาห์ที่ N"
 *
 * เลือก "ทุกระดับชั้น": แยกเป็น "สาย" ตามระดับชั้น (สายใครสายมัน ไม่ปนกัน) — แต่ละสายมีสัปดาห์/เส้นทางของตัวเอง
 *   ชุด "ทั่วไป" ถูกใส่ในทุกสาย (เหมือนตอนเลือกดูทีละชั้น) และสายของชั้นตัวเองจะขึ้นก่อน
 *
 * parentView (หน้าผู้ปกครอง app/parent/[token]/page.tsx): ส่ง student = ลูก, completions = ของลูก,
 * completionsBySet = {} (ไม่โชว์เพื่อน) แผนที่จะเหมือนตอนเด็กล็อกอินเอง (เส้นทางเขียว ดาว ตัวละครเดิน)
 * prop นี้เปลี่ยนแค่ "ข้อความ" ให้พูดถึงน้อง และซ่อนตารางอันดับ — ปุ่มเริ่มทำ/เมนูแอดมินมาจาก renderCard ที่หน้าส่งมา
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AvatarDisplay } from '@/components/AvatarDisplay'

type Completion = { stars: number; score: number; total: number }
const EMPTY: Completion = { stars: 0, score: 0, total: 0 }

type Props = {
  /** ชุดโจทย์ที่ผ่านตัวกรอง (ค้นหา/ระดับชั้น) แล้ว — ใช้ baseSets ของหน้าหลัก */
  sets: any[]
  completions: Record<string, Completion>
  /** รายชื่อคนที่ทำแต่ละชุด (completionsBySet ของหน้าหลัก) */
  completionsBySet: Record<string, any[]>
  student: any
  /** วันนี้ รูปแบบ YYYY-MM-DD (เวลาท้องถิ่น) */
  todayStr: string
  isAdmin?: boolean
  /** วาดการ์ดชุดโจทย์เดิมในแผ่นรายละเอียด */
  renderCard: (set: any) => ReactNode
  /** หัวข้อสัปดาห์แยกตามชั้น: key = `${วันเสาร์ต้นสัปดาห์}|${ระดับชั้น}` */
  weekTopics?: Record<string, string>
  /** ระดับชั้นทั้งหมดที่แอดมินตั้งหัวข้อได้ เช่น ['ป.4','ป.5',...] */
  groups?: string[]
  /** ตัวกรองระดับชั้นที่เลือกอยู่ ('all' = ทุกระดับชั้น) */
  selectedGroup?: string
  /** แอดมินบันทึกหัวข้อของสัปดาห์หนึ่ง { ระดับชั้น: หัวข้อ } (ว่าง = ลบ) คืน true = สำเร็จ */
  onSaveWeekTopics?: (weekStart: string, topics: Record<string, string>) => Promise<boolean> | boolean | void
  /** หน้าผู้ปกครอง: ปรับข้อความให้พูดถึงน้อง + ซ่อนตารางอันดับ (ข้อมูลแผนที่ใช้ของ student เหมือนเดิม) */
  parentView?: boolean
}

// ───────────── วัน / สัปดาห์ (เสาร์ = วันแรกของสัปดาห์) ─────────────
const pad2 = (n: number) => String(n).padStart(2, '0')
const toLocalDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const parseDateStr = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const addDays = (s: string, n: number) => {
  const d = parseDateStr(s)
  d.setDate(d.getDate() + n)
  return toLocalDateStr(d)
}
const getSetDate = (set: any): string => {
  if (set?.target_date) return String(set.target_date).slice(0, 10)
  if (set?.created_at) return toLocalDateStr(new Date(set.created_at))
  return ''
}
const fmt = (s: string, o: Intl.DateTimeFormatOptions) => (s ? parseDateStr(s).toLocaleDateString('th-TH', o) : '')
// เสาร์(6)→0, อาทิตย์(0)→1, … ศุกร์(5)→6 แล้วถอยกลับไปเสาร์ก่อนหน้า
const weekStartOf = (d: string) => addDays(d, -((parseDateStr(d).getDay() + 1) % 7))

// ───────────── ธีมของแต่ละสัปดาห์ (หมุนเวียน) ─────────────
type Theme = { icon: string; bg: string; deco: string[]; text: string }
const THEMES: Theme[] = [
  { icon: '🌿', bg: 'linear-gradient(180deg,#dcfce7,#bbf7d0)', deco: ['🌳', '🌼', '🍄', '🦋'], text: '#166534' },
  { icon: '🏜️', bg: 'linear-gradient(180deg,#fef3c7,#fde68a)', deco: ['🌵', '🐪', '🏺', '☀️'], text: '#92400e' },
  { icon: '❄️', bg: 'linear-gradient(180deg,#e0f2fe,#bae6fd)', deco: ['⛄', '🌲', '🧊', '❄️'], text: '#075985' },
  { icon: '🌋', bg: 'linear-gradient(180deg,#fee2e2,#fdba74)', deco: ['🔥', '🪨', '🌋', '💨'], text: '#9a3412' },
  { icon: '🏰', bg: 'linear-gradient(180deg,#e9d5ff,#c4b5fd)', deco: ['🦇', '🕯️', '💀', '🌙'], text: '#581c87' },
]
const NODE_ICONS = ['📘', '🧮', '✏️', '🧩', '🎯', '🚀', '🔢', '🧠']
const MEDALS = ['🥇', '🥈', '🥉']

const STEP = 148
const FIRST_Y = 112
const NODE = 62
const BOSS = 84
const OPT = 56
const OPT_ROW = 140
const OPT_ICONS = ['🧪', '🔬', '🌍', '🎨', '📚', '🎵']

// จำว่าเด็กแต่ละคนเคยอยู่ด่านไหนของสัปดาห์ไหน เพื่อเล่นแอนิเมชันเดินไปด่านใหม่ตอนกลับมาที่แผนที่
const lastFrontier: Record<string, string> = {}

type Item = {
  set: any
  comp: Completion
  perfect: boolean
  inProgress: boolean
  date: string
  optional: boolean
  overdue: boolean
  isToday: boolean
  future: boolean
}
type Week = {
  start: string
  end: string
  idx: number
  items: Item[]
  req: Item[] // การบ้านบังคับ
  opt: Item[] // ทางเลือก (ด่านเสริม)
  done: number // พิชิตแล้ว (เฉพาะบังคับ)
  total: number // จำนวนชุดบังคับ
  optDone: number
  optTotal: number
  pendingOverdue: number
  topic: string
}

// ป้ายอันดับแบบเดียวกับกระดานผู้นำ: 1 = ทอง, 2 = เงิน, 3 = ทองแดง, ที่เหลือ (ทุกคนที่ทำแล้ว) = เขียว
const rankBadgeClass = (rank: number) =>
  rank === 0 ? 'bg-amber-400 text-white' : rank === 1 ? 'bg-slate-300 text-white' : rank === 2 ? 'bg-amber-700 text-white' : 'bg-emerald-500 text-white'

// กลุ่มอวาตาร์ที่ยืนอยู่ด้วยกัน — ซ้อนทับกันเล็กน้อย แสดง "ทุกคน" ไม่ตัด +N และไม่มีป้ายอันดับ
// ถ้ามีมากกว่า perRow คน จะห่อขึ้นบรรทัดใหม่ (ซ้อนกันแน่นๆ) เพื่อไม่ให้ล้นแผนที่
const AV = 32
const AV_OVERLAP = 11
function MiniAvatars({ users, perRow = 6, meId, onClick }: { users: any[]; perRow?: number; meId?: string; onClick?: () => void }) {
  const cols = Math.min(users.length, perRow)
  return (
    <div
      className="flex flex-wrap items-center cursor-pointer"
      style={{ width: cols * (AV - AV_OVERLAP) + AV_OVERLAP, paddingLeft: AV_OVERLAP, rowGap: 2 }}
      onClick={onClick}
    >
      {users.map((u, i) => (
        <span
          key={u.id}
          title={u.display_name || 'นักเรียน'}
          className={`hm-anim relative shrink-0 rounded-full overflow-hidden border-2 bg-white shadow ${meId != null && u.id === meId ? 'border-fuchsia-500' : 'border-white'}`}
          style={{ width: AV, height: AV, marginLeft: -AV_OVERLAP, zIndex: meId != null && u.id === meId ? 2 : undefined, animation: `hm-idle 2.4s ease-in-out ${(i % 6) * 0.3}s infinite` }}
        >
          <AvatarDisplay user={u} size="xs" />
        </span>
      ))}
    </div>
  )
}

function HomeworkMapLane({ sets, completions, completionsBySet, student, todayStr, isAdmin, renderCard, weekTopics = {}, groups = [], selectedGroup = 'all', onSaveWeekTopics, parentView = false }: Props) {
  // ───────────── จัดชุดโจทย์เป็นสัปดาห์ ─────────────
  // หัวข้อสัปดาห์ตามชั้นที่กำลังดู
  const topicFor = (start: string, items: Item[]) => {
    if (selectedGroup !== 'all') {
      const t = (weekTopics[`${start}|${selectedGroup}`] || '').trim()
      if (t) return t
    } else {
      const parts = groups.map((g) => ((weekTopics[`${start}|${g}`] || '').trim() ? `${g} ${weekTopics[`${start}|${g}`].trim()}` : '')).filter(Boolean)
      if (parts.length) return parts.join(' • ')
    }
    return items.map((i) => String(i.set.week_topic || '').trim()).find(Boolean) || '' // ของเดิม (ก่อนแยกตามชั้น)
  }

  const weeks: Week[] = useMemo(() => {
    const map = new Map<string, any[]>()
    sets.forEach((s) => {
      const d = getSetDate(s)
      if (!d) return
      const w = weekStartOf(d)
      if (!map.has(w)) map.set(w, [])
      map.get(w)!.push(s)
    })
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([start, list], idx) => {
        const sorted = [...list].sort((a, b) => {
          const dd = getSetDate(a).localeCompare(getSetDate(b))
          if (dd !== 0) return dd
          return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
        })
        const items: Item[] = sorted.map((set) => {
          const comp = completions[set.id] || EMPTY
          const perfect = comp.total > 0 && comp.score >= comp.total
          const date = getSetDate(set)
          const optional = !!set.is_optional
          return {
            set,
            comp,
            perfect,
            inProgress: comp.score > 0 && !perfect,
            date,
            optional,
            overdue: !optional && !perfect && !!todayStr && date < todayStr,
            isToday: date === todayStr,
            future: !!todayStr && date > todayStr,
          }
        })
        const req = items.filter((i) => !i.optional)
        const opt = items.filter((i) => i.optional)
        return {
          start,
          end: addDays(start, 6),
          idx,
          items,
          req,
          opt,
          done: req.filter((i) => i.perfect).length,
          total: req.length,
          optDone: opt.filter((i) => i.perfect).length,
          optTotal: opt.length,
          pendingOverdue: items.filter((i) => i.overdue).length,
          topic: topicFor(start, items),
        }
      })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sets, completions, todayStr, weekTopics, selectedGroup, groups])

  // สัปดาห์ที่เปิดอยู่: สัปดาห์ปัจจุบัน → (ถ้าไม่มี) สัปดาห์เก่าสุดที่ยังค้าง → สัปดาห์หน้า → สัปดาห์ล่าสุด
  const defaultStart = useMemo(() => {
    if (!weeks.length) return null
    if (!todayStr) return weeks[weeks.length - 1].start
    const cur = weekStartOf(todayStr)
    if (weeks.some((w) => w.start === cur)) return cur
    const backlog = weeks.find((w) => w.pendingOverdue > 0)
    if (backlog) return backlog.start
    const upcoming = weeks.find((w) => w.start > cur)
    return (upcoming || weeks[weeks.length - 1]).start
  }, [weeks, todayStr])

  const [pickedStart, setPickedStart] = useState<string | null>(null)
  const activeStart = pickedStart && weeks.some((w) => w.start === pickedStart) ? pickedStart : defaultStart
  const wk = weeks.find((w) => w.start === activeStart)
  const wkPos = wk ? weeks.indexOf(wk) : -1

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selectedSet = selectedId ? sets.find((s) => String(s.id) === selectedId) : null

  // ───────────── ข้อมูลของสัปดาห์ที่เปิดอยู่ ─────────────
  const req = wk?.req ?? []
  const opt = wk?.opt ?? []
  const total = req.length
  const info = useMemo(() => {
    const frontier = req.findIndex((i) => !i.perfect)
    const marker = frontier >= 0 ? frontier : Math.max(0, total - 1)
    return { frontier, marker, allDone: total > 0 && frontier < 0 }
  }, [req, total])

  // คนที่พิชิตการบ้านบังคับครบทั้งสัปดาห์ → ยืนที่เส้นชัย
  const finishers = useMemo(() => {
    if (!req.length) return []
    const m = new Map<string, { user: any; n: number }>()
    req.forEach((it) => {
      ;(completionsBySet[it.set.id] || []).forEach((u: any) => {
        if (!u.isPerfect) return
        const c = m.get(u.id) || { user: u, n: 0 }
        c.n += 1
        m.set(u.id, c)
      })
    })
    const others = Array.from(m.values())
      .filter((c) => c.n >= req.length)
      .map((c) => c.user)
      .filter((u: any) => u.id !== student?.id)
    // ตัวเราเอง: ถ้าพิชิตครบทั้งสัปดาห์ (ดูจากข้อมูลของเราเอง) ให้ยืนที่เส้นชัยด้วย อยู่หน้าสุด
    return info.allDone && student ? [student, ...others] : others
  }, [req, completionsBySet, info.allDone, student])

  const layout = useMemo(() => {
    const pts: { x: number; y: number; boss: boolean }[] = []
    let y = FIRST_Y
    req.forEach((_, i) => {
      const boss = total >= 3 && i === total - 1
      const x = boss ? 50 : 50 + 25 * Math.sin(i * 1.35 + 0.6)
      pts.push({ x, y, boss })
      y += boss ? STEP + 12 : STEP
    })
    const hasReq = pts.length > 0
    const finishY = hasReq ? pts[pts.length - 1].y + 124 : 0 // แบนเนอร์เส้นชัย
    const finisherRows = Math.max(1, Math.ceil(finishers.length / 14))
    const mainBottom = hasReq ? finishY + 28 + 54 + (finisherRows - 1) * 36 : 70 // แถวผู้พิชิตครบสัปดาห์อยู่ใต้แบนเนอร์ (ห่อบรรทัดได้)
    const bonusPts: { x: number; y: number }[] = []
    let bonusTop = 0
    let height = mainBottom + 20
    if (opt.length) {
      bonusTop = mainBottom + 14
      opt.forEach((_, k) => {
        const row = Math.floor(k / 3)
        const inRow = Math.min(3, opt.length - row * 3)
        const x = inRow === 3 ? [20, 50, 80][k % 3] : inRow === 2 ? [35, 65][k % 3] : 50
        bonusPts.push({ x, y: bonusTop + 90 + row * OPT_ROW })
      })
      height = bonusTop + 90 + (Math.ceil(opt.length / 3) - 1) * OPT_ROW + 120
    }
    return { pts, hasReq, finishY, bonusPts, bonusTop, height }
  }, [req, opt, total, finishers])

  // อันดับประจำสัปดาห์ (เฉพาะการบ้านบังคับ): นับชุดที่ทำเต็ม 100%
  const leaders = useMemo(() => {
    const m = new Map<string, { user: any; perfect: number; any: number }>()
    req.forEach((it) => {
      ;(completionsBySet[it.set.id] || []).forEach((u: any) => {
        const cur = m.get(u.id) || { user: u, perfect: 0, any: 0 }
        cur.any += 1
        if (u.isPerfect) cur.perfect += 1
        m.set(u.id, cur)
      })
    })
    // ทุกคนที่ทำแล้วอย่างน้อย 1 ชุดอยู่ในตาราง (ไม่ตัดเหลือ 3 อันดับ)
    return Array.from(m.values()).sort((a, b) => b.perfect - a.perfect || b.any - a.any)
  }, [req, completionsBySet])
  const [showAllLeaders, setShowAllLeaders] = useState(false)

  // ───────────── ตัวละครเดินไปด่านใหม่ ─────────────
  const userKey = String(student?.id ?? 'me')
  const weekKey = wk ? `${userKey}|${wk.start}` : ''
  const [markerIdx, setMarkerIdx] = useState(info.marker)
  const [stamped, setStamped] = useState<number | null>(null)
  const [unlocked, setUnlocked] = useState<number | null>(null)
  const nodeRefs = useRef<(HTMLDivElement | null)[]>([])
  const chipRefs = useRef<Record<string, HTMLButtonElement | null>>({})
  const [offscreen, setOffscreen] = useState(false)

  useEffect(() => {
    if (!wk || !req.length) return
    const targetId = String(req[info.marker]?.set.id)
    const prevId = lastFrontier[weekKey]
    const prevIdx = prevId != null ? req.findIndex((i) => String(i.set.id) === prevId) : -1
    lastFrontier[weekKey] = targetId
    if (prevIdx >= 0 && prevIdx < info.marker) {
      setMarkerIdx(prevIdx)
      setStamped(prevIdx)
      const t1 = setTimeout(() => setMarkerIdx(info.marker), 800)
      const t2 = setTimeout(() => setUnlocked(info.marker), 2000)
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
  }, [weekKey, info.marker, req.length])

  // ปุ่ม "ไปด่านของฉัน" เมื่อด่านปัจจุบันอยู่นอกจอ
  useEffect(() => {
    const el = nodeRefs.current[info.marker]
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setOffscreen(!e.isIntersecting), { threshold: 0.4 })
    io.observe(el)
    return () => io.disconnect()
  }, [weekKey, info.marker, req.length])

  // เลื่อนแถบสัปดาห์ให้ชิปที่เลือกอยู่กลางจอ
  useEffect(() => {
    if (!activeStart) return
    chipRefs.current[activeStart]?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [activeStart])

  // แอดมิน: ตั้งหัวข้อสัปดาห์
  const [editingTopic, setEditingTopic] = useState(false)
  const [topicDrafts, setTopicDrafts] = useState<Record<string, string>>({})
  const [savingTopic, setSavingTopic] = useState(false)

  if (!wk) {
    return (
      <div className="bg-white/85 rounded-3xl p-12 text-center border border-indigo-100 shadow-sm space-y-3">
        <span className="text-4xl">🗺️</span>
        <p className="text-gray-700 font-black">ยังไม่มีการบ้านในแผนที่</p>
        <p className="text-xs font-bold text-gray-400">ลองเปลี่ยนตัวกรองระดับชั้น หรือล้างคำค้นหาดูนะ</p>
      </div>
    )
  }

  const { pts, height, hasReq, finishY, bonusPts, bonusTop } = layout
  const th = THEMES[wk.idx % THEMES.length]
  const pct = wk.total ? Math.round((wk.done / wk.total) * 100) : 0
  const weekTitle = wk.topic ? wk.topic : `สัปดาห์ที่ ${wk.idx + 1}`
  const dateRange = `${fmt(wk.start, { day: 'numeric', month: 'short' })} – ${fmt(wk.end, { day: 'numeric', month: 'short' })}`

  // สัปดาห์ก่อนหน้านี้ที่ยังมีงานค้าง (ไม่นับสัปดาห์ที่เปิดอยู่)
  const backlogWeeks = weeks.filter((w) => w.pendingOverdue > 0 && w.start !== wk.start)
  const backlogCount = backlogWeeks.reduce((s, w) => s + w.pendingOverdue, 0)

  // เส้นทาง: ทองเฉพาะช่วงที่ด่านทั้งสองฝั่งพิชิตแล้ว (เด็กอาจข้ามไปทำด่านท้ายก่อนได้)
  const seg = (a: number, b: number) => {
    const A = pts[a]
    const B = pts[b]
    const my = (B.y - A.y) * 0.55
    return `C ${A.x} ${A.y + my} ${B.x} ${B.y - my} ${B.x} ${B.y}`
  }
  let allD = ''
  let doneD = ''
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) allD += `M ${pts[0].x} ${pts[0].y} `
    else {
      allD += seg(i - 1, i) + ' '
      if (req[i - 1].perfect && req[i].perfect) doneD += `M ${pts[i - 1].x} ${pts[i - 1].y} ${seg(i - 1, i)} `
    }
  }
  const marchD = info.frontier > 0 ? `M ${pts[info.frontier - 1].x} ${pts[info.frontier - 1].y} ${seg(info.frontier - 1, info.frontier)}` : ''

  const saveTopic = async () => {
    if (!onSaveWeekTopics || savingTopic) return
    setSavingTopic(true)
    const ok = await onSaveWeekTopics(wk.start, topicDrafts)
    setSavingTopic(false)
    if (ok !== false) setEditingTopic(false)
  }

  // วาดด่านหนึ่งด่าน (ใช้ทั้งด่านบังคับและด่านเสริม)
  const renderNode = (it: Item, i: number, p: { x: number; y: number; boss: boolean }, size: number, isOpt: boolean) => {
    const isCurrent = !isOpt && i === info.frontier
    const friends = (completionsBySet[it.set.id] || []).filter((u: any) => u.isPerfect && u.id !== student?.id)
    // ตัวเราเอง: ยืนข้างด่านที่เราพิชิตแล้ว (ถ้าตัวละครกำลังยืนบนด่านนี้อยู่ ไม่ต้องซ้ำ)
    const showMe = !!student && it.perfect && (isOpt || i !== markerIdx)
    const standing = showMe ? [student, ...friends] : friends
    const tone = it.perfect
      ? 'bg-gradient-to-br from-emerald-100 to-emerald-400 border-emerald-600'
      : it.inProgress
        ? 'bg-gradient-to-br from-orange-50 to-amber-200 border-orange-500'
        : isOpt
          ? 'bg-teal-50 border-teal-500 border-dashed'
          : it.overdue
            ? 'bg-white border-rose-500'
            : isCurrent
              ? 'bg-white border-fuchsia-500'
              : it.isToday
                ? 'bg-white border-indigo-500'
                : it.future
                  ? 'bg-white/85 border-sky-300 border-dashed'
                  : 'bg-white border-purple-400'
    const chip = it.perfect
      ? 'bg-emerald-600 text-white'
      : isOpt
        ? 'bg-teal-100 text-teal-800'
        : it.overdue
          ? 'bg-rose-600 text-white'
          : it.isToday
            ? 'bg-indigo-600 text-white'
            : it.future
              ? 'bg-sky-100 text-sky-700'
              : 'bg-white/90 text-gray-700'
    const starN = it.comp.stars > 0 ? it.comp.stars : 3
    const icon = p.boss ? '🐉' : isOpt ? OPT_ICONS[i % OPT_ICONS.length] : NODE_ICONS[i % NODE_ICONS.length]
    const side = p.x > 50 ? 'left' : 'right' // ให้เพื่อนยืนด้านที่ใกล้กลางจอ ไม่ล้นขอบ
    return (
      <div
        key={it.set.id}
        ref={(el) => {
          if (!isOpt) nodeRefs.current[i] = el
        }}
        className="absolute"
        style={{ left: `${p.x}%`, top: p.y - size / 2, transform: 'translateX(-50%)', width: 120, zIndex: 5 }}
      >
        <div className="flex flex-col items-center">
          <button
            type="button"
            aria-label={`${it.set.title}${isOpt ? ' (ทางเลือก)' : ''}${it.perfect ? ' (พิชิตแล้ว)' : it.overdue ? ' (ค้าง)' : ''}`}
            onClick={() => setSelectedId(String(it.set.id))}
            className={`relative rounded-full border-4 flex items-center justify-center shadow-lg active:scale-90 transition-transform cursor-pointer ${tone} ${isCurrent ? 'hm-anim' : ''}`}
            style={{
              width: size,
              height: size,
              animation: isCurrent ? 'hm-pulse 1.4s ease-out infinite' : !isOpt && unlocked === i ? 'hm-pop .7s ease-out' : p.boss && !it.perfect ? 'hm-glow 1.8s ease-in-out infinite' : undefined,
              borderColor: p.boss && !it.perfect && !it.overdue ? '#e11d48' : undefined,
            }}
          >
            <span style={{ fontSize: size * 0.52, lineHeight: 1 }}>{icon}</span>
            <span className="absolute -top-1.5 -left-1.5 w-6 h-6 rounded-full bg-white border-2 border-purple-300 text-[11px] font-black text-purple-700 flex items-center justify-center shadow">
              {isOpt ? '🎈' : i + 1}
            </span>
            {p.boss && <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-2xl leading-none drop-shadow">👑</span>}
            {it.perfect && (
              <span
                className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full bg-emerald-600 border-2 border-white text-white text-xs font-black flex items-center justify-center shadow"
                style={!isOpt && stamped === i ? { animation: 'hm-pop .6s ease-out' } : undefined}
              >
                ✓
              </span>
            )}
            {it.overdue && !it.inProgress && <span className="absolute -bottom-1.5 -right-1.5 text-lg leading-none drop-shadow">⏰</span>}
            {!isOpt &&
              unlocked === i &&
              [0, 1, 2, 3, 4, 5].map((k) => (
                <span
                  key={k}
                  aria-hidden="true"
                  className="absolute left-1/2 top-1/2 text-lg pointer-events-none"
                  style={{ ['--sx' as any]: `${Math.cos((k / 6) * Math.PI * 2) * 60}px`, ['--sy' as any]: `${Math.sin((k / 6) * Math.PI * 2) * 60}px`, animation: 'hm-spark 1.1s ease-out forwards' }}
                >
                  ✨
                </span>
              ))}
          </button>

          <span className={`mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-black shadow-sm ${chip}`}>
            {fmt(it.date, { weekday: 'short' })}
            {isOpt ? ' • ทางเลือก' : it.isToday ? ' • วันนี้' : it.overdue ? ' • ค้าง' : ''}
          </span>
          <p className={`mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-black max-w-[120px] truncate shadow-sm ${isCurrent ? 'bg-fuchsia-600 text-white' : 'bg-white/90 text-gray-800'}`}>
            {isCurrent ? '👉 ' : ''}
            {selectedGroup === 'all' && it.set.target_group && it.set.target_group !== 'ทั่วไป' ? `[${it.set.target_group}] ` : ''}
            {it.set.title}
          </p>
          {it.perfect ? (
            <div className="mt-0.5 flex gap-0.5 text-[11px] leading-none" style={!isOpt && stamped === i ? { animation: 'hm-pop .7s ease-out' } : undefined}>
              {[1, 2, 3].map((n) => (
                <span key={n} className={n <= starN ? '' : 'grayscale opacity-30'}>
                  ⭐
                </span>
              ))}
            </div>
          ) : it.inProgress ? (
            <span className="mt-0.5 px-2 rounded-full bg-orange-500 text-white text-[10px] font-black">
              ทำแล้ว {it.comp.score}/{it.comp.total}
            </span>
          ) : (
            it.comp.total > 0 && <span className="mt-0.5 text-[10px] font-black text-gray-600/80">{it.comp.total} ข้อ</span>
          )}
          {p.boss && !it.perfect && <span className="mt-0.5 px-2 rounded-full bg-rose-600 text-white text-[9px] font-black">BOSS ประจำสัปดาห์</span>}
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
            <MiniAvatars users={standing} perRow={6} meId={student?.id} onClick={() => setSelectedId(String(it.set.id))} />
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <style>{`
        @keyframes hm-pulse{0%,100%{box-shadow:0 0 0 0 rgba(217,70,239,.55)}50%{box-shadow:0 0 0 14px rgba(217,70,239,0)}}
        @keyframes hm-bounce{0%,100%{transform:translate(-50%,0)}50%{transform:translate(-50%,-8px)}}
        @keyframes hm-march{to{stroke-dashoffset:-24}}
        @keyframes hm-pop{0%{transform:scale(.6);opacity:0}60%{transform:scale(1.25);opacity:1}100%{transform:scale(1)}}
        @keyframes hm-spark{0%{transform:translate(0,0) scale(.4);opacity:1}100%{transform:translate(var(--sx),var(--sy)) scale(1.1);opacity:0}}
        @keyframes hm-idle{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
        @keyframes hm-sway{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-4px) rotate(3deg)}}
        @keyframes hm-glow{0%,100%{filter:drop-shadow(0 0 4px rgba(244,63,94,.5))}50%{filter:drop-shadow(0 0 14px rgba(244,63,94,.95))}}
        @media (prefers-reduced-motion: reduce){.hm-anim{animation:none!important}}
      `}</style>

      {/* แถบเลือกสัปดาห์ */}
      <div className="bg-white/95 rounded-3xl border-2 border-purple-200 p-3 space-y-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => wkPos > 0 && setPickedStart(weeks[wkPos - 1].start)}
            disabled={wkPos <= 0}
            title="สัปดาห์ก่อนหน้า"
            className="w-9 h-9 shrink-0 rounded-xl bg-gray-100 hover:bg-indigo-100 text-indigo-700 font-black transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          >
            ◀
          </button>
          <div className="flex-1 min-w-0 flex gap-2 overflow-x-auto pb-1 snap-x" style={{ scrollbarWidth: 'thin' }}>
            {weeks.map((w) => {
              const active = w.start === wk.start
              const complete = w.total > 0 && w.done === w.total
              const isCur = !!todayStr && w.start === weekStartOf(todayStr)
              const wth = THEMES[w.idx % THEMES.length]
              return (
                <button
                  key={w.start}
                  type="button"
                  ref={(el) => {
                    chipRefs.current[w.start] = el
                  }}
                  onClick={() => {
                    setPickedStart(w.start)
                    setSelectedId(null)
                  }}
                  className={`snap-center shrink-0 min-w-[104px] px-3 py-1.5 rounded-2xl border text-left transition cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white border-transparent shadow-md'
                      : isCur
                        ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
                        : 'bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] font-black">
                    <span>
                      {wth.icon} {isCur ? 'สัปดาห์นี้' : `สัปดาห์ ${w.idx + 1}`}
                    </span>
                    <span>{complete ? '✅' : w.pendingOverdue > 0 ? `🔥${w.pendingOverdue}` : ''}</span>
                  </div>
                  <div className="text-[11px] font-extrabold truncate max-w-[120px]">{w.topic || fmt(w.start, { day: 'numeric', month: 'short' })}</div>
                  <div className={`text-[10px] font-bold ${active ? 'text-white/80' : 'text-gray-400'}`}>
                    {w.done}/{w.total} ชุด{w.optTotal > 0 ? ` • 🎈${w.optTotal}` : ''}
                  </div>
                </button>
              )
            })}
          </div>
          <button
            type="button"
            onClick={() => wkPos < weeks.length - 1 && setPickedStart(weeks[wkPos + 1].start)}
            disabled={wkPos >= weeks.length - 1}
            title="สัปดาห์ถัดไป"
            className="w-9 h-9 shrink-0 rounded-xl bg-gray-100 hover:bg-indigo-100 text-indigo-700 font-black transition cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
          >
            ▶
          </button>
        </div>

        {backlogWeeks.length > 0 && (
          <button
            type="button"
            onClick={() => setPickedStart(backlogWeeks[0].start)}
            className="w-full flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-2xl text-left transition cursor-pointer"
          >
            <span className="text-xs font-extrabold text-amber-800">
              {parentView
                ? `⚠️ น้องมีการบ้านค้างจากสัปดาห์ก่อนๆ ${backlogCount} ชุด (จาก ${backlogWeeks.length} สัปดาห์)`
                : `⚠️ มีภารกิจค้างจากสัปดาห์ก่อนๆ ${backlogCount} ชุด (จาก ${backlogWeeks.length} สัปดาห์) — ตามเก็บให้ครบนะ!`}
            </span>
            <span className="text-[11px] font-black text-amber-700">ไปสัปดาห์ที่ค้าง →</span>
          </button>
        )}
      </div>

      {/* สรุปสัปดาห์ + อันดับประจำสัปดาห์ */}
      <div className="bg-white/95 rounded-3xl border-2 border-purple-200 p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-black text-gray-800">
              🗺️ {th.icon} {weekTitle}
              {wk.topic && <span className="ml-1.5 text-[11px] font-bold text-gray-400">สัปดาห์ที่ {wk.idx + 1}</span>}
            </p>
            <p className="text-[11px] font-bold text-gray-500">
              📅 {dateRange} • พิชิตเต็ม 100% แล้ว {wk.done}/{wk.total} ชุด
              {wk.optTotal > 0 && <span className="text-teal-700"> • 🎈 ด่านเสริม {wk.optDone}/{wk.optTotal} (ไม่บังคับ)</span>}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-purple-700">{pct}%</span>
            {isAdmin && onSaveWeekTopics && (
              <button
                type="button"
                onClick={() => {
                  const d: Record<string, string> = {}
                  groups.forEach((g) => {
                    d[g] = weekTopics[`${wk.start}|${g}`] || ''
                  })
                  setTopicDrafts(d)
                  setEditingTopic((v) => !v)
                }}
                className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[11px] font-extrabold text-amber-800 cursor-pointer"
              >
                ✏️ ตั้งหัวข้อสัปดาห์
              </button>
            )}
          </div>
        </div>

        {isAdmin && editingTopic && (
          <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2">
            <p className="text-[11px] font-extrabold text-amber-900">
              ✏️ หัวข้อของสัปดาห์ {dateRange} — แยกตามระดับชั้น (เว้นว่าง = ไม่ตั้ง / ใช้ "สัปดาห์ที่ N")
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {groups.map((g) => (
                <label key={g} className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border ${g === selectedGroup ? 'bg-white border-amber-400 ring-2 ring-amber-200' : 'bg-white/70 border-amber-200'}`}>
                  <span className="w-9 shrink-0 text-xs font-black text-indigo-700">{g}</span>
                  <input
                    value={topicDrafts[g] || ''}
                    onChange={(e) => setTopicDrafts((d) => ({ ...d, [g]: e.target.value }))}
                    onKeyDown={(e) => e.key === 'Enter' && saveTopic()}
                    placeholder="เช่น เศษส่วน / ทศนิยม"
                    className="flex-1 min-w-0 px-2 py-1 rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-amber-400 bg-transparent"
                  />
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditingTopic(false)} className="px-4 py-2 rounded-xl bg-white hover:bg-gray-100 border border-gray-200 text-xs font-extrabold text-gray-600 cursor-pointer">
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={saveTopic}
                disabled={savingTopic}
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer"
              >
                {savingTopic ? 'กำลังบันทึก...' : 'บันทึกหัวข้อ'}
              </button>
            </div>
          </div>
        )}

        <div className="h-3 rounded-full bg-purple-100 overflow-hidden">
          <div className="h-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-all duration-700" style={{ width: `${pct}%` }} />
        </div>

        {!parentView && leaders.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-black text-gray-500">🏅 คนที่ทำแล้วในสัปดาห์นี้ ({leaders.length} คน)</p>
            <div className="flex flex-wrap items-center gap-2">
              {(showAllLeaders ? leaders : leaders.slice(0, 8)).map((l, i) => (
                <span
                  key={l.user.id}
                  className={`flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full border text-[11px] font-black ${
                    l.user.id === student?.id ? 'bg-fuchsia-50 border-fuchsia-300 text-fuchsia-800' : 'bg-gray-50 border-gray-200 text-gray-700'
                  }`}
                >
                  <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-black shrink-0 ${rankBadgeClass(i)}`}>{i + 1}</span>
                  <span className="w-7 h-7 rounded-full overflow-hidden flex items-center justify-center shrink-0">
                    <AvatarDisplay user={l.user} size="xs" />
                  </span>
                  <span className="max-w-[90px] truncate">{l.user.display_name || 'นักเรียน'}</span>
                  <span className="text-emerald-600">
                    {l.perfect}/{wk.total}
                  </span>
                </span>
              ))}
              {leaders.length > 8 && (
                <button type="button" onClick={() => setShowAllLeaders((v) => !v)} className="px-2.5 py-1 rounded-full bg-purple-50 hover:bg-purple-100 text-[11px] font-black text-purple-700 cursor-pointer">
                  {showAllLeaders ? 'ย่อ' : `ดูทั้งหมด (${leaders.length})`}
                </button>
              )}
            </div>
          </div>
        )}

        <p className="text-[11px] font-bold text-gray-500">
          {!hasReq
            ? '🎈 สัปดาห์นี้มีแต่กิจกรรมเสริม ไม่บังคับ — อยากลองตอนไหนก็ได้'
            : info.allDone
              ? '🌟 พิชิตครบทั้งสัปดาห์แล้ว! สุดยอดนักผจญภัย'
              : parentView
                ? `📍 ด่านถัดไปของน้อง: ${req[info.frontier]?.set.title ?? ''}`
                : `📍 ด่านถัดไป: ${req[info.frontier]?.set.title ?? ''} • แตะด่านไหนก่อนก็ได้ ไม่ต้องเรียงลำดับ`}
        </p>
      </div>

      {/* ตัวแผนที่ */}
      <div className="relative rounded-[2rem] overflow-hidden border-2 border-white shadow-lg" style={{ height, background: th.bg }}>
        {Array.from({ length: Math.max(3, Math.floor((bonusTop || height) / 110)) }).map((_, k, arr) => {
          const left = k % 2 === 0 ? 4 + ((k * 7) % 9) : 86 - ((k * 5) % 8)
          const top = 50 + k * (((bonusTop || height) - 120) / arr.length) + ((k * 13) % 17)
          return (
            <span
              key={k}
              aria-hidden="true"
              className="absolute pointer-events-none hm-anim"
              style={{ left: `${left}%`, top, fontSize: 22 + ((k * 5) % 12), opacity: 0.8, animation: `hm-sway ${3 + (k % 3)}s ease-in-out ${(k % 4) * 0.4}s infinite` }}
            >
              {th.deco[k % th.deco.length]}
            </span>
          )
        })}

        <div className="absolute left-1/2 -translate-x-1/2 top-2 px-3 py-1 rounded-full bg-white/85 shadow text-[11px] font-black whitespace-nowrap" style={{ color: th.text }}>
          {th.icon} {weekTitle} • {dateRange} {hasReq ? (info.allDone ? '✅' : `(${wk.done}/${wk.total})`) : ''}
        </div>

        {hasReq && (
          <>
            <div className="absolute left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-black shadow" style={{ top: pts[0].y - 64 }}>
              🚩 เริ่มวันเสาร์
            </div>

            <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" aria-hidden="true">
              <path d={allD} fill="none" stroke="rgba(0,0,0,.18)" strokeWidth={12} strokeLinecap="round" vectorEffect="non-scaling-stroke" transform="translate(0.4 3)" />
              <path d={allD} fill="none" stroke="rgba(255,255,255,.9)" strokeWidth={9} strokeLinecap="round" strokeDasharray="1 14" vectorEffect="non-scaling-stroke" />
              {doneD && <path d={doneD} fill="none" stroke="#10b981" strokeWidth={8} strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
              {marchD && (
                <path d={marchD} className="hm-anim" fill="none" stroke="#d946ef" strokeWidth={5} strokeLinecap="round" strokeDasharray="8 16" vectorEffect="non-scaling-stroke" style={{ animation: 'hm-march .9s linear infinite' }} />
              )}
            </svg>
          </>
        )}

        {/* ด่านการบ้านบังคับ */}
        {req.map((it, i) => renderNode(it, i, pts[i], pts[i].boss ? BOSS : NODE, false))}

        {/* ตัวละครของเด็ก ยืนบนด่านปัจจุบัน และเดินไปด่านใหม่ */}
        {hasReq && pts[markerIdx] && (
          <div
            className="absolute pointer-events-none"
            style={{
              left: `${pts[markerIdx].x}%`,
              top: pts[markerIdx].y - (pts[markerIdx].boss ? BOSS : NODE) / 2 - 30,
              transition: 'left 1.1s ease-in-out, top 1.1s ease-in-out',
              zIndex: 8,
            }}
          >
            <div className="hm-anim flex flex-col items-center" style={{ animation: 'hm-bounce 1.1s ease-in-out infinite', transform: 'translate(-50%,0)' }}>
              <div className="rounded-full bg-white border-2 border-fuchsia-500 shadow-lg p-0.5">
                <AvatarDisplay user={student} size="xs" />
              </div>
              <span className="w-0 h-0 border-x-[6px] border-x-transparent border-t-[8px] border-t-fuchsia-500" />
            </div>
          </div>
        )}

        {/* เส้นชัย + ผู้พิชิตครบทั้งสัปดาห์ */}
        {hasReq && (
          <div className="absolute left-0 right-0 flex flex-col items-center gap-1.5" style={{ top: finishY, zIndex: 6 }}>
            <div className="px-3 py-1 rounded-full bg-purple-700 text-white text-[11px] font-black shadow">
              {info.allDone ? '🏆 พิชิตสัปดาห์นี้แล้ว!' : '🏁 เก็บให้ครบเพื่อพิชิตสัปดาห์'}
            </div>
            {finishers.length > 0 ? (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-3xl bg-white/85 shadow max-w-[94%]">
                <span className="text-[10px] font-black text-emerald-700 shrink-0">👑 พิชิตครบแล้ว</span>
                <MiniAvatars users={finishers} perRow={14} meId={student?.id} />
              </div>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full bg-white/70 text-[10px] font-black text-gray-500">ยังไม่มีใครพิชิตครบ — เป็นคนแรกเลย!</span>
            )}
          </div>
        )}

        {/* โซนด่านเสริม (ไม่บังคับ) */}
        {opt.length > 0 && (
          <>
            <div
              className="absolute left-0 right-0 bottom-0 pointer-events-none"
              style={{ top: bonusTop, background: 'linear-gradient(180deg, rgba(20,184,166,.22), rgba(20,184,166,.10))', borderTop: '3px dashed rgba(13,148,136,.55)' }}
            />
            <div className="absolute left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-teal-600 text-white text-[11px] font-black shadow whitespace-nowrap" style={{ top: bonusTop + 14 }}>
              🎈 ด่านเสริม • ไม่บังคับ ({wk.optDone}/{wk.optTotal})
            </div>
            <p className="absolute left-0 right-0 text-center text-[10px] font-bold text-teal-800/80 px-4" style={{ top: bonusTop + 44 }}>
              ไม่นับเป็นงานค้าง อยากลองเมื่อไหร่ก็ได้
            </p>
            {opt.map((it, k) => renderNode(it, k, { ...bonusPts[k], boss: false }, OPT, true))}
          </>
        )}
      </div>

      <p className="text-[10px] text-gray-400 font-bold text-center">
        🟢 พิชิตแล้ว • 🟠 ทำค้างครึ่งทาง • 🔴 ค้างเลยกำหนด • 🔵 วันนี้ • ⚪ ล่วงหน้า (ทำก่อนได้เลย) • 🎈 ทางเลือก ไม่บังคับ
      </p>

      {offscreen && (
        <div className="sticky bottom-4 flex justify-end pointer-events-none z-20">
          <button
            type="button"
            onClick={() => nodeRefs.current[info.marker]?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            className="pointer-events-auto px-4 py-2.5 rounded-full bg-fuchsia-600 text-white text-xs font-black shadow-xl active:scale-95 cursor-pointer"
          >
            {parentView ? '📍 ไปด่านปัจจุบันของน้อง' : '📍 ไปด่านของฉัน'}
          </button>
        </div>
      )}

      {/* แผ่นรายละเอียดด่าน = การ์ดชุดโจทย์เดิม */}
      {selectedSet && (
        <div className="fixed inset-0 z-40 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setSelectedId(null)}>
          <div
            className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto rounded-t-[2rem] sm:rounded-[2rem] bg-white shadow-2xl p-3"
            style={{ animation: 'hm-pop .25s ease-out' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end pb-1">
              <button type="button" onClick={() => setSelectedId(null)} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 font-black text-sm cursor-pointer">
                ✕
              </button>
            </div>
            {renderCard(selectedSet)}
          </div>
        </div>
      )}
    </div>
  )
}

// ───────────── แยก "สาย" ตามระดับชั้นเมื่อเลือก "ทุกระดับชั้น" ─────────────
const setGroupOf = (s: any): string => s.target_group || s.grade_level || 'ทั่วไป'

export default function HomeworkMap(props: Props) {
  const { sets, groups = [], selectedGroup = 'all', student } = props
  const ownGroup: string | undefined = student?.group_name

  const lanes = useMemo(() => {
    if (selectedGroup !== 'all') return null
    const present = new Set<string>()
    sets.forEach((s) => {
      const g = setGroupOf(s)
      if (g !== 'ทั่วไป') present.add(g)
    })
    if (present.size === 0) return null // มีแต่ชุด "ทั่วไป" → แผนที่เดียว
    const order = (g: string) => {
      const i = groups.indexOf(g)
      return i < 0 ? 999 : i
    }
    const names = Array.from(present).sort((a, b) => {
      if (ownGroup) {
        if (a === ownGroup && b !== ownGroup) return -1
        if (b === ownGroup && a !== ownGroup) return 1
      }
      return order(a) - order(b) || a.localeCompare(b, 'th')
    })
    return names.map((g) => ({
      group: g,
      sets: sets.filter((s) => {
        const x = setGroupOf(s)
        return x === g || x === 'ทั่วไป'
      }),
    }))
  }, [sets, groups, selectedGroup, ownGroup])

  if (!lanes) return <HomeworkMapLane {...props} />

  return (
    <div className="space-y-8">
      {lanes.map((l) => (
        <section key={l.group} className="space-y-2">
          <div className="flex items-center gap-2 px-1">
            <span className="px-3 py-1 rounded-full bg-indigo-600 text-white text-xs font-black shadow">📚 สาย {l.group}</span>
            <span className="text-[11px] font-bold text-gray-400">{l.sets.length} ชุด</span>
            <span className="flex-1 h-px bg-indigo-100" />
          </div>
          <HomeworkMapLane {...props} sets={l.sets} selectedGroup={l.group} />
        </section>
      ))}
    </div>
  )
}
