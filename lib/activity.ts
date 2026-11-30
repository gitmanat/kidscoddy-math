'use client'

import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'

// =====================================================================
// ✏️ ครูเห็นว่าเด็กกำลังทำข้อไหนอยู่
//   เด็ก: useActivityReporter() ใช้ในหน้า practice  → รายงานตำแหน่งตัวเอง
//   ครู : useStudentActivity()  ใช้ในหน้า /admin/chat → ดึงทุก 10 วินาที
// =====================================================================

// เกณฑ์ "น่าจะติด" — ปรับตัวเลขได้ตามวัยของเด็ก
export const STUCK_SECONDS = 180 // อยู่ข้อเดียวเกิน 3 นาที
export const STUCK_WRONG = 3 //     หรือตอบผิดตั้งแต่ 3 ครั้ง

export type ActivityRow = {
  student_id: string
  set_id: string
  set_title: string | null
  problem_id: string
  problem_no: number
  problem_total: number
  wrong_count: number
  seconds_on_problem: number
  question_text: string | null
}

export const isStuck = (a: ActivityRow) => a.seconds_on_problem >= STUCK_SECONDS || a.wrong_count >= STUCK_WRONG

export const minutesText = (sec: number) => (sec < 60 ? 'ไม่ถึงนาที' : `${Math.floor(sec / 60)} นาที`)

// ---------------------------------------------------------------------
// ฝั่งเด็ก: เรียกในหน้า practice (เรียกก่อน early return ของหน้า)
//  - ส่งเมื่อเปลี่ยนข้อ หรือตอบผิดเพิ่ม (หน่วง 400ms กันกดข้ามรัว)
//  - ส่งซ้ำทุก 30 วินาทีตอนแท็บเปิดอยู่ เพื่อบอกว่ายังอยู่ข้อนี้
//  - ออกจากหน้า / ทำจบชุด → ลบสถานะ (ถ้าปิดแท็บกะทันหัน ข้อมูลหมดอายุเองใน 150 วินาที)
// ---------------------------------------------------------------------
export function useActivityReporter({
  me,
  setId,
  problemId,
  problemNo,
  total,
  wrongCount,
  enabled,
}: {
  me: any
  setId: string
  problemId?: string | number | null
  problemNo: number
  total: number
  wrongCount: number
  enabled: boolean
}) {
  const uid: string | null = me?.id && me.role !== 'admin' ? me.id : null
  const argsRef = useRef<any>(null)

  const send = () => {
    const a = argsRef.current
    if (!a) return
    // supabase.rpc() เป็น lazy ต้องมี .then() ถึงจะยิงจริง
    supabase.rpc('activity_set', a).then(
      () => {},
      () => {}
    )
  }

  const clear = (id: string) => {
    supabase.rpc('activity_clear', { p_user_id: id }).then(
      () => {},
      () => {}
    )
  }

  useEffect(() => {
    if (!uid) return
    if (!enabled || problemId == null) {
      argsRef.current = null
      clear(uid)
      return
    }
    argsRef.current = {
      p_user_id: uid,
      p_set_id: String(setId),
      p_problem_id: String(problemId),
      p_problem_no: problemNo,
      p_problem_total: total,
      p_wrong_count: wrongCount,
    }
    const t = setTimeout(send, 400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, setId, problemId, problemNo, total, wrongCount, enabled])

  useEffect(() => {
    if (!uid) return
    const beat = () => {
      if (document.visibilityState === 'visible') send()
    }
    const t = setInterval(beat, 30_000)
    document.addEventListener('visibilitychange', beat)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', beat)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid])

  useEffect(() => {
    if (!uid) return
    return () => clear(uid)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid])
}

// ---------------------------------------------------------------------
// ฝั่งครู: ดึงรายการเด็กที่กำลังทำโจทย์อยู่ (อัปเดตทุก 10 วินาที)
// ---------------------------------------------------------------------
export function useStudentActivity(adminId?: string) {
  const [map, setMap] = useState<Record<string, ActivityRow>>({})

  useEffect(() => {
    if (!adminId) return
    let cancelled = false
    const load = async () => {
      if (document.visibilityState !== 'visible') return
      const { data } = await supabase.rpc('activity_list', { p_admin_id: adminId })
      if (cancelled || !data || data.error) return
      const next: Record<string, ActivityRow> = {}
      ;(data.rows || []).forEach((r: ActivityRow) => {
        next[r.student_id] = r
      })
      setMap(next)
    }
    load()
    const t = setInterval(load, 10_000)
    document.addEventListener('visibilitychange', load)
    return () => {
      cancelled = true
      clearInterval(t)
      document.removeEventListener('visibilitychange', load)
    }
  }, [adminId])

  return map
}
