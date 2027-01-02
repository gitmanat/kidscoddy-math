'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'

export default function VocabImport({ adminId }: { adminId: string }) {
  const [text, setText] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const rows = text.split('\n').map((l) => {
    const [en = '', ...th] = l.split(/[,\t]/)
    return { en: en.trim(), th: th.join(',').trim() }
  }).filter((r) => /^[a-z]+( +[a-z]+)*$/i.test(r.en) && r.en.length <= 20 && r.th && r.th.length <= 60)
  const save = async () => {
    setBusy(true)
    const { data, error } = await supabase.rpc('admin_vocab_import', { p_admin_id: adminId, p_rows: rows })
    setBusy(false)
    if (error || !data?.ok) return setMsg('บันทึกไม่สำเร็จ ตรวจว่ารัน vocab_admin.sql แล้ว')
    setMsg(`บันทึกแล้ว ${data.saved} คำ`); setText('')
  }
  return (
    <details className="rounded-xl border-2 border-amber-400 p-3 text-white text-xs">
      <summary className="cursor-pointer font-black">Admin: เพิ่มหรือแก้คำศัพท์</summary>
      <p className="my-2">บรรทัดละ 1 คำ: อังกฤษ,คำแปล (คัดลอก 2 คอลัมน์จาก Excel มาวางได้)</p>
      <textarea value={text} onChange={(e) => { setText(e.target.value); setMsg('') }} rows={6} placeholder={'pencil case,กล่องดินสอ'} className="w-full rounded bg-slate-900 p-2" />
      <button type="button" disabled={busy || !rows.length} onClick={save} className="mt-2 px-4 py-2 rounded bg-amber-400 text-slate-900 font-black cursor-pointer disabled:opacity-40">บันทึก {rows.length} คำ</button>
      {msg && <span className="ml-2 text-amber-200">{msg}</span>}
    </details>
  )
}
