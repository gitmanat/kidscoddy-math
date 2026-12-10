'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { CoinIcon } from '@/components/CoinIcon'

// =====================================================================
// Admin: เตรียมสอบเข้า ม.1
//   แท็บ 1  ด่านบนแผนที่     — จัดลำดับ / แก้ไข / เปิด-ปิด / ลบ
//   แท็บ 2  เพิ่มจากคลังโจทย์ — ติ๊กเลือกชุดโจทย์ที่มีอยู่ (ลำดับที่ติ๊ก = ลำดับบนแผนที่) แล้วเพิ่มเป็นด่านทีเดียวหลายชุด
//   แท็บ 3  สิทธิ์การมองเห็น  — เลือกว่าเด็กคนไหนเห็นหัวข้อนี้ที่หน้า Dashboard
// ใช้ตาราง special_quests เดิม แยกสายด้วยคอลัมน์ track = 'exam_prep'
// =====================================================================

const TRACK = 'exam_prep'
const SUGGESTED_CATEGORIES = ['ข้อสอบเก่า', 'แนวข้อสอบ', 'ทบทวนพื้นฐาน', 'ฝึกความเร็ว']

type Tab = 'stages' | 'add' | 'access'

// ดึงข้อมูลทีละ 1000 แถว (Supabase จำกัดต่อครั้ง)
const fetchAll = async (table: string, columns: string, build?: (q: any) => any) => {
  const out: any[] = []
  for (let from = 0; ; from += 1000) {
    let q: any = supabase.from(table).select(columns)
    if (build) q = build(q)
    const { data, error } = await q.order('id').range(from, from + 999)
    if (error) throw error
    out.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return out
}

const toBoss = (v: string) => (v === 'boss' ? true : v === 'normal' ? false : null)
const bossToStr = (b: boolean | null | undefined) => (b === true ? 'boss' : b === false ? 'normal' : 'auto')
const sortQuests = (list: any[]) =>
  [...list].sort(
    (a, b) => (a.stage_order ?? 1e9) - (b.stage_order ?? 1e9) || String(a.created_at).localeCompare(String(b.created_at))
  )

export default function AdminExamPrepPage() {
  const router = useRouter()
  const [ready, setReady] = useState(false)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('stages')
  const [msg, setMsg] = useState('')

  const [quests, setQuests] = useState<any[]>([]) // ด่านของสายเตรียมสอบ
  const [usedInfo, setUsedInfo] = useState<Map<string, { track: string; title: string }>>(new Map()) // ชุดโจทย์ที่ถูกใช้เป็นด่านแล้ว (ทุกสาย)
  const [sets, setSets] = useState<any[]>([])
  const [problemCount, setProblemCount] = useState<Record<string, number>>({})
  const [students, setStudents] = useState<any[]>([])

  // ---------- แก้ไขด่าน ----------
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState({ title: '', description: '', category: '', emoji: '📝', reward_coins: 0, reward_xp: 0, is_boss: 'auto' })
  const [busy, setBusy] = useState(false)

  // ---------- เพิ่มจากคลังโจทย์ ----------
  const [picked, setPicked] = useState<string[]>([]) // ลำดับที่ติ๊ก = ลำดับบนแผนที่
  const [setSearch, setSetSearch] = useState('')
  const [gradeFilter, setGradeFilter] = useState('ALL')
  const [showUsed, setShowUsed] = useState(false) // แสดงชุดที่เป็นด่านอยู่แล้วด้วย (กดเลือกไม่ได้ แต่เห็นว่าใช้ที่ไหน)
  const [addCategory, setAddCategory] = useState('ข้อสอบเก่า')
  const [addEmoji, setAddEmoji] = useState('📝')
  const [addCoins, setAddCoins] = useState(50)
  const [addXp, setAddXp] = useState(100)

  // ---------- สิทธิ์ ----------
  const [stuSearch, setStuSearch] = useState('')
  const [stuGroup, setStuGroup] = useState('ALL')

  useEffect(() => {
    const raw = localStorage.getItem('kidscoddy_user')
    if (!raw) {
      router.push('/login')
      return
    }
    const u = JSON.parse(raw)
    if (u.role !== 'admin') {
      router.replace('/dashboard')
      return
    }
    setReady(true)
    loadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router])

  const loadAll = async () => {
    setLoading(true)
    try {
      const [questRows, allQuestRows, setRows, stuRows] = await Promise.all([
        fetchAll('special_quests', '*', (q) => q.eq('track', TRACK)),
        fetchAll('special_quests', 'id, target_set_id, track, title'),
        fetchAll('problem_sets', '*'),
        fetchAll('users', 'id, display_name, group_name, role, can_exam_prep', (q) => q.eq('role', 'student')),
      ])
      setQuests(sortQuests(questRows))
      setUsedInfo(
        new Map(
          allQuestRows
            .filter((q: any) => q.target_set_id)
            .map((q: any) => [q.target_set_id, { track: q.track || 'special', title: q.title || '' }] as [string, { track: string; title: string }])
        )
      )
      setSets(setRows.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || ''))))
      setStudents(stuRows.sort((a, b) => String(a.display_name || '').localeCompare(String(b.display_name || ''), 'th')))
      try {
        const probs = await fetchAll('problems', 'id, set_id')
        const cnt: Record<string, number> = {}
        probs.forEach((p: any) => (cnt[p.set_id] = (cnt[p.set_id] || 0) + 1))
        setProblemCount(cnt)
      } catch {
        /* ไม่มีจำนวนข้อก็ไม่เป็นไร */
      }
    } catch (e: any) {
      setMsg('❌ โหลดข้อมูลไม่สำเร็จ: ' + (e?.message || e) + ' (รัน SQL เพิ่มคอลัมน์ track / category / can_exam_prep แล้วหรือยัง?)')
    } finally {
      setLoading(false)
    }
  }

  const flash = (t: string) => {
    setMsg(t)
    setTimeout(() => setMsg((cur) => (cur === t ? '' : cur)), 5000)
  }

  const setTitleOf = useMemo(() => {
    const m = new Map<string, string>()
    sets.forEach((s) => m.set(s.id, s.title))
    return m
  }, [sets])

  // =============== แท็บ 1: ด่านบนแผนที่ ===============
  const renumber = async (list: any[]) => {
    const numbered = list.map((q, i) => ({ ...q, stage_order: i + 1 }))
    const changed = numbered.filter((q) => quests.find((x) => x.id === q.id)?.stage_order !== q.stage_order)
    const results = await Promise.all(changed.map((q) => supabase.from('special_quests').update({ stage_order: q.stage_order }).eq('id', q.id)))
    const err = results.find((r) => r.error)?.error
    if (err) {
      flash('❌ บันทึกลำดับไม่สำเร็จ: ' + err.message)
      return
    }
    setQuests(numbered)
  }

  const moveQuest = (id: string, dir: -1 | 1) => {
    const list = sortQuests(quests)
    const i = list.findIndex((q) => q.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= list.length) return
    ;[list[i], list[j]] = [list[j], list[i]]
    renumber(list)
  }

  const toggleActive = async (q: any) => {
    const { error } = await supabase.from('special_quests').update({ is_active: !q.is_active }).eq('id', q.id)
    if (error) return flash('❌ ' + error.message)
    setQuests(quests.map((x) => (x.id === q.id ? { ...x, is_active: !q.is_active } : x)))
  }

  const removeQuest = async (q: any) => {
    if (!confirm(`ลบด่าน "${q.title}" ออกจากแผนที่เตรียมสอบ?\n(ชุดโจทย์และคะแนนของเด็กไม่ถูกลบ)`)) return
    const { error } = await supabase.from('special_quests').delete().eq('id', q.id)
    if (error) return flash('❌ ลบไม่สำเร็จ: ' + error.message)
    const rest = quests.filter((x) => x.id !== q.id)
    setUsedInfo((prev) => {
      const n = new Map(prev)
      n.delete(q.target_set_id)
      return n
    })
    await renumber(rest)
  }

  const startEdit = (q: any) => {
    setEditingId(q.id)
    setEditForm({
      title: q.title || '',
      description: q.description || '',
      category: q.category || '',
      emoji: q.emoji || '📝',
      reward_coins: q.reward_coins ?? 0,
      reward_xp: q.reward_xp ?? 0,
      is_boss: bossToStr(q.is_boss),
    })
  }

  const saveEdit = async (id: string) => {
    if (!editForm.title.trim()) return flash('⚠️ กรุณากรอกชื่อด่าน')
    setBusy(true)
    const payload = {
      title: editForm.title.trim(),
      description: editForm.description.trim(),
      category: editForm.category.trim() || null,
      emoji: editForm.emoji.trim() || '📝',
      reward_coins: Number(editForm.reward_coins) || 0,
      reward_xp: Number(editForm.reward_xp) || 0,
      is_boss: toBoss(editForm.is_boss),
    }
    const { error } = await supabase.from('special_quests').update(payload).eq('id', id)
    setBusy(false)
    if (error) return flash('❌ บันทึกไม่สำเร็จ: ' + error.message)
    setQuests(quests.map((q) => (q.id === id ? { ...q, ...payload } : q)))
    setEditingId(null)
  }

  // =============== แท็บ 2: เพิ่มจากคลังโจทย์ ===============
  const grades = useMemo(() => Array.from(new Set(sets.map((s) => String(s.target_group || '').trim()).filter(Boolean))).sort(), [sets])

  // รายการที่แสดงในตัวเลือก: ค้นหาได้ทั้งชื่อชุดและระดับชั้น/กลุ่ม (เช่น "ทั่วไป", "ป.6")
  const listedSets = useMemo(() => {
    const kw = setSearch.trim().toLowerCase()
    return sets.filter((s) => {
      if (!showUsed && usedInfo.has(s.id)) return false // ปกติซ่อนชุดที่เป็นด่านอยู่แล้ว
      if (gradeFilter !== 'ALL' && String(s.target_group || '').trim() !== gradeFilter) return false
      if (kw && !`${s.title || ''} ${s.target_group || ''}`.toLowerCase().includes(kw)) return false
      return true
    })
  }, [sets, usedInfo, setSearch, gradeFilter, showUsed])
  const availableSets = useMemo(() => listedSets.filter((s) => !usedInfo.has(s.id)), [listedSets, usedInfo]) // เฉพาะที่เลือกได้จริง
  const usedSpecial = useMemo(() => sets.filter((s) => usedInfo.get(s.id)?.track === 'special').length, [sets, usedInfo])
  const usedExam = useMemo(() => sets.filter((s) => usedInfo.get(s.id)?.track === TRACK).length, [sets, usedInfo])

  const togglePick = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const pickAllVisible = () => setPicked((p) => [...p, ...availableSets.map((s) => s.id).filter((id) => !p.includes(id))])

  const existingCategories = useMemo(
    () => Array.from(new Set([...SUGGESTED_CATEGORIES, ...quests.map((q) => (q.category || '').trim()).filter(Boolean)])),
    [quests]
  )

  const addPicked = async () => {
    if (picked.length === 0) return
    setBusy(true)
    const start = Math.max(0, ...quests.map((q) => q.stage_order || 0)) + 1
    const rows = picked.map((id, i) => ({
      title: setTitleOf.get(id) || 'ชุดโจทย์',
      description: '',
      target_set_id: id,
      reward_coins: Number(addCoins) || 0,
      reward_xp: Number(addXp) || 0,
      is_active: true,
      stage_order: start + i,
      emoji: addEmoji.trim() || '📝',
      is_boss: null,
      track: TRACK,
      category: addCategory.trim() || null,
    }))
    // insert ทีเดียวทั้งชุด: ถ้าพังจะไม่เกิดข้อมูลค้างครึ่งๆ กลางๆ
    const { error } = await supabase.from('special_quests').insert(rows)
    setBusy(false)
    if (error) return flash('❌ เพิ่มไม่สำเร็จ: ' + error.message)
    flash(`🎉 เพิ่ม ${rows.length} ด่านเข้าแผนที่เตรียมสอบแล้ว`)
    setPicked([])
    await loadAll()
    setTab('stages')
  }

  // =============== แท็บ 3: สิทธิ์การมองเห็น ===============
  const groups = useMemo(() => Array.from(new Set(students.map((s) => String(s.group_name || 'ทั่วไป')))).sort(), [students])
  const shownStudents = useMemo(() => {
    const kw = stuSearch.trim().toLowerCase()
    return students.filter((s) => {
      if (stuGroup !== 'ALL' && String(s.group_name || 'ทั่วไป') !== stuGroup) return false
      if (kw && !String(s.display_name || '').toLowerCase().includes(kw)) return false
      return true
    })
  }, [students, stuSearch, stuGroup])
  const enabledCount = students.filter((s) => s.can_exam_prep).length

  const setAccess = async (ids: string[], value: boolean) => {
    if (ids.length === 0) return
    setBusy(true)
    let failed = ''
    for (let i = 0; i < ids.length; i += 100) {
      const { error } = await supabase.from('users').update({ can_exam_prep: value }).in('id', ids.slice(i, i + 100))
      if (error) {
        failed = error.message
        break
      }
    }
    setBusy(false)
    if (failed) return flash('❌ บันทึกสิทธิ์ไม่สำเร็จ: ' + failed)
    const idSet = new Set(ids)
    setStudents((prev) => prev.map((s) => (idSet.has(s.id) ? { ...s, can_exam_prep: value } : s)))
  }

  // ---------------------------------------------------------------------
  if (!ready || loading) {
    return <div className="min-h-screen flex items-center justify-center text-indigo-600 font-bold">กำลังโหลดข้อมูลเตรียมสอบ ม.1...</div>
  }

  const tabBtn = (t: Tab, label: string) => (
    <button
      onClick={() => setTab(t)}
      className={`px-4 py-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
        tab === t ? 'bg-indigo-600 text-white shadow' : 'bg-white/80 text-gray-600 hover:bg-white border border-indigo-100'
      }`}
    >
      {label}
    </button>
  )

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-blue-50 to-sky-50 p-4 md:p-10">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-center bg-white/90 backdrop-blur-md p-6 rounded-3xl shadow-sm border border-indigo-100 gap-4">
          <div>
            <h1 className="text-xl font-black text-gray-800">🎓 Admin: เตรียมสอบเข้า ม.1</h1>
            <p className="text-xs text-gray-500 mt-1">เลือกชุดโจทย์มาเป็นด่านบนแผนที่ และกำหนดว่าเด็กคนไหนเห็นหัวข้อนี้ในหน้า Dashboard</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button onClick={() => router.push('/exam-prep')} className="px-4 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-extrabold rounded-xl transition cursor-pointer">👀 ดูแผนที่ที่เด็กเห็น</button>
            <button onClick={() => router.push('/admin/exercises')} className="px-4 py-2.5 bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-extrabold rounded-xl transition cursor-pointer">📚 สร้าง/อัปโหลดชุดโจทย์</button>
            <button onClick={() => router.push('/dashboard')} className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-extrabold rounded-xl transition cursor-pointer">🏠 กลับหน้าหลัก</button>
          </div>
        </div>

        {msg && <div className="px-4 py-3 rounded-2xl bg-white border border-indigo-200 text-xs font-bold text-indigo-800 shadow-sm">{msg}</div>}

        <div className="flex flex-wrap gap-2">
          {tabBtn('stages', `🗺️ ด่านบนแผนที่ (${quests.length})`)}
          {tabBtn('add', '➕ เพิ่มจากคลังโจทย์')}
          {tabBtn('access', `👥 สิทธิ์การมองเห็น (${enabledCount})`)}
        </div>

        {/* ============ แท็บ 1 ============ */}
        {tab === 'stages' && (
          <div className="bg-white/95 p-5 rounded-3xl shadow-xl border border-indigo-100 space-y-3">
            {quests.length === 0 ? (
              <div className="text-center py-12 text-gray-400 text-sm font-bold">
                ยังไม่มีด่าน — ไปที่แท็บ "เพิ่มจากคลังโจทย์" เพื่อเลือกชุดโจทย์มาสร้างแผนที่ได้เลย
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {sortQuests(quests).map((q, idx, arr) => {
                  const editing = editingId === q.id
                  return (
                    <div key={q.id} className={`py-3 ${editing ? 'bg-indigo-50/60 -mx-2 px-2 rounded-2xl' : ''}`}>
                      <div className="flex items-center gap-3">
                        <div className="flex flex-col items-center gap-0.5 shrink-0">
                          <button disabled={idx === 0} onClick={() => moveQuest(q.id, -1)} className="w-6 h-5 text-[10px] rounded bg-gray-100 hover:bg-gray-200 disabled:opacity-30 cursor-pointer">▲</button>
                          <span className="text-xs font-black text-indigo-700">{idx + 1}</span>
                          <button disabled={idx === arr.length - 1} onClick={() => moveQuest(q.id, 1)} className="w-6 h-5 text-[10px] rounded bg-gray-100 hover:bg-gray-200 disabled:opacity-30 cursor-pointer">▼</button>
                        </div>
                        <div className="text-2xl shrink-0">{q.emoji || '📝'}</div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-black text-gray-800 truncate">{q.title}</span>
                            {q.is_boss === true && <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700">👑 บอส</span>}
                            {q.category && <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">{q.category}</span>}
                            {!q.is_active && <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-gray-200 text-gray-600">ปิดอยู่</span>}
                          </div>
                          <p className="text-[11px] text-gray-500 truncate">ชุดโจทย์: {setTitleOf.get(q.target_set_id) || 'ไม่พบชุดโจทย์'} • {problemCount[q.target_set_id] ?? '?'} ข้อ</p>
                        </div>
                        <div className="hidden sm:flex items-center gap-1.5 shrink-0 text-[11px] font-black">
                          <span className="flex items-center gap-1 text-yellow-700 bg-yellow-50 px-2 py-0.5 rounded-lg border border-yellow-200"><CoinIcon className="w-3.5 h-3.5" />+{q.reward_coins}</span>
                          <span className="text-purple-700 bg-purple-50 px-2 py-0.5 rounded-lg border border-purple-200">+{q.reward_xp} XP</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button onClick={() => toggleActive(q)} className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold cursor-pointer ${q.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-200 text-gray-600'}`}>{q.is_active ? 'เปิด' : 'ปิด'}</button>
                          <button onClick={() => (editing ? setEditingId(null) : startEdit(q))} className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-extrabold cursor-pointer">{editing ? 'ยกเลิก' : 'แก้ไข'}</button>
                          <button onClick={() => removeQuest(q)} className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-extrabold cursor-pointer">ลบ</button>
                        </div>
                      </div>

                      {editing && (
                        <div className="mt-3 grid grid-cols-2 md:grid-cols-6 gap-3 text-xs">
                          <label className="col-span-2 md:col-span-3 font-extrabold text-gray-700">ชื่อด่าน
                            <input value={editForm.title} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 font-bold" />
                          </label>
                          <label className="col-span-1 md:col-span-2 font-extrabold text-gray-700">หมวด
                            <input list="exam-categories" value={editForm.category} onChange={(e) => setEditForm({ ...editForm, category: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 font-bold" />
                          </label>
                          <label className="col-span-1 font-extrabold text-gray-700">ไอคอน
                            <input value={editForm.emoji} onChange={(e) => setEditForm({ ...editForm, emoji: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 text-center font-bold" />
                          </label>
                          <label className="col-span-2 md:col-span-6 font-extrabold text-gray-700">คำอธิบาย (แสดงตอนเด็กกดดูด่าน)
                            <input value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 font-semibold" />
                          </label>
                          <label className="col-span-1 md:col-span-2 font-extrabold text-gray-700">Coins
                            <input type="number" min={0} value={editForm.reward_coins} onChange={(e) => setEditForm({ ...editForm, reward_coins: Number(e.target.value) })} className="mt-1 w-full px-3 py-2 rounded-xl border border-yellow-300 font-black text-yellow-700" />
                          </label>
                          <label className="col-span-1 md:col-span-2 font-extrabold text-gray-700">XP
                            <input type="number" min={0} value={editForm.reward_xp} onChange={(e) => setEditForm({ ...editForm, reward_xp: Number(e.target.value) })} className="mt-1 w-full px-3 py-2 rounded-xl border border-purple-300 font-black text-purple-700" />
                          </label>
                          <label className="col-span-1 md:col-span-1 font-extrabold text-gray-700">บอส
                            <select value={editForm.is_boss} onChange={(e) => setEditForm({ ...editForm, is_boss: e.target.value })} className="mt-1 w-full px-2 py-2 rounded-xl border border-gray-200 font-bold bg-white">
                              <option value="auto">อัตโนมัติ</option>
                              <option value="boss">👑 บอส</option>
                              <option value="normal">ปกติ</option>
                            </select>
                          </label>
                          <div className="col-span-1 flex items-end">
                            <button disabled={busy} onClick={() => saveEdit(q.id)} className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black cursor-pointer disabled:opacity-50">{busy ? '...' : 'บันทึก'}</button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ============ แท็บ 2 ============ */}
        {tab === 'add' && (
          <div className="bg-white/95 p-5 rounded-3xl shadow-xl border border-indigo-100 space-y-4">
            <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200 text-[11px] font-bold text-sky-800 leading-relaxed">
              วิธีใช้: ① สร้าง/อัปโหลดชุดโจทย์ข้อสอบเก่าหรือแนวข้อสอบที่หน้า "จัดการชุดข้อสอบ" ก่อน → ② กลับมาติ๊กเลือกชุดที่ต้องการด้านล่าง
              (<b>ลำดับที่ติ๊ก = ลำดับด่านบนแผนที่</b>) → ③ ตั้งหมวดและรางวัล แล้วกด "เพิ่มเข้าแผนที่". ชุดโจทย์ที่ถูกใช้เป็นด่านแล้วจะไม่แสดงในรายการนี้
              และจะถูกซ่อนจากรายการแบบฝึกหัดปกติของเด็กโดยอัตโนมัติ
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <label className="font-extrabold text-gray-700">หมวดของด่านที่เพิ่ม
                <input list="exam-categories" value={addCategory} onChange={(e) => setAddCategory(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 font-bold" />
              </label>
              <label className="font-extrabold text-gray-700">ไอคอน
                <input value={addEmoji} onChange={(e) => setAddEmoji(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 text-center font-bold" />
              </label>
              <label className="font-extrabold text-gray-700">รางวัล Coins / ด่าน
                <input type="number" min={0} value={addCoins} onChange={(e) => setAddCoins(Number(e.target.value))} className="mt-1 w-full px-3 py-2 rounded-xl border border-yellow-300 font-black text-yellow-700" />
              </label>
              <label className="font-extrabold text-gray-700">รางวัล XP / ด่าน
                <input type="number" min={0} value={addXp} onChange={(e) => setAddXp(Number(e.target.value))} className="mt-1 w-full px-3 py-2 rounded-xl border border-purple-300 font-black text-purple-700" />
              </label>
            </div>

            <div className="text-[11px] font-bold text-gray-500 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>ชุดโจทย์ในระบบ <b className="text-gray-800">{sets.length}</b></span>
              <span>เป็นด่านภารกิจพิเศษแล้ว <b className="text-gray-800">{usedSpecial}</b></span>
              <span>เป็นด่านเตรียมสอบแล้ว <b className="text-gray-800">{usedExam}</b></span>
              <span>เลือกได้ในรายการนี้ <b className="text-indigo-700">{availableSets.length}</b></span>
              <label className="flex items-center gap-1.5 cursor-pointer text-gray-700">
                <input type="checkbox" checked={showUsed} onChange={(e) => setShowUsed(e.target.checked)} className="accent-indigo-600" />
                แสดงชุดที่เป็นด่านอยู่แล้วด้วย
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input value={setSearch} onChange={(e) => setSetSearch(e.target.value)} placeholder="🔍 ค้นหาชื่อชุดโจทย์ หรือระดับชั้น/กลุ่ม..." className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-gray-200 text-xs font-bold" />
              <select value={gradeFilter} onChange={(e) => setGradeFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 text-xs font-bold bg-white">
                <option value="ALL">ทุกระดับชั้น</option>
                {grades.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              <button onClick={pickAllVisible} className="px-3 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-extrabold cursor-pointer">เลือกทั้งหมดที่เห็น ({availableSets.length})</button>
              {picked.length > 0 && <button onClick={() => setPicked([])} className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-extrabold cursor-pointer">ล้างที่เลือก</button>}
            </div>

            <div className="max-h-[420px] overflow-y-auto rounded-2xl border border-gray-100 divide-y divide-gray-50">
              {listedSets.length === 0 ? (
                <div className="py-10 text-center text-xs font-bold text-gray-400">
                  ไม่พบชุดโจทย์ตามที่ค้นหา
                  {!showUsed && usedInfo.size > 0 ? ' — ลองติ๊ก "แสดงชุดที่เป็นด่านอยู่แล้วด้วย" เพื่อดูว่าชุดที่หาอยู่ถูกใช้เป็นด่านไปแล้วหรือไม่' : ''}
                </div>
              ) : (
                listedSets.map((s) => {
                  const order = picked.indexOf(s.id)
                  const used = usedInfo.get(s.id)
                  return (
                    <label key={s.id} className={`flex items-center gap-3 px-4 py-2.5 text-xs ${used ? 'opacity-60 cursor-not-allowed bg-gray-50' : order >= 0 ? 'bg-indigo-50 cursor-pointer' : 'hover:bg-gray-50 cursor-pointer'}`}>
                      <input type="checkbox" disabled={!!used} checked={order >= 0} onChange={() => togglePick(s.id)} className="w-4 h-4 accent-indigo-600" />
                      <span className={`w-6 h-6 shrink-0 rounded-full text-[11px] font-black flex items-center justify-center ${order >= 0 ? 'bg-indigo-600 text-white' : 'bg-gray-100 text-transparent'}`}>{order >= 0 ? order + 1 : '·'}</span>
                      <span className="min-w-0 flex-1 font-bold text-gray-800 truncate">{s.title}</span>
                      {used && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 shrink-0">
                          ใช้แล้ว: {used.track === TRACK ? 'เตรียมสอบ' : 'ภารกิจพิเศษ'}
                        </span>
                      )}
                      {s.target_group && <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{s.target_group}</span>}
                      <span className="text-[11px] font-bold text-gray-400 shrink-0">{problemCount[s.id] ?? '?'} ข้อ</span>
                    </label>
                  )
                })
              )}
            </div>

            <button disabled={busy || picked.length === 0} onClick={addPicked} className="w-full py-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-sm font-black shadow cursor-pointer disabled:opacity-40">
              {busy ? 'กำลังเพิ่ม...' : picked.length ? `➕ เพิ่ม ${picked.length} ชุดเข้าแผนที่เตรียมสอบ ม.1` : 'ติ๊กเลือกชุดโจทย์ด้านบนก่อน'}
            </button>
          </div>
        )}

        {/* ============ แท็บ 3 ============ */}
        {tab === 'access' && (
          <div className="bg-white/95 p-5 rounded-3xl shadow-xl border border-indigo-100 space-y-4">
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800 leading-relaxed">
              เด็กที่ถูกเปิดสิทธิ์จะเห็นการ์ด "เตรียมสอบเข้า ม.1" ที่หน้า Dashboard (เห็นครั้งถัดไปที่เปิดหน้า Dashboard) — Admin เห็นเสมอ
              ปัจจุบันเปิดสิทธิ์แล้ว <b>{enabledCount}</b> จาก {students.length} คน
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input value={stuSearch} onChange={(e) => setStuSearch(e.target.value)} placeholder="🔍 ค้นหาชื่อนักเรียน..." className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-gray-200 text-xs font-bold" />
              <select value={stuGroup} onChange={(e) => setStuGroup(e.target.value)} className="px-3 py-2 rounded-xl border border-gray-200 text-xs font-bold bg-white">
                <option value="ALL">ทุกกลุ่ม/ชั้น</option>
                {groups.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              <button disabled={busy} onClick={() => setAccess(shownStudents.filter((s) => !s.can_exam_prep).map((s) => s.id), true)} className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-extrabold cursor-pointer disabled:opacity-50">✅ เปิดให้ทุกคนที่เห็น ({shownStudents.length})</button>
              <button disabled={busy} onClick={() => setAccess(shownStudents.filter((s) => s.can_exam_prep).map((s) => s.id), false)} className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-extrabold cursor-pointer disabled:opacity-50">⛔ ปิดทุกคนที่เห็น</button>
            </div>

            <div className="max-h-[480px] overflow-y-auto rounded-2xl border border-gray-100 divide-y divide-gray-50">
              {shownStudents.length === 0 ? (
                <div className="py-10 text-center text-xs font-bold text-gray-400">ไม่พบนักเรียน</div>
              ) : (
                shownStudents.map((s) => (
                  <div key={s.id} className="flex items-center gap-3 px-4 py-2.5 text-xs">
                    <span className="min-w-0 flex-1 font-bold text-gray-800 truncate">{s.display_name || '(ไม่มีชื่อ)'}</span>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{s.group_name || 'ทั่วไป'}</span>
                    <button
                      disabled={busy}
                      onClick={() => setAccess([s.id], !s.can_exam_prep)}
                      className={`relative w-11 h-6 rounded-full transition cursor-pointer disabled:opacity-50 ${s.can_exam_prep ? 'bg-emerald-500' : 'bg-gray-300'}`}
                      aria-label={s.can_exam_prep ? 'ปิดสิทธิ์' : 'เปิดสิทธิ์'}
                    >
                      <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${s.can_exam_prep ? 'left-[22px]' : 'left-0.5'}`} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <datalist id="exam-categories">
          {existingCategories.map((c) => <option key={c} value={c} />)}
        </datalist>
      </div>
    </div>
  )
}
