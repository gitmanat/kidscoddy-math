'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'

export default function VocabBook({ userId }: { userId?: string }) {
  const [book, setBook] = useState<any>(null)
  const [msg, setMsg] = useState('')
  const toggle = async () => {
    if (book) return setBook(null)
    const { data, error } = await supabase.rpc('vocab_book', { p_user_id: userId })
    if (error) return setMsg('เปิดสมุดไม่สำเร็จ ตรวจว่ารัน vocab_book.sql แล้ว')
    setMsg(''); setBook(data)
  }
  const got = book?.words.filter((w: any) => w.days >= 2).length ?? 0
  return (
    <div className="text-center text-white space-y-2">
      <button type="button" disabled={!userId} onClick={toggle} className="px-4 py-2 rounded-xl border-2 border-amber-300 font-black text-sm cursor-pointer">📖 {book ? 'ปิดสมุด' : 'สมุดสะสมคำ'}</button>
      {msg && <p className="text-xs text-amber-200">{msg}</p>}
      {book && <div className="rounded-xl bg-slate-900 p-3 space-y-3 text-left">
        <p className="font-black text-amber-200">จำได้แล้ว {got} / {book.total} คำ • กำลังฝึก {book.words.length - got} คำ</p>
        <p className="text-[11px] text-slate-400">⭐ จำได้ = พิมพ์ถูกใน 2 วันที่ต่างกัน</p>
        <ul className="max-h-56 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1 text-xs">
          {book.words.map((w: any) => <li key={w.en} className={`rounded px-2 py-1 ${w.days >= 2 ? 'bg-emerald-900' : 'bg-slate-800'}`}>{w.days >= 2 ? '⭐ ' : ''}<b>{w.en}</b> {w.th}</li>)}
        </ul>
        <div className="text-sm">
          <p className="font-black">🏆 อันดับนักสะสมคำ</p>
          {book.rank.length ? book.rank.map((r: any, i: number) => <p key={r.id} className={r.id === String(userId) ? 'text-amber-300 font-black' : ''}>{i + 1}. {r.name} — {r.n} คำ</p>) : <p className="text-xs text-slate-400">ยังไม่มีใครจำครบ 2 วัน ลองกลับมาเล่นพรุ่งนี้</p>}
        </div>
      </div>}
    </div>
  )
}
