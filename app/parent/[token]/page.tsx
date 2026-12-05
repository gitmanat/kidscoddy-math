'use client'

/**
 * app/parent/[token]/page.tsx — หน้าผู้ปกครองรายคน (KidsCoddy)
 *
 *  - ครูส่งลิงก์ /parent/<รหัสลับ> ให้ผู้ปกครองของเด็กแต่ละคน → เปิดแล้วเห็นแผนที่การบ้านของ "ลูกคนนั้น" เลย ไม่ต้องล็อกอิน
 *  - แผนที่เหมือนตอนเด็กล็อกอินเอง: เส้นทางเขียวเมื่อพิชิตด่าน ดาว ตัวละครของลูกยืนที่ด่านปัจจุบัน ค้างเลยกำหนด/ทำครึ่งทาง
 *  - ไม่เห็นเพื่อนคนอื่นเลย (ข้อมูลทั้งหมดมาจาก RPC parent_view ที่คืนเฉพาะของเด็กคนนั้น)
 *  - แตะด่าน → การ์ดสรุปผลของลูกในชุดนั้น (ดูอย่างเดียว ไม่มีปุ่มเริ่มทำ)
 *  - ลิงก์ผิด/ถูกยกเลิก → แจ้งให้ขอลิงก์ใหม่จากครู
 *  - ปุ่ม "เข้าสู่ระบบ" ด้านบน/ล่าง สำหรับคนที่อยากล็อกอิน
 *
 * ต้องรัน parent_links.sql ใน Supabase ก่อน
 */

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { AvatarDisplay } from '@/components/AvatarDisplay'
import HomeworkMap from '@/components/HomeworkMap'
import { ChildSetCard, ChildSummary, computeChildProgress } from '@/components/ChildProgress'

type Completion = { stars: number; score: number; total: number }
const GROUPS = ['ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3']
const REFRESH_MS = 120_000
const NO_FRIENDS: Record<string, any[]> = {} // ผู้ปกครองไม่เห็นเพื่อน

const pad2 = (n: number) => String(n).padStart(2, '0')
const toLocalDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`

type ViewData = {
  child: any
  sets: any[]
  counts: Record<string, number>
  completions: any[]
  weekTopics: any[]
}

function ParentChildContent() {
  const params = useParams<{ token: string }>()
  const token = String(params?.token || '')

  const [data, setData] = useState<ViewData | null>(null)
  const [state, setState] = useState<'loading' | 'ok' | 'invalid' | 'error'>('loading')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [todayStr, setTodayStr] = useState('')

  useEffect(() => {
    setTodayStr(toLocalDateStr(new Date()))
    // หน้านี้ไม่ควรถูกค้นเจอใน Google
    const m = document.createElement('meta')
    m.name = 'robots'
    m.content = 'noindex,nofollow'
    document.head.appendChild(m)
    return () => m.remove()
  }, [])

  const load = useCallback(
    async (silent = false) => {
      if (!token) return
      if (silent) setRefreshing(true)
      try {
        const { data: res, error } = await supabase.rpc('parent_view', { p_token: token })
        if (error) throw error
        if (!res || !res.child) {
          setState('invalid')
          return
        }
        setData({
          child: res.child,
          sets: res.sets || [],
          counts: res.problem_counts || {},
          completions: res.completions || [],
          weekTopics: res.week_topics || [],
        })
        setLastUpdated(new Date())
        setState('ok')
        document.title = `ความคืบหน้าการบ้านของ ${res.child.display_name || 'น้อง'} • KidsCoddy`
      } catch (err) {
        console.error('parent_view error:', err)
        setState((s) => (s === 'ok' ? s : 'error')) // รีเฟรชพลาดตอนมีข้อมูลอยู่แล้ว → คงหน้าเดิมไว้
      } finally {
        setRefreshing(false)
      }
    },
    [token]
  )

  useEffect(() => {
    load()
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') load(true)
    }, REFRESH_MS)
    return () => clearInterval(t)
  }, [load])

  const child = data?.child
  const childGroup = child?.group_name && GROUPS.includes(child.group_name) ? child.group_name : 'all'

  // ชุดโจทย์ของชั้นลูก (กฎเดียวกับหน้า dashboard: ชั้นนั้น + ชุด "ทั่วไป")
  const visibleSets = useMemo(
    () =>
      (data?.sets || []).filter((set: any) => {
        const g = set.target_group || set.grade_level || 'ทั่วไป'
        return childGroup === 'all' || g === childGroup || g === 'ทั่วไป'
      }),
    [data, childGroup]
  )

  // ผลงานของลูกต่อชุด (ใช้คะแนนดีสุดถ้าทำหลายรอบ)
  const completions = useMemo(() => {
    const map: Record<string, Completion> = {}
    visibleSets.forEach((s: any) => {
      map[s.id] = { stars: 0, score: 0, total: data?.counts[String(s.id)] || 0 }
    })
    ;(data?.completions || []).forEach((r: any) => {
      const c = map[r.set_id]
      if (!c) return
      const score = r.score || 0
      if (score >= c.score) c.score = score
      c.stars = Math.max(c.stars, r.stars || 0)
      c.total = data?.counts[String(r.set_id)] || r.total_questions || c.total
    })
    return map
  }, [visibleSets, data])

  const weekTopics = useMemo(() => {
    const m: Record<string, string> = {}
    ;(data?.weekTopics || []).forEach((t: any) => {
      if (t.topic) m[`${String(t.week_start).slice(0, 10)}|${t.group_name}`] = t.topic
    })
    return m
  }, [data])

  // สรุปภาพรวม + รายการที่ค้าง/ทำครึ่งทาง (เฉพาะการบ้านบังคับ)
  const summary = useMemo(() => computeChildProgress(visibleSets, completions, todayStr), [visibleSets, completions, todayStr])

  // การ์ดสรุปผลของลูกในชุดที่แตะ (ดูอย่างเดียว)
  const renderCard = (set: any) => <ChildSetCard set={set} comp={completions[set.id]} child={child} todayStr={todayStr} loginHref="/login" />

  if (state === 'loading') {
    return (
      <Shell>
        <div className="bg-white/85 rounded-3xl p-12 text-center border border-indigo-100 shadow-sm space-y-2">
          <span className="text-4xl">🗺️</span>
          <p className="text-sm font-black text-gray-600">กำลังโหลดแผนที่การบ้าน...</p>
        </div>
      </Shell>
    )
  }

  if (state === 'invalid' || state === 'error' || !data) {
    const invalid = state === 'invalid'
    return (
      <Shell>
        <div className="bg-white/90 rounded-3xl p-10 text-center border border-rose-200 shadow-sm space-y-3">
          <span className="text-4xl">{invalid ? '🔒' : '📡'}</span>
          <p className="text-sm font-black text-rose-700">{invalid ? 'ลิงก์นี้ใช้ไม่ได้หรือถูกยกเลิกแล้ว' : 'โหลดข้อมูลไม่สำเร็จ'}</p>
          <p className="text-xs font-bold text-gray-500">{invalid ? 'กรุณาขอลิงก์ใหม่จากคุณครูนะครับ/คะ' : 'ลองรีเฟรชอีกครั้ง'}</p>
          {!invalid && (
            <button type="button" onClick={() => load()} className="px-4 py-2 rounded-2xl bg-rose-600 text-white text-xs font-black cursor-pointer">
              ลองอีกครั้ง
            </button>
          )}
        </div>
      </Shell>
    )
  }

  return (
    <Shell>
      {/* หัวหน้า: ลูกของเรา */}
      <div className="bg-white/95 rounded-3xl border-2 border-purple-200 px-4 py-3 space-y-3">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 shrink-0 rounded-full overflow-hidden border-2 border-fuchsia-500 bg-white shadow flex items-center justify-center">
            <AvatarDisplay user={child} size="xs" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-black text-gray-800 truncate">👨‍👩‍👧 การบ้านของ {child.display_name || 'น้อง'}</p>
            <p className="text-[11px] font-bold text-gray-500">
              {child.group_name || 'นักเรียน'}
              {child.level ? ` • Lv.${child.level}` : ''}
              {child.streak_days ? ` • 🔥 ทำต่อเนื่อง ${child.streak_days} วัน` : ''}
            </p>
          </div>
          <Link href="/login" className="shrink-0 px-3 py-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-xs font-black shadow active:scale-95">
            🔑 เข้าสู่ระบบ
          </Link>
        </div>

        <ChildSummary progress={summary} />

        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-bold text-gray-400">
            {lastUpdated && `อัปเดตล่าสุด ${lastUpdated.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น. • `}รีเฟรชอัตโนมัติทุก 2 นาที
          </p>
          <button
            type="button"
            onClick={() => load(true)}
            disabled={refreshing}
            className="shrink-0 px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 disabled:opacity-50 text-[11px] font-black text-gray-700 cursor-pointer"
          >
            {refreshing ? '⏳ กำลังโหลด...' : '🔄 รีเฟรช'}
          </button>
        </div>
      </div>

      {/* แผนที่การบ้านของลูก (เหมือนตอนลูกล็อกอินเอง) */}
      <HomeworkMap
        parentView
        sets={visibleSets}
        completions={completions}
        completionsBySet={NO_FRIENDS}
        student={child}
        todayStr={todayStr}
        isAdmin={false}
        renderCard={renderCard}
        weekTopics={weekTopics}
        groups={GROUPS}
        selectedGroup={childGroup}
      />

      <div className="bg-white/95 rounded-3xl border border-indigo-100 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold text-gray-600">อยากดูละเอียดกว่านี้ หรือให้น้องทำการบ้านเอง? เข้าสู่ระบบได้เลย</p>
        <Link href="/login" className="px-4 py-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black">
          เข้าสู่ระบบ →
        </Link>
      </div>
    </Shell>
  )
}

// Next.js 16: useParams() ต้องอยู่ใน <Suspense> (ไม่งั้นขึ้น Blocking Route)
export default function ParentChildPage() {
  return (
    <Suspense
      fallback={
        <Shell>
          <div className="bg-white/85 rounded-3xl p-12 text-center border border-indigo-100 shadow-sm space-y-2">
            <span className="text-4xl">🗺️</span>
            <p className="text-sm font-black text-gray-600">กำลังโหลดแผนที่การบ้าน...</p>
          </div>
        </Shell>
      }
    >
      <ParentChildContent />
    </Suspense>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50">
      <div className="max-w-3xl mx-auto px-3 py-4 space-y-3">{children}</div>
    </div>
  )
}
