'use client'

import type React from 'react'
import { useState } from 'react'
import {
  RI_FINAL_XP,
  RI_INTRO_STORY,
  RI_REALMS,
  RI_STAGES,
  RI_START_XP,
  RI_STEP_LABEL,
  getRiProgress,
  riRealmTotalXp,
} from '@/lib/renegadePath'

const STEP_BADGE: Record<string, string> = {
  first: 'bg-emerald-100 text-emerald-700',
  second: 'bg-sky-100 text-sky-700',
  third: 'bg-purple-100 text-purple-700',
  peak: 'bg-amber-100 text-amber-700',
}

// =====================================================================
// 🗺️ แผงเส้นทาง "ฝืนลิขิตฟ้า" — ใช้ในหน้าต่างเส้นทางเลเวลของแดชบอร์ด (แท็บที่ 2)
//   • XP < 4,950: แสดงตัวอย่างภพทั้งหมดแบบล็อก ให้เด็กเห็นเป้าหมายข้างหน้า
//   • XP ≥ 4,950: แสดงทุกขั้นแบบละเอียด + ภพปัจจุบันเปิดอยู่ ภพที่ผ่านแล้วพับเก็บ
// =====================================================================
export function RenegadePathPanel({ xp, currentRowRef }: { xp: number; currentRowRef: React.MutableRefObject<HTMLDivElement | null> }) {
  const ri = getRiProgress(xp)
  const curRealm = ri ? ri.stage.realmIndex : -1
  const [openMap, setOpenMap] = useState<Record<number, boolean>>({})
  const isOpen = (i: number) => openMap[i] ?? i === curRealm
  const toggle = (i: number) => setOpenMap((m) => ({ ...m, [i]: !isOpen(i) }))

  return (
    <div className="flex flex-col gap-3 min-h-0">
      {/* สรุปสถานะ */}
      {ri ? (
        <div className="rounded-2xl bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-200 px-4 py-3 space-y-2">
          <p className="text-sm font-black text-indigo-900">{ri.stage.title}</p>
          <div className="w-full h-2.5 bg-indigo-100 rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-500" style={{ width: `${Math.min(100, ri.pct)}%` }} />
          </div>
          <p className="text-[11px] font-bold text-indigo-800">
            {ri.maxed
              ? '🏆 ท่านถึงยอดสูงสุดของเส้นทางฝืนลิขิตฟ้าแล้ว!'
              : `สะสมในขั้นนี้ ${ri.xpInto}/${ri.stage.cost} XP • อีก ${ri.xpToNext} XP จะเลื่อนเป็น ${ri.next?.title}`}
          </p>
          {ri.next?.isFirstOfRealm && !ri.maxed && (
            <p className="text-[11px] font-black text-purple-600">🎉 ขั้นถัดไปคือการทะลวงสู่ภพ{ri.next.realm.th}!</p>
          )}
          <p className="text-[10px] font-bold text-gray-500">
            ผ่านมาแล้ว {ri.maxed ? RI_STAGES.length : ri.stage.index}/{RI_STAGES.length} ขั้น • {ri.totalPct.toFixed(1)}% ของทั้งเส้นทาง (XP รวม {RI_START_XP.toLocaleString()} → {RI_FINAL_XP.toLocaleString()})
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 space-y-1.5">
          <p className="text-sm font-black text-slate-700">🔒 ยังไม่ปลดล็อก</p>
          <p className="text-[11px] font-bold text-slate-600">
            ไปให้ถึง Lv.100 👑 จักรพรรดิเซียนผู้อมตะ (XP สะสม {RI_START_XP.toLocaleString()}) ก่อน แล้วจะได้ก้าวสู่เส้นทางของ <b>หวังหลิน</b> ในเรื่อง "ฝืนลิขิตฟ้า ข้าขอเป็นเซียน" — อีก{' '}
            {Math.max(0, RI_START_XP - xp).toLocaleString()} XP
          </p>
          <p className="text-[11px] font-semibold text-slate-500 leading-relaxed">{RI_INTRO_STORY}</p>
        </div>
      )}

      {/* รายการภพ */}
      <div className="overflow-y-auto pr-1 space-y-2">
        {RI_REALMS.map((realm, ri_i) => {
          const stages = RI_STAGES.filter((s) => s.realmIndex === ri_i)
          const realmDone = !!ri && (ri.maxed || curRealm > ri_i)
          const realmCurrent = ri_i === curRealm
          const open = !!ri && isOpen(ri_i)
          return (
            <div key={realm.key} className={`rounded-2xl border ${realmCurrent ? 'border-amber-300 bg-amber-50/40' : realmDone ? 'border-emerald-200 bg-emerald-50/30' : 'border-gray-100 bg-white'}`}>
              <button
                type="button"
                onClick={() => ri && toggle(ri_i)}
                className={`w-full text-left px-3.5 py-2.5 flex items-start justify-between gap-3 ${ri ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <div className="min-w-0">
                  <p className={`text-sm font-black ${!ri ? 'text-gray-500' : 'text-gray-800'}`}>
                    {realm.emoji} {realm.th}{' '}
                    <span className="text-[11px] font-bold text-gray-400">
                      {realm.cn} · {realm.pinyin}
                    </span>
                  </p>
                  <p className="text-[10px] font-bold text-gray-400">{realm.en}</p>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${STEP_BADGE[realm.step]}`}>{RI_STEP_LABEL[realm.step]}</span>
                    <span className="text-[10px] font-bold text-gray-500">
                      {realm.stages.length} ขั้น • ขั้นละ {Math.max(100, realm.xpPerStage)} XP (รวม {riRealmTotalXp(realm).toLocaleString()} XP)
                    </span>
                  </div>
                </div>
                <span className="shrink-0 text-[11px] font-black">
                  {!ri ? '🔒' : realmDone ? <span className="text-emerald-600">✅ ผ่านแล้ว</span> : realmCurrent ? <span className="text-amber-600">◀ ภพปัจจุบัน</span> : <span className="text-gray-400">ยังไม่ถึง</span>}
                </span>
              </button>

              {open && (
                <div className="px-3.5 pb-3 space-y-1.5">
                  <p className="text-[11px] font-semibold text-gray-600 leading-relaxed">{realm.story}</p>
                  {stages.map((s) => {
                    const isCurrent = !!ri && s.index === ri.stage.index
                    const isPassed = !!ri && (ri.maxed ? !isCurrent : s.index < ri.stage.index)
                    const maxedCurrent = isCurrent && ri!.maxed
                    return (
                      <div
                        key={s.index}
                        ref={isCurrent ? currentRowRef : undefined}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-1.5 ${
                          isCurrent ? 'border-amber-400 bg-amber-50 ring-2 ring-amber-300' : isPassed ? 'border-emerald-200 bg-emerald-50/60' : 'border-gray-100 bg-gray-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className={`text-[13px] font-black truncate ${isPassed || isCurrent ? 'text-gray-800' : 'text-gray-500'}`}>
                            ขั้นที่ {s.index + 1} • {s.label}
                          </p>
                          {s.isFirstOfRealm && s.realmIndex > 0 && <p className="text-[10px] font-bold text-purple-600">🎉 ทะลวงสู่ภพ{realm.th}!</p>}
                          {s.index === RI_STAGES.length - 1 && <p className="text-[10px] font-bold text-amber-600">🏆 ยอดสูงสุดของเส้นทาง</p>}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[10px] font-black text-purple-700">ต้องสะสม {s.startXp.toLocaleString()} XP</p>
                          <p className="text-[10px] font-bold text-gray-500">
                            {maxedCurrent
                              ? '🏆 บรรลุแล้ว'
                              : isCurrent
                                ? `◀ คุณอยู่ที่นี่ (${ri!.xpInto}/${s.cost})`
                                : isPassed
                                  ? '✅ ผ่านแล้ว'
                                  : `อีก ${Math.max(0, s.startXp - xp).toLocaleString()} XP`}
                          </p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// =====================================================================
// 🎉 หน้าต่างเล่าเรื่อง: เปิดสายใหม่ครั้งแรก (intro) และตอนทะลวงสู่ภพใหม่ (realm)
// =====================================================================
export function RenegadeStoryModal({ kind, realmIndex, onClose }: { kind: 'intro' | 'realm'; realmIndex: number; onClose: () => void }) {
  const realm = RI_REALMS[Math.max(0, Math.min(RI_REALMS.length - 1, realmIndex))]
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-gradient-to-b from-slate-900 via-indigo-950 to-purple-950 text-white shadow-2xl border border-indigo-400/40 p-6 space-y-4 text-center max-h-[90vh] overflow-y-auto"
      >
        <div className="text-6xl animate-bounce">{kind === 'intro' ? '🌌' : realm.emoji}</div>

        {kind === 'intro' ? (
          <>
            <div>
              <h3 className="text-xl font-black text-amber-300">ปลดล็อกเส้นทาง "ฝืนลิขิตฟ้า"!</h3>
              <p className="text-[11px] font-bold text-indigo-200 mt-0.5">仙逆 · Renegade Immortal</p>
            </div>
            <p className="text-sm font-semibold text-indigo-50 leading-relaxed text-left">{RI_INTRO_STORY}</p>
            <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 text-left space-y-1">
              <p className="text-xs font-black text-amber-200">ท่านเริ่มต้นที่</p>
              <p className="text-sm font-black">
                {RI_REALMS[0].emoji} {RI_REALMS[0].th} <span className="text-[11px] text-indigo-200">({RI_REALMS[0].cn})</span>
              </p>
              <p className="text-[11px] font-semibold text-indigo-200">มี {RI_STAGES.length} ขั้นบำเพ็ญ ขั้นละอย่างน้อย 100 XP จนถึงยอด "ย่ำเหยียบฟ้า" ☄️</p>
            </div>
          </>
        ) : (
          <>
            <div>
              <p className="text-[11px] font-black text-amber-300 tracking-wide">✨ ทะลวงภพใหม่ ✨</p>
              <h3 className="text-xl font-black">ภพ{realm.th}</h3>
              <p className="text-[11px] font-bold text-indigo-200 mt-0.5">
                {realm.cn} · {realm.pinyin} · {realm.en}
              </p>
            </div>
            <p className="text-sm font-black text-amber-200 leading-relaxed">{realm.breakthrough}</p>
            <p className="text-xs font-semibold text-indigo-100 leading-relaxed text-left rounded-2xl bg-white/10 border border-white/15 px-4 py-3">{realm.story}</p>
          </>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-900 text-sm font-black shadow-lg hover:from-amber-300 hover:to-orange-400 cursor-pointer"
        >
          {kind === 'intro' ? '⚔️ เริ่มบำเพ็ญ!' : '🔥 บำเพ็ญต่อไป!'}
        </button>
      </div>
    </div>
  )
}
