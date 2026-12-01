'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import type { KidChatMode } from '@/lib/kidchat'

// 🛡️ ศูนย์ดูแลแชทเพื่อน (เฉพาะแอดมิน)
//  - สวิตช์โหมดแชท: ปิด / ข้อความสำเร็จรูป / พิมพ์ได้  + เปิด-ปิดการส่งคำชวน
//  - ข้อความที่เด็กรายงาน (ซ่อนอัตโนมัติเมื่อมีผู้รายงาน 2 คนขึ้นไป)
//  - ประวัติแชททั้งหมด ซ่อน/แสดงข้อความ พักแชทเด็กรายคน

type Overview = {
  mode: KidChatMode
  invites_enabled: boolean
  muted: { student_id: string; display_name: string; until: string }[]
  reports_pending: number
}

type AdminMsg = {
  id: string
  room_id: string
  room_code: string | null
  sender_id: string
  sender_name: string
  group_name: string | null
  kind: 'quick' | 'text'
  body: string
  hidden: boolean
  created_at: string
  reports: number
  sender_muted: boolean
}

const MODES: { key: KidChatMode; label: string; desc: string }[] = [
  { key: 'off', label: '🚫 ปิดแชท', desc: 'เด็กคุยกันไม่ได้เลย' },
  { key: 'quick', label: '💬 ข้อความสำเร็จรูป', desc: 'กดข้อความ/อีโมจิที่ครูกำหนด (ปลอดภัยที่สุด)' },
  { key: 'free', label: '⌨️ พิมพ์เองได้', desc: 'พิมพ์ได้ไม่เกิน 120 ตัวอักษร ผ่านตัวกรอง' },
]

const fmt = (iso: string) => new Date(iso).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })

export default function AdminKidChatPage() {
  const router = useRouter()
  const [me, setMe] = useState<any>(null)
  const [overview, setOverview] = useState<Overview | null>(null)
  const [tab, setTab] = useState<'reported' | 'all'>('reported')
  const [messages, setMessages] = useState<AdminMsg[]>([])
  const [studentFilter, setStudentFilter] = useState<{ id: string; name: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const stored = localStorage.getItem('kidscoddy_user')
    if (!stored) {
      router.push('/login')
      return
    }
    const u = JSON.parse(stored)
    if (u.role !== 'admin') {
      router.replace('/dashboard')
      return
    }
    setMe(u)
  }, [router])

  const loadAll = useCallback(async () => {
    if (!me?.id) return
    const [ov, ms] = await Promise.all([
      supabase.rpc('kidchat_admin_overview', { p_admin_id: me.id }),
      supabase.rpc('kidchat_admin_messages', {
        p_admin_id: me.id,
        p_only_reported: tab === 'reported',
        p_student_id: studentFilter?.id ?? null,
        p_limit: 150,
      }),
    ])
    if (ov.data && !ov.data.error) setOverview(ov.data)
    if (ms.data && !ms.data.error) setMessages(ms.data.messages || [])
    setLoading(false)
  }, [me?.id, tab, studentFilter?.id])

  useEffect(() => {
    if (!me?.id) return
    loadAll()
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') loadAll()
    }, 15_000)
    return () => clearInterval(t)
  }, [me?.id, loadAll])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 3500)
    return () => clearTimeout(t)
  }, [notice])

  // ทุกการกระทำ: เรียก RPC → แจ้งผล → โหลดใหม่
  const act = async (fn: string, args: Record<string, any>, okText: string) => {
    const { data, error } = await supabase.rpc(fn, { p_admin_id: me.id, ...args })
    if (error || !data || data.error) {
      setNotice('ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง')
      return
    }
    setNotice(okText)
    loadAll()
  }

  const setSettings = (mode: KidChatMode, invites: boolean) =>
    act('kidchat_admin_set_settings', { p_mode: mode, p_invites_enabled: invites }, 'บันทึกการตั้งค่าแล้ว ✓')

  if (!me || loading) {
    return <div className="min-h-screen flex items-center justify-center text-indigo-600 font-bold">กำลังเปิดศูนย์ดูแลแชทเพื่อน...</div>
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white/90 backdrop-blur-md p-5 rounded-3xl shadow-sm border border-indigo-100">
          <div>
            <h1 className="text-xl font-black text-gray-800">🛡️ ดูแลแชทเพื่อน</h1>
            <p className="text-xs text-gray-500 mt-1">ตั้งค่า ตรวจข้อความที่ถูกรายงาน และดูประวัติแชทในห้องเกม</p>
          </div>
          <div className="flex gap-2">
            <button onClick={() => router.push('/admin/chat')} className="px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-extrabold rounded-xl cursor-pointer">
              💬 แชทกับนักเรียน
            </button>
            <button onClick={() => router.push('/dashboard')} className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-extrabold rounded-xl cursor-pointer">
              🏠 หน้าหลัก
            </button>
          </div>
        </div>

        {notice && <div className="px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">{notice}</div>}

        {/* ตั้งค่า */}
        <div className="bg-white/95 rounded-3xl border border-indigo-100 shadow-sm p-5 space-y-4">
          <p className="text-sm font-black text-gray-800">โหมดแชทระหว่างเด็ก</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {MODES.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => overview && setSettings(m.key, overview.invites_enabled)}
                className={`text-left p-3 rounded-2xl border-2 transition cursor-pointer ${
                  overview?.mode === m.key ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200 bg-white hover:bg-gray-50'
                }`}
              >
                <p className="text-sm font-black text-gray-800">{m.label}</p>
                <p className="text-[11px] font-semibold text-gray-500 mt-0.5">{m.desc}</p>
              </button>
            ))}
          </div>
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={overview?.invites_enabled ?? true}
              onChange={(e) => overview && setSettings(overview.mode, e.target.checked)}
              className="w-5 h-5 accent-indigo-600"
            />
            <span className="text-sm font-bold text-gray-700">เปิดให้เด็กส่งคำชวนเล่นเกมถึงเพื่อนร่วมกลุ่ม</span>
          </label>

          {overview && overview.muted.length > 0 && (
            <div className="pt-2 border-t border-gray-100">
              <p className="text-xs font-black text-gray-500 mb-2">🌙 เด็กที่ถูกพักแชทอยู่</p>
              <div className="flex flex-wrap gap-2">
                {overview.muted.map((m) => (
                  <span key={m.student_id} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">
                    {m.display_name} • ถึง {fmt(m.until)}
                    <button
                      type="button"
                      onClick={() => act('kidchat_admin_set_mute', { p_student_id: m.student_id, p_minutes: 0 }, 'ปลดพักแชทแล้ว ✓')}
                      className="font-black text-amber-600 hover:underline cursor-pointer"
                    >
                      ปลด
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ข้อความ */}
        <div className="bg-white/95 rounded-3xl border border-indigo-100 shadow-sm p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('reported')}
              className={`px-4 py-2 rounded-full text-xs font-extrabold border cursor-pointer ${
                tab === 'reported' ? 'bg-rose-500 text-white border-rose-500' : 'bg-white text-gray-600 border-gray-200'
              }`}
            >
              🚩 ถูกรายงาน{overview && overview.reports_pending > 0 ? ` (${overview.reports_pending})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`px-4 py-2 rounded-full text-xs font-extrabold border cursor-pointer ${
                tab === 'all' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200'
              }`}
            >
              📜 ข้อความล่าสุด
            </button>
            {studentFilter && (
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-700">
                เฉพาะ: {studentFilter.name}
                <button type="button" onClick={() => setStudentFilter(null)} className="font-black cursor-pointer">
                  ✕
                </button>
              </span>
            )}
          </div>

          {messages.length === 0 ? (
            <p className="text-center py-10 text-sm font-bold text-gray-400">
              {tab === 'reported' ? '🎉 ไม่มีข้อความที่ถูกรายงานค้างอยู่' : 'ยังไม่มีข้อความ'}
            </p>
          ) : (
            <div className="space-y-2">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`p-4 rounded-2xl border flex flex-col gap-2 ${
                    m.reports > 0 ? 'border-rose-200 bg-rose-50/40' : 'border-gray-100 bg-gray-50/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setStudentFilter({ id: m.sender_id, name: m.sender_name })}
                      className="font-black text-gray-800 hover:underline cursor-pointer"
                    >
                      {m.sender_name}
                    </button>
                    <span className="text-gray-400">({m.group_name || 'ทั่วไป'})</span>
                    <span className="text-gray-400">• {fmt(m.created_at)}</span>
                    <span className="text-gray-400">• ห้อง {m.room_code || m.room_id.slice(0, 6)}</span>
                    {m.reports > 0 && <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black">🚩 {m.reports} รายงาน</span>}
                    {m.hidden && <span className="px-2 py-0.5 rounded-full bg-gray-300 text-gray-700 text-[10px] font-black">ซ่อนอยู่</span>}
                    {m.sender_muted && <span className="px-2 py-0.5 rounded-full bg-amber-200 text-amber-800 text-[10px] font-black">ถูกพักแชท</span>}
                  </div>

                  <p className="text-sm font-bold text-gray-800 break-words bg-white rounded-xl border border-gray-100 px-3 py-2">{m.body}</p>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => act('kidchat_admin_hide', { p_message_id: m.id, p_hidden: !m.hidden }, m.hidden ? 'แสดงข้อความแล้ว' : 'ซ่อนข้อความแล้ว')}
                      className="px-3 py-1.5 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-[11px] font-extrabold text-gray-700 cursor-pointer"
                    >
                      {m.hidden ? '👁 แสดงข้อความ' : '🙈 ซ่อนข้อความ'}
                    </button>
                    {m.reports > 0 && (
                      <button
                        type="button"
                        onClick={() => act('kidchat_admin_resolve_reports', { p_message_id: m.id }, 'ปิดรายงานแล้ว ✓')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-[11px] font-extrabold text-white cursor-pointer"
                      >
                        ✓ ตรวจแล้ว ปิดรายงาน
                      </button>
                    )}
                    {m.sender_muted ? (
                      <button
                        type="button"
                        onClick={() => act('kidchat_admin_set_mute', { p_student_id: m.sender_id, p_minutes: 0 }, 'ปลดพักแชทแล้ว ✓')}
                        className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-[11px] font-extrabold text-amber-800 cursor-pointer"
                      >
                        ปลดพักแชท
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => act('kidchat_admin_set_mute', { p_student_id: m.sender_id, p_minutes: 60 }, 'พักแชท 1 ชั่วโมงแล้ว')}
                          className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[11px] font-extrabold text-amber-800 cursor-pointer"
                        >
                          🌙 พักแชท 1 ชม.
                        </button>
                        <button
                          type="button"
                          onClick={() => act('kidchat_admin_set_mute', { p_student_id: m.sender_id, p_minutes: 1440 }, 'พักแชท 1 วันแล้ว')}
                          className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[11px] font-extrabold text-amber-800 cursor-pointer"
                        >
                          🌙 พักแชท 1 วัน
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
