'use client'

/**
 * app/admin/parent-links/page.tsx — ครูจัดการลิงก์ผู้ปกครองรายคน (เฉพาะแอดมิน)
 *
 *  - เห็นรายชื่อนักเรียนทั้งหมด แยกตามชั้น + ค้นหาชื่อ
 *  - "สร้างลิงก์ให้ทุกคนที่ยังไม่มี" ครั้งเดียวจบ
 *  - ต่อเด็กแต่ละคน: คัดลอกลิงก์ / คัดลอกข้อความพร้อมส่ง / ส่งทาง LINE / สร้างใหม่ (ยกเลิกอันเก่า) / ยกเลิก
 *  - เห็นว่าผู้ปกครองเปิดลิงก์ล่าสุดเมื่อไร (ไม่เคยเปิด = อาจยังไม่ได้รับข้อความ)
 *  - "คัดลอกทั้งกลุ่ม" → ได้ ชั้น/ชื่อ/ลิงก์ วางใน Google Sheets ได้ทันที
 *
 * ต้องรัน parent_links.sql ใน Supabase ก่อน
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

type Row = { user_id: string; display_name: string; group_name: string | null; token: string | null; last_opened_at: string | null }

const GROUPS = ['ป.4', 'ป.5', 'ป.6', 'ม.1', 'ม.2', 'ม.3']

export default function AdminParentLinksPage() {
  const router = useRouter()
  const [admin, setAdmin] = useState<any>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [group, setGroup] = useState('all')
  const [q, setQ] = useState('')
  const [toast, setToast] = useState('')
  const [origin, setOrigin] = useState('')

  const say = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2200)
  }

  // ตรวจสิทธิ์แอดมิน (ล็อกอินของแอปเก็บใน localStorage เหมือนหน้าอื่น)
  useEffect(() => {
    setOrigin(window.location.origin)
    try {
      const raw = localStorage.getItem('kidscoddy_user')
      if (!raw) return router.replace('/login')
      const u = JSON.parse(raw)
      if (u?.role !== 'admin') return router.replace('/')
      setAdmin(u)
    } catch {
      router.replace('/login')
    }
  }, [router])

  const load = useCallback(async () => {
    if (!admin) return
    setLoading(true)
    const { data, error } = await supabase.rpc('admin_list_parent_links', { p_admin_id: admin.id })
    if (error || !data?.ok) {
      console.error('admin_list_parent_links', error || data)
      say('โหลดไม่สำเร็จ — รัน parent_links.sql แล้วหรือยัง?')
      setRows([])
    } else {
      setRows(data.rows || [])
    }
    setLoading(false)
  }, [admin])

  useEffect(() => {
    load()
  }, [load])

  const urlOf = (t: string) => `${origin}/parent/${t}`
  const messageOf = (r: Row) =>
    `สวัสดีครับ/ค่ะ ผู้ปกครองของ ${r.display_name} 🙏\n` +
    `ดูความคืบหน้าการบ้านของ ${r.display_name} ได้ที่ลิงก์นี้ (ไม่ต้องล็อกอิน)\n${urlOf(r.token!)}\n` +
    `(ลิงก์นี้เป็นของ ${r.display_name} เท่านั้น กรุณาอย่าแชร์ต่อ)`

  const copy = async (text: string, okMsg: string) => {
    try {
      await navigator.clipboard.writeText(text)
      say(okMsg)
    } catch {
      say('คัดลอกไม่สำเร็จ')
    }
  }

  const issue = async (r: Row, reset = false) => {
    if (!admin) return
    if (reset && !confirm(`สร้างลิงก์ใหม่ให้ ${r.display_name}?\nลิงก์เดิมจะใช้ไม่ได้ทันที (ต้องส่งลิงก์ใหม่ให้ผู้ปกครอง)`)) return
    setBusyId(r.user_id)
    const { data, error } = await supabase.rpc('admin_issue_parent_link', { p_admin_id: admin.id, p_user_id: r.user_id, p_reset: reset })
    setBusyId(null)
    if (error || !data?.ok) return say('ไม่สำเร็จ: ' + (error?.message || data?.error))
    setRows((prev) => prev.map((x) => (x.user_id === r.user_id ? { ...x, token: data.token, last_opened_at: reset ? null : x.last_opened_at } : x)))
    say(reset ? 'สร้างลิงก์ใหม่แล้ว' : 'สร้างลิงก์แล้ว')
  }

  const revoke = async (r: Row) => {
    if (!admin || !confirm(`ยกเลิกลิงก์ของ ${r.display_name}?\nผู้ปกครองจะเปิดลิงก์เดิมไม่ได้อีก`)) return
    setBusyId(r.user_id)
    const { data, error } = await supabase.rpc('admin_revoke_parent_link', { p_admin_id: admin.id, p_user_id: r.user_id })
    setBusyId(null)
    if (error || !data?.ok) return say('ไม่สำเร็จ: ' + (error?.message || data?.error))
    setRows((prev) => prev.map((x) => (x.user_id === r.user_id ? { ...x, token: null, last_opened_at: null } : x)))
    say('ยกเลิกลิงก์แล้ว')
  }

  const issueAll = async () => {
    if (!admin) return
    setLoading(true)
    const { data, error } = await supabase.rpc('admin_issue_all_parent_links', { p_admin_id: admin.id })
    if (error || !data?.ok) {
      setLoading(false)
      return say('ไม่สำเร็จ: ' + (error?.message || data?.error))
    }
    say(`สร้างลิงก์ใหม่ ${data.created} คน`)
    await load()
  }

  const shown = useMemo(
    () =>
      rows.filter((r) => (group === 'all' || r.group_name === group) && (!q.trim() || (r.display_name || '').toLowerCase().includes(q.trim().toLowerCase()))),
    [rows, group, q]
  )
  const missing = rows.filter((r) => !r.token).length

  const copyAll = () => {
    const lines = shown.filter((r) => r.token).map((r) => `${r.group_name || ''}\t${r.display_name}\t${urlOf(r.token!)}`)
    if (lines.length === 0) return say('ยังไม่มีลิงก์ให้คัดลอก')
    copy(lines.join('\n'), `คัดลอก ${lines.length} รายการ (วางใน Google Sheets ได้)`)
  }

  const fmtOpened = (s: string | null) =>
    s ? new Date(s).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ' น.' : null

  if (!admin) return null

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50">
      <div className="max-w-3xl mx-auto px-3 py-4 space-y-3">
        <div className="flex items-center justify-between gap-2 bg-white/95 rounded-3xl border-2 border-purple-200 px-4 py-3">
          <div className="min-w-0">
            <p className="text-sm font-black text-gray-800">👨‍👩‍👧 ลิงก์ผู้ปกครอง</p>
            <p className="text-[11px] font-bold text-gray-500">1 ลิงก์ = 1 เด็ก • ผู้ปกครองเปิดแล้วเห็นแผนที่การบ้านของลูกเท่านั้น ไม่ต้องล็อกอิน</p>
          </div>
          <button type="button" onClick={() => router.back()} className="shrink-0 px-3 py-2 rounded-2xl bg-gray-100 hover:bg-gray-200 text-xs font-black text-gray-700 cursor-pointer">
            ← กลับ
          </button>
        </div>

        <div className="bg-white/95 rounded-3xl border border-indigo-100 px-3 py-3 space-y-2.5">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {['all', ...GROUPS].map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGroup(g)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-black cursor-pointer transition ${group === g ? 'bg-indigo-600 text-white shadow' : 'bg-gray-100 hover:bg-gray-200 text-gray-600'}`}
              >
                {g === 'all' ? 'ทุกชั้น' : g}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="🔍 ค้นหาชื่อเด็ก"
              className="flex-1 min-w-[160px] px-3 py-2 rounded-2xl bg-gray-50 border border-gray-200 text-xs font-bold outline-none focus:border-indigo-400"
            />
            {missing > 0 && (
              <button type="button" onClick={issueAll} className="px-3.5 py-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer">
                ✨ สร้างลิงก์ให้ที่ยังไม่มี ({missing})
              </button>
            )}
            <button type="button" onClick={copyAll} className="px-3.5 py-2 rounded-2xl bg-sky-100 hover:bg-sky-200 text-sky-800 text-xs font-black cursor-pointer">
              📋 คัดลอกทั้งกลุ่ม
            </button>
          </div>
        </div>

        {loading ? (
          <div className="bg-white/85 rounded-3xl p-10 text-center border border-indigo-100 text-sm font-black text-gray-500">กำลังโหลด...</div>
        ) : shown.length === 0 ? (
          <div className="bg-white/85 rounded-3xl p-10 text-center border border-indigo-100 text-sm font-black text-gray-400">ไม่พบนักเรียน</div>
        ) : (
          <div className="space-y-2">
            {shown.map((r) => {
              const busy = busyId === r.user_id
              const opened = fmtOpened(r.last_opened_at)
              return (
                <div key={r.user_id} className="bg-white/95 rounded-2xl border border-gray-100 px-3 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-black text-gray-800 truncate">{r.display_name || 'นักเรียน'}</p>
                      <p className="text-[10px] font-bold text-gray-400">
                        {r.group_name || '-'} •{' '}
                        {!r.token ? 'ยังไม่มีลิงก์' : opened ? `ผู้ปกครองเปิดล่าสุด ${opened}` : 'ยังไม่เคยมีใครเปิด'}
                      </p>
                    </div>
                    {!r.token && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => issue(r)}
                        className="shrink-0 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-black cursor-pointer"
                      >
                        {busy ? '...' : '✨ สร้างลิงก์'}
                      </button>
                    )}
                  </div>
                  {r.token && (
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => copy(urlOf(r.token!), `คัดลอกลิงก์ของ ${r.display_name} แล้ว`)} className="px-2.5 py-1.5 rounded-xl bg-indigo-100 hover:bg-indigo-200 text-indigo-800 text-[11px] font-black cursor-pointer">
                        📋 ลิงก์
                      </button>
                      <button type="button" onClick={() => copy(messageOf(r), 'คัดลอกข้อความพร้อมส่งแล้ว')} className="px-2.5 py-1.5 rounded-xl bg-sky-100 hover:bg-sky-200 text-sky-800 text-[11px] font-black cursor-pointer">
                        💬 ข้อความพร้อมส่ง
                      </button>
                      <a
                        href={`https://line.me/R/share?text=${encodeURIComponent(messageOf(r))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-xl bg-green-100 hover:bg-green-200 text-green-800 text-[11px] font-black"
                      >
                        ส่งทาง LINE
                      </a>
                      <a href={urlOf(r.token)} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-[11px] font-black">
                        👁️ ดูตัวอย่าง
                      </a>
                      <button type="button" disabled={busy} onClick={() => issue(r, true)} className="px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 disabled:opacity-50 text-amber-800 text-[11px] font-black cursor-pointer">
                        🔄 สร้างใหม่
                      </button>
                      <button type="button" disabled={busy} onClick={() => revoke(r)} className="px-2.5 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 disabled:opacity-50 text-rose-800 text-[11px] font-black cursor-pointer">
                        🚫 ยกเลิก
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 px-4 py-2 rounded-full bg-gray-900/90 text-white text-xs font-black shadow-lg z-50">{toast}</div>
      )}
    </div>
  )
}
