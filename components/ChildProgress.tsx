'use client'

/**
 * components/ChildProgress.tsx — ชิ้นส่วนที่ใช้ร่วมกันระหว่าง "หน้าผู้ปกครอง" และ "มุมมองครู (ดูแผนที่รายคน)"
 *
 *  - computeChildProgress(sets, completions, todayStr) → สรุปความคืบหน้า + รายการที่ค้าง/ทำครึ่งทาง
 *  - <ChildSummary progress />  → การ์ดสถิติ 3 ช่อง + รายการ "ติดอยู่ตรงไหน"
 *  - <ChildSetCard set comp child todayStr />  → การ์ดสรุปผลของเด็กในชุดที่แตะบนแผนที่ (ดูอย่างเดียว)
 */

import Link from 'next/link'

export type ChildCompletion = { stars: number; score: number; total: number }
export const EMPTY_CHILD_COMPLETION: ChildCompletion = { stars: 0, score: 0, total: 0 }

const pad2 = (n: number) => String(n).padStart(2, '0')
export const toLocalDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const parseDateStr = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const getChildSetDate = (set: any): string => {
  if (set?.target_date) return String(set.target_date).slice(0, 10)
  if (set?.created_at) return toLocalDateStr(new Date(set.created_at))
  return ''
}
export const isChildPerfect = (c: ChildCompletion) => c.total > 0 && c.score >= c.total
const daysBetween = (from: string, to: string) => Math.round((parseDateStr(to).getTime() - parseDateStr(from).getTime()) / 86400000)

export type ChildProgress = {
  done: number
  total: number
  overdue: number
  stars: number
  overdueSets: { set: any; daysLate: number }[]
  inProgressSets: { set: any; comp: ChildCompletion }[]
}

export function computeChildProgress(sets: any[], completions: Record<string, ChildCompletion>, todayStr: string): ChildProgress {
  let done = 0
  let total = 0
  let overdue = 0
  let stars = 0
  const overdueSets: ChildProgress['overdueSets'] = []
  const inProgressSets: ChildProgress['inProgressSets'] = []
  sets.forEach((set) => {
    const c = completions[set.id] || EMPTY_CHILD_COMPLETION
    const perfect = isChildPerfect(c)
    stars += c.stars
    if (!perfect && c.score > 0) inProgressSets.push({ set, comp: c })
    if (set.is_optional) return // ชุดทางเลือกไม่นับเป็นงานค้าง
    total += 1
    if (perfect) {
      done += 1
      return
    }
    const d = getChildSetDate(set)
    if (todayStr && d && d < todayStr) {
      overdue += 1
      overdueSets.push({ set, daysLate: daysBetween(d, todayStr) })
    }
  })
  overdueSets.sort((a, b) => b.daysLate - a.daysLate)
  return { done, total, overdue, stars, overdueSets, inProgressSets }
}

const MAX_LIST = 5

export function ChildSummary({ progress, showStuck = true }: { progress: ChildProgress; showStuck?: boolean }) {
  const { done, total, overdue, stars, overdueSets, inProgressSets } = progress
  const stuck = showStuck && (overdueSets.length > 0 || inProgressSets.length > 0)
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 py-2">
          <p className="text-base font-black text-emerald-700">
            {done}/{total}
          </p>
          <p className="text-[10px] font-bold text-emerald-800">ทำครบแล้ว (ชุด)</p>
        </div>
        <div className={`rounded-2xl border py-2 ${overdue > 0 ? 'bg-rose-50 border-rose-200' : 'bg-gray-50 border-gray-200'}`}>
          <p className={`text-base font-black ${overdue > 0 ? 'text-rose-700' : 'text-gray-500'}`}>{overdue}</p>
          <p className={`text-[10px] font-bold ${overdue > 0 ? 'text-rose-800' : 'text-gray-500'}`}>ค้างเลยกำหนด (ชุด)</p>
        </div>
        <div className="rounded-2xl bg-amber-50 border border-amber-200 py-2">
          <p className="text-base font-black text-amber-700">⭐ {stars}</p>
          <p className="text-[10px] font-bold text-amber-800">ดาวสะสม</p>
        </div>
      </div>

      {stuck && (
        <div className="grid sm:grid-cols-2 gap-2">
          {overdueSets.length > 0 && (
            <div className="rounded-2xl bg-rose-50/70 border border-rose-200 px-3 py-2 space-y-1">
              <p className="text-[11px] font-black text-rose-800">⏰ ค้างเลยกำหนด ({overdueSets.length} ชุด)</p>
              {overdueSets.slice(0, MAX_LIST).map(({ set, daysLate }) => (
                <p key={set.id} className="text-[11px] font-bold text-rose-900 flex justify-between gap-2">
                  <span className="truncate">{set.title}</span>
                  <span className="shrink-0 text-rose-600">{daysLate} วัน</span>
                </p>
              ))}
              {overdueSets.length > MAX_LIST && <p className="text-[10px] font-bold text-rose-500">…และอีก {overdueSets.length - MAX_LIST} ชุด</p>}
            </div>
          )}
          {inProgressSets.length > 0 && (
            <div className="rounded-2xl bg-orange-50/70 border border-orange-200 px-3 py-2 space-y-1">
              <p className="text-[11px] font-black text-orange-800">🟠 ทำค้างครึ่งทาง ({inProgressSets.length} ชุด)</p>
              {inProgressSets.slice(0, MAX_LIST).map(({ set, comp }) => (
                <p key={set.id} className="text-[11px] font-bold text-orange-900 flex justify-between gap-2">
                  <span className="truncate">{set.title}</span>
                  <span className="shrink-0 text-orange-600">
                    {comp.score}/{comp.total}
                  </span>
                </p>
              ))}
              {inProgressSets.length > MAX_LIST && <p className="text-[10px] font-bold text-orange-500">…และอีก {inProgressSets.length - MAX_LIST} ชุด</p>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/** การ์ดสรุปผลของเด็กในชุดที่แตะบนแผนที่ (ดูอย่างเดียว) — loginHref ใส่เฉพาะหน้าผู้ปกครองเพื่อโชว์ปุ่มเข้าสู่ระบบ */
export function ChildSetCard({
  set,
  comp,
  child,
  todayStr,
  loginHref,
}: {
  set: any
  comp?: ChildCompletion
  child: any
  todayStr: string
  loginHref?: string
}) {
  const c = comp || EMPTY_CHILD_COMPLETION
  const perfect = isChildPerfect(c)
  const started = c.score > 0 && !perfect
  const d = getChildSetDate(set)
  const overdue = !set.is_optional && !perfect && !!todayStr && !!d && d < todayStr
  const dateText = d ? parseDateStr(d).toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long' }) : ''
  const g = set.target_group || set.grade_level
  const name = child?.display_name || 'น้อง'
  return (
    <div className="space-y-3 p-2">
      <div className="space-y-1">
        <h3 className="text-lg font-black text-gray-800">{set.title}</h3>
        <p className="text-[11px] font-bold text-gray-500">
          {dateText && `📅 ${dateText}`}
          {g && ` • ${g}`}
          {set.is_optional && ' • 🎈 ทางเลือก ไม่บังคับ'}
        </p>
        {set.description && <p className="text-xs text-gray-600 line-clamp-3">{set.description}</p>}
      </div>

      <div
        className={`px-3 py-3 rounded-2xl border text-sm font-black space-y-1 ${
          perfect
            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
            : started
              ? 'bg-orange-50 border-orange-300 text-orange-800'
              : overdue
                ? 'bg-rose-50 border-rose-300 text-rose-800'
                : 'bg-gray-50 border-gray-200 text-gray-600'
        }`}
      >
        <p>
          {perfect
            ? `✅ ${name} ทำครบ 100% แล้ว`
            : started
              ? `🟠 ${name} ทำไปแล้ว ${c.score}/${c.total} ข้อ`
              : overdue
                ? `⏰ ${name} ยังไม่ได้ทำ (เลยกำหนดแล้ว)`
                : `⭕ ${name} ยังไม่ได้ทำชุดนี้`}
        </p>
        {perfect && c.total > 0 && (
          <p className="text-xs">
            คะแนน {c.score}/{c.total} • {[1, 2, 3].map((n) => (n <= c.stars ? '⭐' : '☆')).join('')}
          </p>
        )}
      </div>

      {loginHref && (
        <>
          <p className="text-[11px] font-bold text-gray-400 text-center">ให้น้องเข้าสู่ระบบเพื่อทำการบ้านชุดนี้ได้เลย</p>
          <Link href={loginHref} className="block text-center px-4 py-2.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-black">
            🔑 เข้าสู่ระบบ
          </Link>
        </>
      )}
    </div>
  )
}
