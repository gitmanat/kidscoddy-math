'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { AvatarDisplay } from '@/components/AvatarDisplay'
import { kidChatErrorText } from '@/lib/kidchat'

// 📨 ชวนเพื่อนเข้าห้อง: เด็กเลือกได้ว่าจะส่งรหัสห้องให้ใคร
//  - แสดงเฉพาะเพื่อนร่วมกลุ่มเรียน (เซิร์ฟเวอร์เช็กซ้ำตอนส่ง)
//  - คนที่ออนไลน์ขึ้นก่อน (ดูจาก last_seen_at ภายใน 3 นาที เหมือนลีดเดอร์บอร์ด)

type Friend = { id: string; display_name: string; last_seen_at: string | null; [k: string]: any }

const ONLINE_MS = 3 * 60 * 1000
const AVATAR_COLUMNS =
  'id, display_name, group_name, avatar_config, avatar_url, avatar_frame, equipped_title, equipped_hat, equipped_glasses, equipped_bg'

export default function FriendInviteModal({
  me,
  code,
  mode,
  label,
  onClose,
}: {
  me: any
  code: string
  mode: 'versus' | 'coop'
  label?: string
  onClose: () => void
}) {
  const [friends, setFriends] = useState<Friend[]>([])
  const [loading, setLoading] = useState(true)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [sentIds, setSentIds] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState('')
  const [sending, setSending] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [now, setNow] = useState(0)

  useEffect(() => {
    let cancelled = false
    setNow(Date.now())
    ;(async () => {
      const { data } = await supabase.rpc('kidchat_classmates', { p_user_id: me.id })
      if (cancelled) return
      const base: Friend[] = data?.friends || []
      if (base.length === 0) {
        setFriends([])
        setLoading(false)
        return
      }
      // ดึงข้อมูลอวาตาร์ (ใช้ชุดคอลัมน์เดียวกับลีดเดอร์บอร์ดใน Dashboard)
      const { data: avatars } = await supabase
        .from('users')
        .select(AVATAR_COLUMNS)
        .in('id', base.map((f) => f.id))
      if (cancelled) return
      const byId = new Map<string, any>((avatars || []).map((a: any) => [a.id, a]))
      setFriends(base.map((f) => ({ ...(byId.get(f.id) || {}), ...f })))
      setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [me.id])

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return friends
      .map((f) => ({
        ...f,
        online: !!f.last_seen_at && !!now && now - new Date(f.last_seen_at).getTime() < ONLINE_MS,
      }))
      .filter((f) => (q ? (f.display_name || '').toLowerCase().includes(q) : true))
      .sort((a, b) => Number(b.online) - Number(a.online) || (a.display_name || '').localeCompare(b.display_name || '', 'th'))
  }, [friends, search, now])

  const toggle = (id: string) => {
    if (sentIds.has(id)) return
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else if (next.size < 20) next.add(id)
      return next
    })
  }

  const send = async () => {
    if (picked.size === 0 || sending) return
    setSending(true)
    setMsg(null)
    const { data, error } = await supabase.rpc('kidchat_send_invites', {
      p_user_id: me.id,
      p_code: code,
      p_mode: mode,
      p_label: label || null,
      p_to: Array.from(picked),
    })
    setSending(false)
    if (error || !data || data.error) {
      setMsg({ ok: false, text: kidChatErrorText(data?.error) })
      return
    }
    setSentIds((prev) => new Set([...prev, ...picked]))
    setPicked(new Set())
    setMsg({ ok: true, text: `ส่งคำชวนให้เพื่อน ${data.sent} คนแล้ว 🎉 รอเพื่อนกดเข้าห้องนะ` })
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div
        className="w-full sm:max-w-md max-h-[88vh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 pt-4 pb-3 bg-gradient-to-r from-purple-600 to-pink-500 text-white">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-black">📨 ชวนเพื่อนเล่นด้วยกัน</h3>
            <button type="button" onClick={onClose} className="w-8 h-8 rounded-full bg-white/25 hover:bg-white/40 font-black cursor-pointer">
              ✕
            </button>
          </div>
          <p className="text-xs font-bold text-white/90 mt-1">
            เลือกเพื่อนที่อยากชวน แล้วส่งรหัสห้อง <span className="font-black tracking-widest">{code}</span> ให้เขาได้เลย
          </p>
        </div>

        <div className="p-3 border-b border-gray-100">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="🔎 ค้นหาชื่อเพื่อน"
            className="w-full h-10 px-4 rounded-xl border border-gray-200 text-sm font-semibold outline-none focus:ring-2 focus:ring-purple-400"
          />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto">
          {loading ? (
            <p className="p-8 text-center text-sm font-bold text-gray-400">กำลังหาเพื่อน...</p>
          ) : rows.length === 0 ? (
            <p className="p-8 text-center text-sm font-bold text-gray-400">
              {friends.length === 0 ? 'ยังไม่เจอเพื่อนในกลุ่มเรียนเดียวกัน บอกรหัสห้องให้เพื่อนที่ห้องเรียนได้เลยนะ' : 'ไม่พบชื่อที่ค้นหา'}
            </p>
          ) : (
            rows.map((f) => {
              const isSent = sentIds.has(f.id)
              const isPicked = picked.has(f.id)
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => toggle(f.id)}
                  disabled={isSent}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 border-b border-gray-50 text-left transition cursor-pointer ${
                    isPicked ? 'bg-purple-50' : 'hover:bg-gray-50'
                  } ${isSent ? 'opacity-60 cursor-default' : ''}`}
                >
                  <div className="relative shrink-0">
                    <AvatarDisplay user={f} size="sm" />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                        f.online ? 'bg-emerald-500' : 'bg-gray-300'
                      }`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-black text-gray-800 truncate">{f.display_name}</p>
                    <p className={`text-[11px] font-bold ${f.online ? 'text-emerald-600' : 'text-gray-400'}`}>
                      {f.online ? '🟢 ออนไลน์อยู่' : '⚪ ไม่ได้ออนไลน์'}
                    </p>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center text-xs font-black shrink-0 ${
                      isSent
                        ? 'bg-emerald-500 border-emerald-500 text-white'
                        : isPicked
                          ? 'bg-purple-600 border-purple-600 text-white'
                          : 'border-gray-300 text-transparent'
                    }`}
                  >
                    ✓
                  </span>
                </button>
              )
            })
          )}
        </div>

        <div className="p-3 border-t border-gray-100 space-y-2">
          {msg && (
            <div
              className={`px-3 py-2 rounded-xl text-xs font-bold border ${
                msg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-rose-50 border-rose-200 text-rose-700'
              }`}
            >
              {msg.text}
            </div>
          )}
          <button
            type="button"
            onClick={send}
            disabled={picked.size === 0 || sending}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 disabled:opacity-40 text-white text-sm font-black shadow-md cursor-pointer"
          >
            {sending ? 'กำลังส่ง...' : picked.size > 0 ? `📨 ส่งคำชวน (${picked.size} คน)` : 'เลือกเพื่อนก่อนนะ'}
          </button>
        </div>
      </div>
    </div>
  )
}
