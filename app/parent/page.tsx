'use client'

/**
 * app/parent/page.tsx — หน้าสำหรับผู้ปกครอง (KidsCoddy)
 *
 *  - เปิดจากลิงก์ได้เลย ไม่ต้องล็อกอิน: /parent  (ตั้งชั้นล่วงหน้าได้ เช่น /parent?g=ป.5)
 *  - แสดงเฉพาะ "แผนที่การบ้าน" แบบดูอย่างเดียว (HomeworkMap readOnly) — ใครพิชิตด่านไหนแล้วบ้าง
 *  - ผู้ปกครองเลือกชั้น + เลือก "ลูกของฉัน" ได้ → กรอบสีชมพูไฮไลต์ลูกบนแผนที่ (จำค่าไว้ในเครื่อง)
 *  - แตะด่าน → ดูรายชื่อคนที่ทำแล้ว (ไม่มีปุ่มเริ่มทำ / ไม่มีเมนูแอดมิน)
 *  - รีเฟรชอัตโนมัติทุก 2 นาที + ปุ่มรีเฟรช
 *  - อยากล็อกอิน → ปุ่ม "เข้าสู่ระบบ" ด้านบน/ล่างพาไป /login
 *
 * ข้อมูลที่ดึง (อ่านอย่างเดียว ผ่าน supabase anon key เหมือนหน้า dashboard):
 *   problem_sets, special_quests (เพื่อซ่อนชุดพิเศษ), homework_week_topics,
 *   users (เฉพาะ role = student และเฉพาะคอลัมน์ที่ใช้แสดงอวาตาร์), set_completions
 *   ไม่ดึง problems / ข้อสอบ / ข้อความ / เหรียญ / XP ใดๆ
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { AvatarDisplay } from '@/components/AvatarDisplay'
import HomeworkMap from '@/components/HomeworkMap'

const GROUPS = ['ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3']
/** true = แสดงเฉพาะชื่อแรกของเด็ก (เช่น "น้องมายด์ ใจดี" → "น้องมายด์") เพื่อความเป็นส่วนตัว */
const MASK_NAMES = false
const REFRESH_MS = 120_000

const pad2 = (n: number) => String(n).padStart(2, '0')
const toLocalDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const parseDateStr = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const getSetDate = (set: any): string => {
  if (set?.target_date) return String(set.target_date).slice(0, 10)
  if (set?.created_at) return toLocalDateStr(new Date(set.created_at))
  return ''
}
const shownName = (name: any) => {
  const n = String(name || 'นักเรียน').trim()
  return MASK_NAMES ? n.split(/\s+/)[0] : n
}

function PersonRow({ user, right, highlight }: { user: any; right: ReactNode; highlight?: boolean }) {
  return (
    <div className={`flex items-center gap-2 px-2 py-1.5 rounded-xl border ${highlight ? 'bg-fuchsia-50 border-fuchsia-300' : 'bg-gray-50 border-gray-100'}`}>
      <span className={`w-8 h-8 rounded-full overflow-hidden border-2 bg-white shrink-0 ${highlight ? 'border-fuchsia-500' : 'border-white'}`}>
        <AvatarDisplay user={user} size="xs" />
      </span>
      <span className="flex-1 min-w-0 truncate text-xs font-black text-gray-800">{user.display_name || 'นักเรียน'}</span>
      <span className="text-[11px] font-black shrink-0">{right}</span>
    </div>
  )
}

export default function ParentPage() {
  const [sets, setSets] = useState<any[]>([])
  const [specialIds, setSpecialIds] = useState<string[]>([])
  const [weekTopics, setWeekTopics] = useState<Record<string, string>>({})
  const [students, setStudents] = useState<any[]>([])
  const [completionsBySet, setCompletionsBySet] = useState<Record<string, any[]>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [todayStr, setTodayStr] = useState('')
  const [group, setGroup] = useState('all')
  const [childId, setChildId] = useState('')
  const [copied, setCopied] = useState(false)

  // ค่าเริ่มต้น: จาก URL (?g=ป.5&child=<id>) ก่อน แล้วค่อยใช้ค่าที่จำไว้ในเครื่อง
  useEffect(() => {
    setTodayStr(toLocalDateStr(new Date()))
    try {
      const p = new URLSearchParams(window.location.search)
      const g = p.get('g') || localStorage.getItem('kc_parent_group') || 'all'
      const c = p.get('child') || localStorage.getItem('kc_parent_child') || ''
      if (g === 'all' || GROUPS.includes(g)) setGroup(g)
      if (c) setChildId(c)
    } catch {}
    document.title = 'ความคืบหน้าการบ้าน • KidsCoddy'
    // หน้านี้ไม่ควรถูกค้นเจอใน Google
    const m = document.createElement('meta')
    m.name = 'robots'
    m.content = 'noindex,nofollow'
    document.head.appendChild(m)
    return () => m.remove()
  }, [])

  const changeGroup = (g: string) => {
    setGroup(g)
    try {
      localStorage.setItem('kc_parent_group', g)
    } catch {}
  }
  const changeChild = (id: string) => {
    setChildId(id)
    try {
      if (id) localStorage.setItem('kc_parent_child', id)
      else localStorage.removeItem('kc_parent_child')
    } catch {}
  }

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true)
    else setLoading(true)
    try {
      const [setsRes, specialRes, topicRes, usersRes] = await Promise.all([
        supabase.from('problem_sets').select('*').order('created_at', { ascending: false }),
        supabase.from('special_quests').select('target_set_id').eq('is_active', true),
        supabase.from('homework_week_topics').select('week_start, group_name, topic'),
        supabase
          .from('users')
          .select('id, display_name, group_name, avatar_config, avatar_url, avatar_frame, equipped_title, equipped_hat, equipped_glasses, equipped_bg')
          .eq('role', 'student'),
      ])
      if (setsRes.error) throw setsRes.error
      if (usersRes.error) throw usersRes.error

      // นักเรียน (ซ่อนนามสกุลได้ด้วย MASK_NAMES)
      const userMap: Record<string, any> = {}
      const studentList = (usersRes.data || []).map((u: any) => {
        const v = { ...u, display_name: shownName(u.display_name) }
        userMap[u.id] = v
        return v
      })

      // ผู้ที่ทำแต่ละชุด — ดึงเป็นหน้าๆ (Supabase ตัดที่ 1,000 แถว/ครั้ง)
      const PAGE = 1000
      let rows: any[] = []
      for (let from = 0; ; from += PAGE) {
        const { data, error: e } = await supabase
          .from('set_completions')
          .select('set_id, user_id, score, total_questions, completed_at')
          .order('completed_at', { ascending: true })
          .order('user_id', { ascending: true })
          .range(from, from + PAGE - 1)
        if (e) throw e
        if (!data || data.length === 0) break
        rows = rows.concat(data)
        if (data.length < PAGE) break
      }

      // 1 คน / 1 ชุด = 1 รายการ (ลำดับตามเวลาที่ทำครั้งแรก, ใช้คะแนนดีสุด, ครบ 100% ถ้าเคยทำเต็ม)
      const grouped: Record<string, any[]> = {}
      const seen: Record<string, any> = {}
      rows.forEach((r) => {
        const user = userMap[r.user_id]
        if (!user) return // ข้ามแอดมิน/ครู (โหลดเฉพาะ role = student)
        const key = `${r.set_id}|${r.user_id}`
        const score = r.score || 0
        const total = r.total_questions || 0
        const perfect = total > 0 && score >= total
        const cur = seen[key]
        if (cur) {
          if (score > cur.score) {
            cur.score = score
            cur.total = total || cur.total
          }
          if (perfect) cur.isPerfect = true
          return
        }
        const entry = { ...user, score, total, isPerfect: perfect, completedAt: r.completed_at }
        seen[key] = entry
        ;(grouped[r.set_id] ||= []).push(entry)
      })

      const topics: Record<string, string> = {}
      if (!topicRes.error) {
        ;(topicRes.data || []).forEach((t: any) => {
          if (t.topic) topics[`${String(t.week_start).slice(0, 10)}|${t.group_name}`] = t.topic
        })
      }

      setSets(setsRes.data || [])
      setSpecialIds(specialRes.error ? [] : (specialRes.data || []).map((q: any) => q.target_set_id).filter(Boolean))
      setWeekTopics(topics)
      setStudents(studentList)
      setCompletionsBySet(grouped)
      setLastUpdated(new Date())
      setError('')
    } catch (err) {
      console.error('parent view load error:', err)
      setError('โหลดข้อมูลไม่สำเร็จ ลองรีเฟรชอีกครั้งนะครับ')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    load()
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') load(true)
    }, REFRESH_MS)
    return () => clearInterval(t)
  }, [load])

  // ชุดโจทย์ตามชั้นที่เลือก (กฎเดียวกับหน้า dashboard: ชั้นนั้น + ชุด "ทั่วไป", ซ่อนชุดพิเศษ)
  const visibleSets = useMemo(
    () =>
      sets.filter((set) => {
        if (specialIds.includes(set.id)) return false
        const g = set.target_group || set.grade_level || 'ทั่วไป'
        return group === 'all' || g === group || g === 'ทั่วไป'
      }),
    [sets, specialIds, group]
  )

  const childOptions = useMemo(
    () =>
      students
        .filter((u) => group === 'all' || u.group_name === group)
        .sort((a, b) => String(a.display_name || '').localeCompare(String(b.display_name || ''), 'th')),
    [students, group]
  )
  const child = students.find((u) => u.id === childId) || null

  const copyLink = async () => {
    try {
      const u = new URL(window.location.origin + window.location.pathname)
      if (group !== 'all') u.searchParams.set('g', group)
      await navigator.clipboard.writeText(u.toString())
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  // การ์ดรายละเอียดด่าน (ดูอย่างเดียว): ใครทำครบ / ทำบางส่วน
  const renderCard = (set: any) => {
    const people: any[] = completionsBySet[set.id] || []
    const perfect = people.filter((p) => p.isPerfect)
    const partial = people.filter((p) => !p.isPerfect)
    const mine = child ? people.find((p) => p.id === child.id) : null
    const d = getSetDate(set)
    const dateText = d ? parseDateStr(d).toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long' }) : ''
    const g = set.target_group || set.grade_level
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

        {child && (
          <div className={`px-3 py-2 rounded-2xl border text-xs font-black ${mine?.isPerfect ? 'bg-emerald-50 border-emerald-300 text-emerald-800' : mine ? 'bg-orange-50 border-orange-300 text-orange-800' : 'bg-gray-50 border-gray-200 text-gray-600'}`}>
            {child.display_name}: {mine?.isPerfect ? '✅ ทำครบ 100% แล้ว' : mine ? `🟠 ทำแล้ว ${mine.score}/${mine.total} ข้อ` : '⭕ ยังไม่ได้ทำชุดนี้'}
          </div>
        )}

        {people.length === 0 ? (
          <p className="text-center text-xs font-bold text-gray-400 py-3">ยังไม่มีใครทำชุดนี้</p>
        ) : (
          <>
            {perfect.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-black text-emerald-700">✅ ทำครบ 100% ({perfect.length} คน)</p>
                {perfect.map((p) => (
                  <PersonRow key={p.id} user={p} highlight={p.id === childId} right={<span className="text-emerald-600">เต็ม {p.score}/{p.total}</span>} />
                ))}
              </div>
            )}
            {partial.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-black text-orange-700">🟠 ทำบางส่วน ({partial.length} คน)</p>
                {partial.map((p) => (
                  <PersonRow key={p.id} user={p} highlight={p.id === childId} right={<span className="text-orange-600">{p.score}/{p.total}</span>} />
                ))}
              </div>
            )}
          </>
        )}

        <Link href="/login" className="block text-center px-4 py-2.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-black">
          🔑 เข้าสู่ระบบเพื่อทำการบ้าน
        </Link>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50">
      <div className="max-w-3xl mx-auto px-3 py-4 space-y-3">
        {/* หัวหน้า */}
        <div className="flex items-center justify-between gap-2 bg-white/95 rounded-3xl border-2 border-purple-200 px-4 py-3">
          <div className="min-w-0">
            <p className="text-sm font-black text-gray-800">👨‍👩‍👧 ความคืบหน้าการบ้าน • KidsCoddy</p>
            <p className="text-[11px] font-bold text-gray-500">หน้าสำหรับผู้ปกครอง • ดูอย่างเดียว ไม่ต้องล็อกอิน</p>
          </div>
          <Link href="/login" className="shrink-0 px-3.5 py-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-xs font-black shadow active:scale-95">
            🔑 เข้าสู่ระบบ
          </Link>
        </div>

        {/* ตัวเลือก: ชั้น + ลูกของฉัน */}
        <div className="bg-white/95 rounded-3xl border border-indigo-100 px-3 py-3 space-y-2.5">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5" style={{ scrollbarWidth: 'thin' }}>
            {['all', ...GROUPS].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => changeGroup(g)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-black cursor-pointer transition ${group === g ? 'bg-indigo-600 text-white shadow' : 'bg-gray-100 hover:bg-gray-200 text-gray-600'}`}
              >
                {g === 'all' ? 'ทุกระดับชั้น' : g}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 flex-1 min-w-[200px] px-3 py-1.5 rounded-2xl bg-fuchsia-50 border border-fuchsia-200">
              <span className="text-[11px] font-black text-fuchsia-800 shrink-0">💖 ลูกของฉัน</span>
              <select
                value={childId}
                onChange={(e) => changeChild(e.target.value)}
                className="flex-1 min-w-0 bg-transparent text-xs font-extrabold text-gray-800 outline-none cursor-pointer"
              >
                <option value="">— ไม่เลือก —</option>
                {child && !childOptions.some((u) => u.id === child.id) && <option value={child.id}>{child.display_name}</option>}
                {childOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.display_name}
                    {group === 'all' && u.group_name ? ` (${u.group_name})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => load(true)}
              disabled={refreshing || loading}
              className="px-3 py-2 rounded-2xl bg-gray-100 hover:bg-gray-200 disabled:opacity-50 text-[11px] font-black text-gray-700 cursor-pointer"
            >
              {refreshing ? '⏳ กำลังโหลด...' : '🔄 รีเฟรช'}
            </button>
            <button type="button" onClick={copyLink} className="px-3 py-2 rounded-2xl bg-gray-100 hover:bg-gray-200 text-[11px] font-black text-gray-700 cursor-pointer">
              {copied ? '✅ คัดลอกแล้ว' : '🔗 คัดลอกลิงก์'}
            </button>
          </div>
          {lastUpdated && (
            <p className="text-[10px] font-bold text-gray-400">
              อัปเดตล่าสุด {lastUpdated.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น. • รีเฟรชอัตโนมัติทุก 2 นาที
            </p>
          )}
        </div>

        {/* แผนที่การบ้าน (ดูอย่างเดียว) */}
        {loading ? (
          <div className="bg-white/85 rounded-3xl p-12 text-center border border-indigo-100 shadow-sm space-y-2">
            <span className="text-4xl">🗺️</span>
            <p className="text-sm font-black text-gray-600">กำลังโหลดแผนที่การบ้าน...</p>
          </div>
        ) : error && sets.length === 0 ? (
          <div className="bg-white/85 rounded-3xl p-10 text-center border border-rose-200 shadow-sm space-y-3">
            <p className="text-sm font-black text-rose-700">{error}</p>
            <button type="button" onClick={() => load()} className="px-4 py-2 rounded-2xl bg-rose-600 text-white text-xs font-black cursor-pointer">
              ลองอีกครั้ง
            </button>
          </div>
        ) : (
          <HomeworkMap
            readOnly
            highlightId={childId || null}
            sets={visibleSets}
            completions={{}}
            completionsBySet={completionsBySet}
            student={null}
            todayStr={todayStr}
            isAdmin={false}
            renderCard={renderCard}
            weekTopics={weekTopics}
            groups={GROUPS}
            selectedGroup={group}
          />
        )}

        {/* ชวนล็อกอิน */}
        <div className="bg-white/95 rounded-3xl border border-indigo-100 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-gray-600">เป็นนักเรียน? เข้าสู่ระบบเพื่อทำการบ้าน สะสมเหรียญ และเล่นเกมปราบอสูร 🐉</p>
          <Link href="/login" className="px-4 py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black">
            เข้าสู่ระบบ →
          </Link>
        </div>
      </div>
    </div>
  )
}
