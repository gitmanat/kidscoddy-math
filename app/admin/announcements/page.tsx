'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import {
  CTA_PRESETS,
  EMOJI_PICKS,
  FREQUENCIES,
  TEMPLATES,
  THEMES,
  emptyDraft,
  fireConfetti,
  fromLocalInput,
  isSafePath,
  toLocalInput,
  type AdminAnnouncement,
  type Draft,
  type ThemeKey,
} from '@/lib/announcements'
import { AnnouncementCard, AnnouncementStyles } from '@/components/AnnouncementPopup'

// 📣 จัดการประกาศหน้าหลัก (เฉพาะแอดมิน)
//  ตั้งข้อความ / อีโมจิ / ธีมสี / ปุ่มพาไปหน้าต่างๆ / ช่วงเวลา / กลุ่มเป้าหมาย / ความถี่ พร้อมตัวอย่างสดและปุ่มทดลองแสดงเต็มจอ

const fmt = (iso: string) => new Date(iso).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })

const errorText = (res: any): string => {
  switch (res?.error) {
    case 'title_required':
      return 'กรุณาใส่หัวข้อประกาศ'
    case 'bad_dates':
      return 'เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่มแสดง'
    case 'cta_incomplete':
      return 'ปุ่มต้องใส่ทั้งข้อความและลิงก์ (หรือเว้นว่างทั้งคู่)'
    case 'not_found':
      return 'ไม่พบประกาศนี้แล้ว'
    case 'not_admin':
      return 'ไม่มีสิทธิ์แอดมิน'
    case 'invalid': {
      const d = String(res.detail || '')
      if (d.includes('cta_path')) return 'ลิงก์ของปุ่มต้องเป็นหน้าในเว็บ เช่น /monster (ห้ามเป็นลิงก์ภายนอก)'
      if (d.includes('title')) return 'หัวข้อยาวเกิน 60 ตัวอักษร'
      if (d.includes('body')) return 'ข้อความยาวเกิน 300 ตัวอักษร'
      if (d.includes('cta_label')) return 'ข้อความบนปุ่มยาวเกิน 24 ตัวอักษร'
      return `บันทึกไม่สำเร็จ: ${d}`
    }
    default:
      return 'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง (ถ้ายังไม่ได้รัน announcements_phase6.sql ให้รันก่อน)'
  }
}

const statusOf = (a: AdminAnnouncement): { text: string; cls: string } => {
  const now = Date.now()
  if (!a.is_active) return { text: '⏸ ปิดอยู่', cls: 'bg-gray-200 text-gray-600' }
  if (a.starts_at && new Date(a.starts_at).getTime() > now) return { text: '⏳ ยังไม่ถึงเวลา', cls: 'bg-sky-100 text-sky-700' }
  if (a.ends_at && new Date(a.ends_at).getTime() <= now) return { text: '⌛ หมดเวลาแล้ว', cls: 'bg-gray-200 text-gray-600' }
  return { text: '🟢 กำลังแสดง', cls: 'bg-emerald-100 text-emerald-700' }
}

const toDraft = (a: AdminAnnouncement): Draft => ({
  id: a.id,
  title: a.title,
  body: a.body,
  hero_emoji: a.hero_emoji,
  theme: a.theme,
  cta_label: a.cta_label || '',
  cta_path: a.cta_path || '',
  frequency: a.frequency,
  starts_at: toLocalInput(a.starts_at),
  ends_at: toLocalInput(a.ends_at),
  groups: a.audience_groups || [],
  priority: String(a.priority ?? 0),
  is_active: a.is_active,
})

const toPayload = (d: Draft) => ({
  title: d.title,
  body: d.body,
  hero_emoji: d.hero_emoji,
  theme: d.theme,
  cta_label: d.cta_label,
  cta_path: d.cta_path,
  frequency: d.frequency,
  starts_at: fromLocalInput(d.starts_at),
  ends_at: fromLocalInput(d.ends_at),
  audience_groups: d.groups,
  priority: Number(d.priority) || 0,
  is_active: d.is_active,
})

export default function AdminAnnouncementsPage() {
  const router = useRouter()
  const [me, setMe] = useState<any>(null)
  const [items, setItems] = useState<AdminAnnouncement[]>([])
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [groups, setGroups] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null)
  const [demo, setDemo] = useState<Draft | null>(null)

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

  const notify = useCallback((text: string, ok = true) => setToast({ text, ok }), [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(t)
  }, [toast])

  const load = useCallback(async () => {
    if (!me?.id) return
    const { data, error } = await supabase.rpc('announcement_admin_list', { p_admin_id: me.id })
    if (error || !data || data.error) {
      console.error('[announcements] โหลดไม่สำเร็จ:', error?.message || data)
      notify(errorText(data), false)
    } else {
      setItems(data.items || [])
    }
    setLoading(false)
  }, [me?.id, notify])

  useEffect(() => {
    load()
  }, [load])

  // รายชื่อกลุ่มที่มีอยู่จริง ไว้ให้เลือกเป็นกลุ่มเป้าหมาย
  useEffect(() => {
    if (!me?.id) return
    ;(async () => {
      const { data } = await supabase.from('users').select('group_name').eq('role', 'student')
      const set = new Set<string>()
      ;(data || []).forEach((r: any) => set.add(r.group_name || 'ทั่วไป'))
      setGroups(Array.from(set).sort((a, b) => a.localeCompare(b, 'th')))
    })()
  }, [me?.id])

  const save = async () => {
    if (!draft || !me) return
    setSaving(true)
    const { data, error } = await supabase.rpc('announcement_admin_save', {
      p_admin_id: me.id,
      p_id: draft.id,
      p_data: toPayload(draft),
    })
    setSaving(false)
    if (error || !data?.ok) {
      notify(errorText(data), false)
      return
    }
    notify('บันทึกประกาศแล้ว ✓')
    setDraft({ ...draft, id: data.id })
    load()
  }

  const toggleActive = async (a: AdminAnnouncement) => {
    const d = toDraft(a)
    const { data } = await supabase.rpc('announcement_admin_save', {
      p_admin_id: me.id,
      p_id: a.id,
      p_data: toPayload({ ...d, is_active: !a.is_active }),
    })
    if (!data?.ok) return notify(errorText(data), false)
    notify(a.is_active ? 'ปิดประกาศแล้ว' : 'เปิดประกาศแล้ว ✓')
    load()
  }

  const remove = async (a: AdminAnnouncement) => {
    if (!window.confirm(`ลบประกาศ "${a.title}" ถาวรใช่ไหม?`)) return
    const { data } = await supabase.rpc('announcement_admin_delete', { p_admin_id: me.id, p_id: a.id })
    if (!data?.ok) return notify(errorText(data), false)
    if (draft?.id === a.id) setDraft(null)
    notify('ลบประกาศแล้ว')
    load()
  }

  const resetViews = async (a: AdminAnnouncement) => {
    if (!window.confirm('ให้เด็กทุกคนเห็นประกาศนี้อีกครั้ง (ล้างประวัติการเห็น) ใช่ไหม?')) return
    const { data } = await supabase.rpc('announcement_admin_reset_views', { p_admin_id: me.id, p_id: a.id })
    if (!data?.ok) return notify(errorText(data), false)
    notify('ล้างประวัติแล้ว เด็กจะเห็นประกาศนี้อีกครั้ง ✓')
    load()
  }

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d))

  const ctaOk = useMemo(() => !draft || draft.cta_path === '' || isSafePath(draft.cta_path), [draft])

  if (!me || loading) {
    return <div className="min-h-screen flex items-center justify-center text-indigo-600 font-bold">กำลังเปิดหน้าประกาศ...</div>
  }

  const field = 'w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm font-semibold outline-none focus:ring-2 focus:ring-indigo-400'
  const label = 'block text-[11px] font-black text-gray-600 mb-1'

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 p-4 md:p-8">
      <AnnouncementStyles />
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white/90 backdrop-blur-md p-5 rounded-3xl shadow-sm border border-indigo-100">
          <div>
            <h1 className="text-xl font-black text-gray-800">📣 ประกาศหน้าหลัก</h1>
            <p className="text-xs text-gray-500 mt-1">ป๊อปอัปแสดงให้เด็กเห็นเมื่อเข้าสู่ระบบ ตั้งข้อความ ธีม ความถี่ และช่วงเวลาได้</p>
          </div>
          <button onClick={() => router.push('/dashboard')} className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-extrabold rounded-xl cursor-pointer">
            🏠 กลับหน้าหลัก
          </button>
        </div>

        {toast && (
          <div className={`px-4 py-3 rounded-2xl border text-xs font-bold break-words ${toast.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
            {toast.text}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* ซ้าย: แม่แบบ + รายการ */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white/95 rounded-3xl border border-indigo-100 shadow-sm p-4 space-y-2">
              <p className="text-sm font-black text-gray-800">➕ สร้างประกาศใหม่ (เริ่มจากแม่แบบ)</p>
              <div className="flex flex-wrap gap-2">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => setDraft({ ...emptyDraft(), ...t.data })}
                    className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-xs font-extrabold text-indigo-700 cursor-pointer"
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {items.length === 0 ? (
                <div className="bg-white/95 rounded-3xl border border-indigo-100 p-8 text-center text-sm font-bold text-gray-400">ยังไม่มีประกาศ เริ่มจากแม่แบบด้านบนได้เลย</div>
              ) : (
                items.map((a) => {
                  const st = statusOf(a)
                  return (
                    <div key={a.id} className={`bg-white/95 rounded-3xl border shadow-sm p-4 space-y-2 ${draft?.id === a.id ? 'border-indigo-400 ring-2 ring-indigo-200' : 'border-indigo-100'}`}>
                      <div className="flex items-start gap-3">
                        <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shrink-0" style={{ background: THEMES[a.theme]?.bg }}>
                          {a.hero_emoji}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-black text-gray-800 truncate">{a.title}</p>
                          <div className="flex flex-wrap gap-1.5 mt-1 text-[10px] font-black">
                            <span className={`px-2 py-0.5 rounded-full ${st.cls}`}>{st.text}</span>
                            <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">{FREQUENCIES.find((f) => f.key === a.frequency)?.label}</span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
                              👥 {a.audience_groups && a.audience_groups.length > 0 ? a.audience_groups.join(', ') : 'ทุกคน'}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">👀 เห็นแล้ว {a.viewers} คน</span>
                          </div>
                          {(a.starts_at || a.ends_at) && (
                            <p className="text-[10px] font-bold text-gray-400 mt-1">
                              {a.starts_at ? `เริ่ม ${fmt(a.starts_at)}` : ''} {a.ends_at ? `• สิ้นสุด ${fmt(a.ends_at)}` : ''}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => setDraft(toDraft(a))} className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-[11px] font-extrabold text-white cursor-pointer">
                          ✏️ แก้ไข
                        </button>
                        <button type="button" onClick={() => toggleActive(a)} className="px-3 py-1.5 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-[11px] font-extrabold text-gray-700 cursor-pointer">
                          {a.is_active ? '⏸ ปิด' : '▶️ เปิด'}
                        </button>
                        <button type="button" onClick={() => resetViews(a)} className="px-3 py-1.5 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-[11px] font-extrabold text-gray-700 cursor-pointer">
                          🔁 ให้เห็นอีกครั้ง
                        </button>
                        <button type="button" onClick={() => remove(a)} className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[11px] font-extrabold text-rose-700 cursor-pointer">
                          🗑 ลบ
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>

          {/* ขวา: ตัวแก้ไข + ตัวอย่างสด */}
          <div className="lg:col-span-3">
            {!draft ? (
              <div className="bg-white/95 rounded-3xl border border-indigo-100 p-10 text-center space-y-2">
                <div className="text-5xl">👈</div>
                <p className="text-sm font-black text-gray-600">เลือกแม่แบบเพื่อสร้างประกาศ หรือกด "แก้ไข" ที่ประกาศเดิม</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <div className="bg-white/95 rounded-3xl border border-indigo-100 shadow-sm p-5 space-y-4">
                  <h2 className="text-sm font-black text-gray-800">{draft.id ? '✏️ แก้ไขประกาศ' : '🆕 ประกาศใหม่'}</h2>

                  <div>
                    <label className={label}>หัวข้อ ({draft.title.length}/60)</label>
                    <input value={draft.title} maxLength={60} onChange={(e) => set('title', e.target.value)} className={field} placeholder="เช่น เกมล่าปีศาจเลขคณิตมาแล้ว!" />
                  </div>

                  <div>
                    <label className={label}>ข้อความ ({draft.body.length}/300)</label>
                    <textarea value={draft.body} maxLength={300} rows={4} onChange={(e) => set('body', e.target.value)} className={field} placeholder="บอกเด็กๆ ว่ามีอะไรใหม่ ใช้ภาษาที่เด็กอ่านง่าย" />
                  </div>

                  <div>
                    <label className={label}>อีโมจิหลัก</label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {EMOJI_PICKS.map((e) => (
                        <button key={e} type="button" onClick={() => set('hero_emoji', e)} className={`w-9 h-9 rounded-xl text-xl cursor-pointer border ${draft.hero_emoji === e ? 'bg-indigo-100 border-indigo-400' : 'bg-white border-gray-200 hover:bg-gray-50'}`}>
                          {e}
                        </button>
                      ))}
                    </div>
                    <input value={draft.hero_emoji} maxLength={16} onChange={(e) => set('hero_emoji', e.target.value)} className={field} placeholder="หรือพิมพ์/วางอีโมจิเอง" />
                  </div>

                  <div>
                    <label className={label}>ธีมสี</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(Object.keys(THEMES) as ThemeKey[]).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => set('theme', k)}
                          className={`h-12 rounded-xl text-[11px] font-black text-white cursor-pointer border-2 ${draft.theme === k ? 'border-gray-800 scale-105' : 'border-transparent'} transition`}
                          style={{ background: THEMES[k].bg, textShadow: '0 1px 4px rgba(0,0,0,.35)' }}
                        >
                          {THEMES[k].label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className={label}>ปุ่มหลัก (เว้นว่างทั้งสองช่อง = ปุ่ม "รับทราบ")</label>
                    <input value={draft.cta_label} maxLength={24} onChange={(e) => set('cta_label', e.target.value)} className={field} placeholder="ข้อความบนปุ่ม เช่น ไปล่าปีศาจ!" />
                    <select
                      value={CTA_PRESETS.some((p) => p.path === draft.cta_path) ? draft.cta_path : ''}
                      onChange={(e) => e.target.value && set('cta_path', e.target.value)}
                      className={field}
                    >
                      <option value="">เลือกหน้าปลายทางที่ใช้บ่อย...</option>
                      {CTA_PRESETS.map((p) => (
                        <option key={p.path} value={p.path}>
                          {p.label} ({p.path})
                        </option>
                      ))}
                    </select>
                    <input value={draft.cta_path} onChange={(e) => set('cta_path', e.target.value.trim())} className={`${field} ${ctaOk ? '' : 'border-rose-400 bg-rose-50'}`} placeholder="หรือพิมพ์ลิงก์เอง เช่น /monster" />
                    {!ctaOk && <p className="text-[11px] font-bold text-rose-600">ลิงก์ต้องเป็นหน้าในเว็บที่ขึ้นต้นด้วย / เท่านั้น (ห้ามลิงก์ภายนอก)</p>}
                  </div>

                  <div>
                    <label className={label}>ความถี่ในการแสดง</label>
                    <div className="space-y-2">
                      {FREQUENCIES.map((f) => (
                        <label key={f.key} className={`flex items-start gap-3 p-3 rounded-2xl border-2 cursor-pointer ${draft.frequency === f.key ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200 bg-white'}`}>
                          <input type="radio" name="freq" checked={draft.frequency === f.key} onChange={() => set('frequency', f.key)} className="mt-1 accent-indigo-600" />
                          <span>
                            <span className="block text-sm font-black text-gray-800">{f.label}</span>
                            <span className="block text-[11px] font-semibold text-gray-500">{f.desc}</span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={label}>เริ่มแสดง (เว้นว่าง = ทันที)</label>
                      <input type="datetime-local" value={draft.starts_at} onChange={(e) => set('starts_at', e.target.value)} className={field} />
                    </div>
                    <div>
                      <label className={label}>สิ้นสุด (เว้นว่าง = ไม่มีกำหนด)</label>
                      <input type="datetime-local" value={draft.ends_at} onChange={(e) => set('ends_at', e.target.value)} className={field} />
                    </div>
                  </div>

                  <div>
                    <label className={label}>แสดงให้ใคร</label>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => set('groups', [])} className={`px-3 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer ${draft.groups.length === 0 ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200'}`}>
                        👥 ทุกคน
                      </button>
                      {groups.map((g) => {
                        const on = draft.groups.includes(g)
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => set('groups', on ? draft.groups.filter((x) => x !== g) : [...draft.groups, g])}
                            className={`px-3 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer ${on ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200'}`}
                          >
                            {g}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div>
                      <label className={label}>ลำดับความสำคัญ (ตัวเลขมาก = แสดงก่อน)</label>
                      <input value={draft.priority} inputMode="numeric" onChange={(e) => set('priority', e.target.value.replace(/[^0-9-]/g, ''))} className={field} />
                    </div>
                    <label className="flex items-center gap-3 h-10 cursor-pointer">
                      <input type="checkbox" checked={draft.is_active} onChange={(e) => set('is_active', e.target.checked)} className="w-5 h-5 accent-indigo-600" />
                      <span className="text-sm font-bold text-gray-700">เปิดใช้งานประกาศนี้</span>
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button type="button" onClick={save} disabled={saving || !draft.title.trim() || !ctaOk} className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-sm font-black cursor-pointer">
                      {saving ? 'กำลังบันทึก...' : '💾 บันทึก'}
                    </button>
                    <button type="button" onClick={() => setDraft(null)} className="px-5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-extrabold cursor-pointer">
                      ปิดตัวแก้ไข
                    </button>
                  </div>
                </div>

                <div className="space-y-3 xl:sticky xl:top-4 self-start">
                  <p className="text-sm font-black text-gray-800">👀 ตัวอย่างที่เด็กจะเห็น</p>
                  <div className="flex justify-center">
                    <AnnouncementCard
                      preview
                      item={{
                        title: draft.title,
                        body: draft.body,
                        hero_emoji: draft.hero_emoji || '📣',
                        theme: draft.theme,
                        cta_label: draft.cta_label || null,
                        cta_path: draft.cta_path || null,
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDemo(draft)
                      fireConfetti()
                    }}
                    className="w-full py-2.5 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-xs font-extrabold text-purple-700 cursor-pointer"
                  >
                    ▶️ ทดลองแสดงแบบเต็มจอ (เหมือนที่เด็กเห็นจริง)
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {demo && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" style={{ animation: 'kc-ann-fade .3s ease-out both' }} onClick={() => setDemo(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full flex justify-center">
            <AnnouncementCard
              item={{
                title: demo.title,
                body: demo.body,
                hero_emoji: demo.hero_emoji || '📣',
                theme: demo.theme,
                cta_label: demo.cta_label || null,
                cta_path: demo.cta_path || null,
              }}
              onCta={() => setDemo(null)}
              onLater={() => setDemo(null)}
            />
          </div>
        </div>
      )}
    </div>
  )
}
