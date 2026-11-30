'use client'

import type { TeacherStatus } from '@/lib/chat'

// การ์ด "ครูประจำวันนี้" บน Dashboard
//  - เด็ก: เห็นสถานะครูแบบเรียลไทม์ + ปุ่มทัก/ฝากข้อความ
//  - ครู : เห็นจำนวนนักเรียนออนไลน์ + ปุ่มเข้าห้องแชท
export default function TeacherChatCard({
  isAdmin,
  status,
  onlineStudents,
  unread,
  onOpen,
}: {
  isAdmin: boolean
  status: TeacherStatus
  onlineStudents: number
  unread: number
  onOpen: () => void
}) {
  const theme = isAdmin
    ? { bg: 'from-indigo-600 to-purple-600', dot: 'bg-emerald-400' }
    : status === 'online'
      ? { bg: 'from-emerald-500 via-teal-500 to-cyan-500', dot: 'bg-emerald-300' }
      : status === 'busy'
        ? { bg: 'from-amber-400 to-orange-400', dot: 'bg-amber-200' }
        : { bg: 'from-slate-500 to-indigo-500', dot: 'bg-gray-300' }

  const title = isAdmin
    ? `นักเรียนออนไลน์ ${onlineStudents} คน`
    : status === 'online'
      ? 'ครูออนไลน์อยู่ ทักได้เลย!'
      : status === 'busy'
        ? 'ครูกำลังตรวจงาน ตอบช้านิดนึงนะ'
        : 'ครูไม่อยู่ตอนนี้'

  const sub = isAdmin
    ? unread > 0
      ? `มีข้อความใหม่ ${unread} ข้อความรอตอบ`
      : 'ยังไม่มีข้อความค้าง'
    : status === 'offline'
      ? 'ฝากข้อความไว้ได้ ครูจะตอบเมื่อกลับมา'
      : 'ถามโจทย์ที่ไม่เข้าใจ หรือเล่าให้ครูฟังก็ได้'

  const cta = isAdmin ? '💬 เปิดห้องแชท' : status === 'online' ? '👋 ทักครูเลย!' : '📮 ฝากข้อความ'

  return (
    <div
      className={`bg-gradient-to-r ${theme.bg} rounded-3xl p-5 text-white shadow-xl flex flex-col sm:flex-row items-center justify-between gap-4`}
    >
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          <div className="w-16 h-16 rounded-full bg-white/25 backdrop-blur-md border-2 border-white/60 flex items-center justify-center text-3xl">
            {isAdmin ? '🧑‍🎓' : '👩‍🏫'}
          </div>
          <span
            className={`absolute bottom-0 right-0 w-4 h-4 rounded-full border-2 border-white ${theme.dot} ${
              status === 'online' || isAdmin ? 'animate-pulse' : ''
            }`}
          />
        </div>
        <div>
          <h3 className="text-base md:text-lg font-black">{title}</h3>
          <p className="text-xs font-bold text-white/85">{sub}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpen}
        className={`relative px-6 py-3 rounded-2xl bg-white text-gray-800 text-sm font-black shadow-lg hover:scale-105 active:scale-95 transition cursor-pointer ${
          !isAdmin && status === 'online' ? 'animate-bounce' : ''
        }`}
      >
        {cta}
        {unread > 0 && (
          <span className="absolute -top-2 -right-2 min-w-6 h-6 px-1 bg-rose-500 text-white text-[11px] font-black rounded-full flex items-center justify-center shadow">
            {unread}
          </span>
        )}
      </button>
    </div>
  )
}
