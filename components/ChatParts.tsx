'use client'

import type { ChatMsg } from '@/lib/chat'

// อนิเมชันเด้งของบับเบิล (เคารพผู้ใช้ที่ปิดแอนิเมชันในเครื่อง)
export function ChatStyles() {
  return (
    <style>{`
      @keyframes kc-pop { 0% { opacity: 0; transform: translateY(10px) scale(.92); } 100% { opacity: 1; transform: none; } }
      .kc-pop { animation: kc-pop .28s ease-out both; }
      @media (prefers-reduced-motion: reduce) { .kc-pop { animation: none; } }
    `}</style>
  )
}

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.'

// ข้อความครู = กรอบทอง / ข้อความเด็ก = ม่วง  (ตำแหน่งซ้าย-ขวา ขึ้นกับว่าใครเป็นคนดูอยู่)
export function MessageBubble({ msg, isMine, studentName }: { msg: ChatMsg; isMine: boolean; studentName?: string }) {
  const fromTeacher = msg.sender_role === 'admin'
  return (
    <div className={`kc-pop flex ${isMine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[82%] sm:max-w-[70%] flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
        {!isMine && (
          <span className="text-[11px] font-black mb-1 px-1 text-amber-700">
            {fromTeacher ? '👩‍🏫 คุณครู' : studentName || 'นักเรียน'}
          </span>
        )}
        <div
          className={`px-4 py-2.5 text-sm font-semibold leading-relaxed whitespace-pre-wrap break-words shadow-sm ${
            fromTeacher
              ? 'bg-amber-50 text-amber-950 border-2 border-amber-300 ' + (isMine ? 'rounded-3xl rounded-br-md' : 'rounded-3xl rounded-bl-md')
              : 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white ' + (isMine ? 'rounded-3xl rounded-br-md' : 'rounded-3xl rounded-bl-md')
          }`}
        >
          {msg.body}
        </div>
        <span className="text-[10px] text-gray-400 mt-1 px-1">{timeOf(msg.created_at)}</span>
      </div>
    </div>
  )
}

export function TypingDots({ who }: { who: string }) {
  return (
    <div className="flex items-center gap-2 px-1 text-xs font-bold text-gray-500">
      <span className="flex gap-1">
        {[0, 150, 300].map((d) => (
          <span key={d} className="w-2 h-2 rounded-full bg-amber-400 animate-bounce" style={{ animationDelay: `${d}ms` }} />
        ))}
      </span>
      {who}กำลังพิมพ์...
    </div>
  )
}

// แป้นพิมพ์คณิต: เด็กพิมพ์เครื่องหมายบนมือถือลำบาก
const MATH_KEYS = ['+', '−', '×', '÷', '=', '(', ')', '½', '¼', '¾', '²', '³', '√', '%', '/', '.']

export function MathPad({ onInsert }: { onInsert: (s: string) => void }) {
  return (
    <div className="grid grid-cols-8 gap-1.5 p-2 rounded-2xl bg-indigo-50 border border-indigo-100">
      {MATH_KEYS.map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onInsert(k)}
          className="h-10 rounded-xl bg-white hover:bg-indigo-100 active:scale-95 border border-indigo-100 text-base font-black text-indigo-700 transition cursor-pointer"
        >
          {k}
        </button>
      ))}
    </div>
  )
}
