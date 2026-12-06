'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { toLocalDateStr } from '@/components/AssignDateField'

// รับ 'YYYY-MM-DD' หรือ ISO string → 'YYYY-MM-DD' (อ่านไม่ได้ = '')
const normalizeDay = (v: unknown): string => {
  if (!v) return ''
  const str = String(v).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str
  const dt = new Date(str)
  return isNaN(dt.getTime()) ? '' : toLocalDateStr(dt)
}
const dayStartIso = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 0, 0, 0).toISOString()
}
const dayEndIso = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 23, 59, 59).toISOString()
}

export default function UploadQuestsAdminPage() {
  const router = useRouter()
  const [jsonInput, setJsonInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [maxOrder, setMaxOrder] = useState(0) // ด่านสุดท้ายที่มีอยู่ในระบบ
  const [mode, setMode] = useState<'append' | 'json'>('append')

  useEffect(() => {
    supabase
      .from('special_quests')
      .select('stage_order')
      .order('stage_order', { ascending: false, nullsFirst: false })
      .limit(1)
      .then(({ data }) => setMaxOrder(data?.[0]?.stage_order ?? 0))
  }, [])

  // แปลง JSON -> แถวที่จะบันทึก (ใช้ทั้งพรีวิวและตอนบันทึก)
  const parsed = useMemo(() => {
    if (!jsonInput.trim()) return { rows: [] as any[], error: '' }
    try {
      let arr = JSON.parse(jsonInput)
      if (!Array.isArray(arr)) {
        if (typeof arr === 'object' && arr !== null) arr = [arr]
        else return { rows: [], error: 'ข้อมูล JSON ต้องอยู่ในรูป Array [...] หรือ Object ที่ถูกต้อง' }
      }
      const rows = arr.map((q: any, i: number) => {
        const startDay = normalizeDay(q.start_date)
        const endDay = normalizeDay(q.end_date)
        // ลำดับด่าน: ถ้า JSON ระบุ stage_order ใช้ตามนั้น (โหมด "ตามที่ระบุ") ไม่งั้นต่อท้ายด่านสุดท้ายที่มีอยู่ตามลำดับในไฟล์
        const order = mode === 'json' && Number.isFinite(Number(q.stage_order)) && q.stage_order !== '' && q.stage_order != null
          ? Number(q.stage_order)
          : maxOrder + i + 1
        return {
          title: q.title,
          description: q.description || '',
          reward_coins: q.reward_coins || 10,
          reward_xp: q.reward_xp || 15,
          min_percent: Math.min(100, Math.max(0, Number(q.min_percent ?? 50))),
          target_set_id: q.target_set_id,
          is_active: q.is_active ?? true,
          stage_order: order,
          emoji: q.emoji || '🎯',
          is_boss: typeof q.is_boss === 'boolean' ? q.is_boss : null, // null = อัตโนมัติ (ท้ายโซน)
          start_date: startDay ? dayStartIso(startDay) : null, // ไม่ใส่ = เปิดทันที
          end_date: endDay ? dayEndIso(endDay) : null, // ไม่ใส่ = ไม่หมดเขต
        }
      })
      return { rows, error: '' }
    } catch {
      return { rows: [], error: 'รูปแบบ JSON ไม่ถูกต้อง' }
    }
  }, [jsonInput, maxOrder, mode])

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (event) => {
      try {
        const parsedJson = JSON.parse(event.target?.result as string)
        setJsonInput(JSON.stringify(parsedJson, null, 2))
        setMessage('📁 โหลดไฟล์ JSON สำเร็จ! ตรวจลำดับด่านในตัวอย่างด้านล่างแล้วกดบันทึกได้เลย')
      } catch {
        setMessage('❌ รูปแบบไฟล์ JSON ไม่ถูกต้อง กรุณาตรวจสอบโครงสร้างไฟล์')
      }
    }
    reader.readAsText(file)
  }

  const handleSaveQuests = async () => {
    if (!jsonInput.trim()) return setMessage('⚠️ กรุณาอัปโหลดไฟล์หรือพิมพ์ข้อมูล JSON ก่อนบันทึก')
    if (parsed.error) return setMessage(`❌ ${parsed.error}`)
    const bad = parsed.rows.findIndex((r: any) => !r.title || !r.target_set_id)
    if (bad >= 0) return setMessage(`❌ ภารกิจลำดับที่ ${bad + 1} ไม่มี title หรือ target_set_id`)

    setLoading(true)
    setMessage('⏳ กำลังนำเข้าข้อมูลภารกิจพิเศษ...')
    try {
      // insert ทีเดียวทั้งชุด: ผิดข้อเดียวไม่บันทึกเลย ไม่เกิดข้อมูลค้างครึ่งๆ กลางๆ
      const { error } = await supabase.from('special_quests').insert(parsed.rows)
      if (error) throw error
      setMessage(`🎉 นำเข้าสำเร็จ ${parsed.rows.length} ด่าน!`)
      setMaxOrder(Math.max(maxOrder, ...parsed.rows.map((r: any) => r.stage_order)))
      setJsonInput('')
    } catch (err: any) {
      console.error('Error importing quests:', err)
      setMessage(`❌ เกิดข้อผิดพลาด: ${err.message}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 p-6 md:p-12">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex justify-between items-center bg-white/90 backdrop-blur-md p-6 rounded-3xl shadow-sm border border-indigo-100">
          <div>
            <h1 className="text-xl font-black text-gray-800">🛠️ Admin: อัปโหลดด่านภารกิจ (JSON)</h1>
            <p className="text-xs text-gray-500 mt-1">นำเข้าด่านบนแผนที่ได้ทีละหลายร้อยด่าน ปรับลำดับภายหลังได้ที่หน้าจัดการภารกิจ</p>
          </div>
          <button onClick={() => router.push('/admin/quests')} className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-extrabold rounded-xl transition cursor-pointer">
            ← จัดการภารกิจ
          </button>
        </div>

        <div className="bg-white/95 backdrop-blur-sm p-8 rounded-3xl shadow-xl border border-indigo-100 space-y-6">
          <div className="space-y-2">
            <label className="block text-xs font-extrabold text-gray-700">1. เลือกไฟล์ JSON ภารกิจพิเศษ:</label>
            <input
              type="file"
              accept=".json"
              onChange={handleFileUpload}
              className="w-full text-xs text-gray-500 file:mr-4 file:py-3 file:px-6 file:rounded-2xl file:border-0 file:text-xs file:font-extrabold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700 file:cursor-pointer cursor-pointer border border-gray-200 rounded-2xl p-2"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-extrabold text-gray-700">2. หรือแก้ไขข้อความ JSON โดยตรง:</label>
            <textarea
              rows={12}
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              placeholder={`[\n  {\n    "title": "ด่านพิชิตเศษส่วน",\n    "description": "...",\n    "emoji": "🍕",            // ไม่บังคับ ไอคอนบนแผนที่ (ไม่ใส่ = 🎯)\n    "stage_order": 12,       // ไม่บังคับ ลำดับด่าน (ใช้เมื่อเลือกโหมด "ตามที่ระบุ")\n    "is_boss": true,         // ไม่บังคับ true = บอส (ไม่ใส่ = ท้ายโซนเป็นบอสอัตโนมัติ)\n    "reward_coins": 20,\n    "reward_xp": 20,\n    "min_percent": 50,\n    "target_set_id": "<uuid ของชุดโจทย์>",\n    "start_date": "2026-11-18",  // ไม่บังคับ (ไม่ใส่ = เปิดทันที)\n    "end_date": "2026-11-25"     // ไม่บังคับ (ไม่ใส่ = ไม่หมดเขต)\n  }\n]`}
              className="w-full p-4 rounded-2xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none font-mono text-xs text-gray-800 bg-gray-50"
            />
          </div>

          <div className="space-y-2 p-4 bg-rose-50/60 border border-rose-100 rounded-2xl">
            <label className="block text-xs font-extrabold text-gray-700">3. วิธีกำหนดลำดับด่าน:</label>
            <label className="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
              <input type="radio" checked={mode === 'append'} onChange={() => setMode('append')} className="accent-rose-600" />
              ต่อท้ายด่านที่มีอยู่ ตามลำดับในไฟล์ (ตอนนี้มี {maxOrder} ด่าน → ไฟล์นี้เริ่มที่ด่าน {maxOrder + 1})
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
              <input type="radio" checked={mode === 'json'} onChange={() => setMode('json')} className="accent-rose-600" />
              ตามที่ระบุ stage_order ใน JSON (ข้อที่ไม่ระบุจะต่อท้าย) — ถ้าเลขซ้ำ เข้าไปกด ▲▼ ที่หน้าจัดการเพื่อเรียงเลขใหม่
            </label>
          </div>

          {parsed.error && jsonInput.trim() && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-xs font-bold">⚠️ {parsed.error}</div>
          )}
          {parsed.rows.length > 0 && (
            <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl space-y-2">
              <p className="text-xs font-extrabold text-gray-700">👁️ ตัวอย่างที่จะบันทึก {parsed.rows.length} ด่าน</p>
              <ul className="space-y-1 text-xs text-gray-600">
                {parsed.rows.slice(0, 10).map((r: any, i: number) => (
                  <li key={i} className="flex gap-2">
                    <span className="font-mono font-bold text-rose-600 shrink-0 w-12">#{r.stage_order}</span>
                    <span className="shrink-0">{r.emoji}{r.is_boss ? '👑' : ''}</span>
                    <span className="truncate">{r.title || '(ไม่มี title)'}</span>
                  </li>
                ))}
              </ul>
              {parsed.rows.length > 10 && <p className="text-[11px] text-gray-400 font-bold">…และอีก {parsed.rows.length - 10} ด่าน</p>}
            </div>
          )}

          {message && <div className="p-4 bg-purple-50 border border-purple-200 rounded-2xl text-purple-900 text-xs font-bold">{message}</div>}

          <button
            onClick={handleSaveQuests}
            disabled={loading}
            className="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-50 text-white font-extrabold rounded-2xl shadow-lg shadow-emerald-200 transition cursor-pointer text-sm"
          >
            {loading ? 'กำลังบันทึกข้อมูล...' : '🚀 ยืนยันการอัปโหลดเข้าสู่ระบบ'}
          </button>
        </div>
      </div>
    </div>
  )
}
