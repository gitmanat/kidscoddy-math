'use client'

import type { GameInvite } from '@/lib/kidchat'

// 💌 คำชวนเล่นเกมจากเพื่อน — ใช้ได้ทั้งหน้าเกมหลายคน (กดเข้าห้องทันที) และ Dashboard (พาไปหน้าเกมพร้อมรหัส)
export default function GameInviteBanner({
  invites,
  onJoin,
  onDismiss,
  busy,
}: {
  invites: GameInvite[]
  onJoin: (code: string, inviteId: string) => void
  onDismiss: (inviteId: string) => void
  busy?: boolean
}) {
  if (invites.length === 0) return null

  return (
    <div className="space-y-2">
      {invites.slice(0, 3).map((inv) => (
        <div
          key={inv.id}
          className="rounded-3xl bg-gradient-to-r from-pink-500 via-fuchsia-500 to-purple-600 p-4 text-white shadow-xl flex items-center gap-3"
        >
          <div className="text-3xl animate-bounce">💌</div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-black truncate">{inv.from_name} ชวนเล่นเกมด้วยกัน!</p>
            <p className="text-[11px] font-bold text-white/90 truncate">
              {inv.mode === 'coop' ? '🤝 ช่วยกันสู้' : '⚔️ แข่งกัน'}
              {inv.label ? ` • ${inv.label}` : ''} • ห้อง {inv.code}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => onJoin(inv.code, inv.id)}
            className="px-4 py-2 rounded-2xl bg-white text-purple-700 text-xs font-black shadow hover:scale-105 active:scale-95 disabled:opacity-50 transition cursor-pointer"
          >
            เข้าร่วม
          </button>
          <button
            type="button"
            onClick={() => onDismiss(inv.id)}
            className="w-8 h-8 rounded-full bg-white/25 hover:bg-white/40 text-white text-sm font-black shrink-0 cursor-pointer"
            aria-label="ไม่เอา"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  )
}
