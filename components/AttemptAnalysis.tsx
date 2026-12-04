'use client'

import { useState } from 'react'
import {
  type AttemptRow,
  FLAG_INFO,
  behaviorInsights,
  behaviorSummary,
  classifyAttempt,
  fmtClock,
  fmtDateLong,
  fmtDateShort,
  fmtDur,
  hasTiming,
  summarizeDays,
  knowledgeStats,
  pctRatio,
  THRESHOLDS,
  type KnowledgeStats,
} from '@/lib/attemptInsights'

const levelCls = (level: 'high' | 'mid' | 'low') =>
  level === 'high' ? 'bg-rose-100 text-rose-700 border-rose-200' : level === 'mid' ? 'bg-amber-100 text-amber-800 border-amber-200' : 'bg-sky-50 text-sky-700 border-sky-200'

// =====================================================================
// 1) รายการ "ทุกครั้งที่ตอบ" ของข้อหนึ่ง (แสดงใต้โจทย์ในโปรไฟล์เด็ก)
// =====================================================================
export function AttemptList({ attempts, fallbackSub }: { attempts: AttemptRow[]; fallbackSub?: any }) {
  if (!attempts || attempts.length === 0) {
    if (fallbackSub?.first_correct_at) {
      return (
        <p className="text-[11px] font-semibold text-gray-400 px-1">
          🕘 ถูกเมื่อ {fmtDateShort(fallbackSub.first_correct_at)} {fmtClock(fallbackSub.first_correct_at)} (ทำก่อนเริ่มเก็บเวลารายครั้ง จึงไม่มีรายละเอียดแต่ละครั้ง)
        </p>
      )
    }
    return null
  }

  const firstCorrectIdx = attempts.findIndex((a) => a.is_correct && !a.is_review)
  const untilCorrect = firstCorrectIdx >= 0 ? attempts.slice(0, firstCorrectIdx + 1) : attempts.filter((a) => !a.is_review)
  const totalActive = untilCorrect.reduce((s, a) => s + (a.active_ms || 0), 0)
  const anyTiming = attempts.some(hasTiming)

  return (
    <div className="rounded-xl border border-sky-100 bg-sky-50/40 px-3 py-2.5 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-extrabold text-sky-800">
        <span>⏱ ประวัติการตอบข้อนี้ ({attempts.length} ครั้ง)</span>
        {anyTiming && (
          <span className="text-gray-500">
            {firstCorrectIdx >= 0 ? `ใช้เวลารวมกว่าจะถูก ${fmtDur(totalActive)}` : `ใช้เวลารวม ${fmtDur(totalActive)} (ยังไม่ถูก)`}
          </span>
        )}
      </div>
      <ol className="space-y-1">
        {attempts.map((a, i) => {
          const flags = classifyAttempt(a)
          return (
            <li key={a.id ?? `${a.problem_id}-${i}`} className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] rounded-lg px-2 py-1.5 border ${a.is_correct ? 'bg-emerald-50/70 border-emerald-100' : 'bg-white border-rose-100'}`}>
              <span className="font-black text-gray-500 w-12">ครั้งที่ {a.attempt_no}</span>
              <span className="font-bold text-gray-500">
                {fmtDateLong(a.submitted_at)} {fmtClock(a.submitted_at)}
              </span>
              <span className="font-mono font-bold text-gray-800">ตอบ: {a.answer || '(ว่าง)'}</span>
              <span className={`px-1.5 py-0.5 rounded font-extrabold ${a.is_correct ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>{a.is_correct ? '✓ ถูก' : '✗ ผิด'}</span>
              {a.is_review && <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 font-extrabold">ทบทวน</span>}
              {hasTiming(a) ? (
                <>
                  <span className="font-extrabold text-sky-700">⏱ {fmtDur(a.active_ms)}</span>
                  {a.first_input_ms != null && <span className="font-semibold text-gray-400">คิดก่อนพิมพ์ {fmtDur(a.first_input_ms)}</span>}
                  {(a.hidden_count || 0) > 0 && (
                    <span className="font-semibold text-amber-700">
                      ออกจากหน้าจอ {a.hidden_count} ครั้ง ({fmtDur(a.hidden_ms)})
                    </span>
                  )}
                </>
              ) : (
                <span className="font-semibold text-gray-300">ไม่มีข้อมูลเวลา</span>
              )}
              {a.viewed_solution_before && <span className="font-semibold text-rose-600">📖 ดูเฉลยแล้ว</span>}
              {a.knowledge_opened ? (
                <span className="px-1.5 py-0.5 rounded-full border bg-amber-50 border-amber-200 text-amber-800 font-extrabold" title="เปิด popup ความรู้ระหว่างทำครั้งนี้">
                  📚 เปิดอ่านความรู้ {fmtDur(a.knowledge_ms)}{(a.knowledge_ms || 0) < THRESHOLDS.skimMs ? ' (แวบเดียว)' : ''}
                </span>
              ) : a.knowledge_before ? (
                <span className="font-semibold text-gray-400" title="เคยเปิดอ่านความรู้ของชุดนี้ในรอบเข้าหน้านี้แล้ว">📚 เคยเปิดอ่านแล้ว</span>
              ) : null}
              {flags.map((f) => (
                <span key={f} title={FLAG_INFO[f].tip} className={`px-1.5 py-0.5 rounded-full border font-extrabold ${levelCls(FLAG_INFO[f].level)}`}>
                  {FLAG_INFO[f].icon} {FLAG_INFO[f].label}
                </span>
              ))}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

// =====================================================================
// 2) การ์ดวิเคราะห์พฤติกรรมรายบุคคล (วันไหนทำ ทำนานแค่ไหน มีสัญญาณเดา/เครื่องคิดเลขไหม)
// =====================================================================
function MiniKpi({ icon, label, value, sub, tone = 'text-gray-800' }: { icon: string; label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="bg-gradient-to-br from-sky-50 to-white border border-sky-100 rounded-2xl p-4">
      <div className="text-lg">{icon}</div>
      <div className={`text-2xl font-black mt-1 ${tone}`}>{value}</div>
      <div className="text-xs font-extrabold text-gray-600">{label}</div>
      {sub && <div className="text-[11px] font-semibold text-gray-400 mt-0.5">{sub}</div>}
    </div>
  )
}

export function BehaviorCard({ attempts, onExportCsv, modeLabel }: { attempts: AttemptRow[]; onExportCsv: () => void; modeLabel: string }) {
  const [showAllDays, setShowAllDays] = useState(false)
  const sum = behaviorSummary(attempts)
  const days = summarizeDays(attempts)
  const shownDays = showAllDays ? days : days.slice(0, 10)
  const ks = knowledgeStats(attempts)
  const insights = behaviorInsights(sum)
  if (ks.opens > 0) {
    const aw = ks.afterWrong.opened
    insights.splice(
      Math.max(0, insights.length - 1),
      0,
      `📚 เปิดอ่านความรู้ ${ks.opens} ครั้ง${ks.skims ? ` (เปิดแวบเดียวไม่ได้อ่านจริง ${ks.skims} ครั้ง)` : ''}${aw.n ? ` • หลังตอบผิดแล้วเปิดอ่าน ถูกในครั้งถัดไป ${aw.correct}/${aw.n} ครั้ง` : ''}`
    )
  }
  const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`)

  return (
    <section className="bg-white/95 backdrop-blur-sm p-5 md:p-6 rounded-3xl shadow-md border border-sky-100 print:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-base md:text-lg font-black text-gray-800">🕵️ วิเคราะห์พฤติกรรมการทำ ({modeLabel})</h3>
          <p className="text-xs text-gray-500 mt-0.5">ดูว่าเด็กทำจริงไหม: ทำวันไหน ใช้เวลาเท่าไรต่อครั้ง เดา หรือออกจากหน้าจอไปใช้เครื่องคิดเลข/ค้นเว็บ</p>
        </div>
        <button onClick={onExportCsv} disabled={attempts.length === 0} className="px-3 py-2 bg-sky-50 hover:bg-sky-100 disabled:opacity-40 text-sky-700 text-xs font-extrabold rounded-xl cursor-pointer print:hidden">
          ⬇️ CSV ทุกครั้งที่ตอบ
        </button>
      </div>

      {attempts.length === 0 ? (
        <p className="text-sm text-gray-400 text-center py-6">ยังไม่มีข้อมูลเวลารายครั้งของเด็กคนนี้ (ระบบเริ่มเก็บตั้งแต่อัปเดตนี้ ข้อมูลจะสะสมเมื่อเด็กทำโจทย์ต่อไป)</p>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <MiniKpi icon="⏱" label="เวลาต่อครั้ง (มัธยฐาน)" value={fmtDur(sum.medianActiveMs)} sub={`คิดก่อนพิมพ์ ${fmtDur(sum.medianThinkMs)} • ${sum.timed} ครั้งที่มีเวลา`} />
            <MiniKpi icon="🎲" label="ตอบผิดแบบเดา" value={pct(sum.guessRate)} sub={`${sum.guesses}/${sum.wrongTimed} ครั้งที่ผิด ส่งใน < 4 วิ`} tone={sum.guessRate !== null && sum.guessRate >= 0.4 ? 'text-rose-600' : 'text-gray-800'} />
            <MiniKpi icon="📱" label="ออกจากหน้าจอระหว่างทำ" value={pct(sum.leftRate)} sub={`${sum.leftCount} ครั้ง (นานรวม ≥ 5 วิ)`} tone={sum.leftRate !== null && sum.leftRate >= 0.25 ? 'text-amber-600' : 'text-gray-800'} />
            <MiniKpi icon="📋" label="วาง/ใส่ทีเดียวทั้งก้อน" value={String(sum.pasteCount + sum.burstCount)} sub={`วาง ${sum.pasteCount} • พรวด ${sum.burstCount} • ถูกเร็วมาก ${sum.instantCorrect}`} tone={sum.pasteCount > 0 ? 'text-rose-600' : 'text-gray-800'} />
          </div>

          <ul className="space-y-2">
            {insights.map((t, i) => (
              <li key={i} className="flex gap-2 text-sm font-semibold text-gray-700 bg-sky-50/60 border border-sky-100 rounded-xl px-3.5 py-2.5">
                <span>🔎</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>

          <div>
            <h4 className="text-sm font-black text-gray-700 mb-2">📅 ทำวันไหนบ้าง</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 text-[11px] text-gray-400 font-extrabold">
                    <th className="py-2 px-2">วันที่</th>
                    <th className="py-2 px-2">ช่วงเวลา</th>
                    <th className="py-2 px-2">ข้อที่ทำ</th>
                    <th className="py-2 px-2">ตอบ (ถูก)</th>
                    <th className="py-2 px-2">เวลารวม</th>
                    <th className="py-2 px-2">ธงเตือน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 text-xs font-semibold text-gray-700">
                  {shownDays.map((d) => (
                    <tr key={d.day}>
                      <td className="py-2 px-2 font-extrabold text-gray-800">{fmtDateLong(d.iso)}</td>
                      <td className="py-2 px-2 text-gray-500">{fmtClock(d.first).slice(0, 5)}–{fmtClock(d.last).slice(0, 5)}</td>
                      <td className="py-2 px-2">{d.problems} ข้อ</td>
                      <td className="py-2 px-2">{d.attempts} ครั้ง ({d.correct})</td>
                      <td className="py-2 px-2 text-sky-700 font-extrabold">{fmtDur(d.activeMs)}</td>
                      <td className="py-2 px-2">{d.flagged > 0 ? <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-extrabold">⚠ {d.flagged} ครั้ง</span> : <span className="text-gray-300">–</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {days.length > 10 && (
              <button onClick={() => setShowAllDays((v) => !v)} className="mt-2 text-xs font-extrabold text-indigo-600 hover:underline cursor-pointer print:hidden">
                {showAllDays ? 'แสดงน้อยลง' : `ดูทั้งหมด (${days.length} วัน)`}
              </button>
            )}
            <p className="text-[11px] text-gray-400 mt-2">กดเปิดชุดโจทย์ด้านล่างเพื่อดูประวัติทุกครั้งที่ตอบรายข้อ (เวลา คำตอบ และธงเตือน)</p>
          </div>
        </div>
      )}
    </section>
  )
}

// =====================================================================
// 3) ผลของ "ความรู้" — ชุดโจทย์ทั้งชุด (การ์ด) และรายข้อ (ชิป)
// =====================================================================
const Mini = ({ label, value, sub }: { label: string; value: string; sub?: string }) => (
  <div className="bg-amber-50/60 border border-amber-100 rounded-2xl p-3.5">
    <div className="text-[11px] font-extrabold text-gray-500">{label}</div>
    <div className="text-xl font-black text-gray-800 mt-0.5">{value}</div>
    {sub && <div className="text-[11px] font-semibold text-gray-400 mt-0.5">{sub}</div>}
  </div>
)

export function KnowledgeImpactCard({ stats, hasKnowledge, onEdit }: { stats: KnowledgeStats; hasKnowledge: boolean; onEdit: () => void }) {
  return (
    <section className="bg-white/95 backdrop-blur-sm p-5 md:p-6 rounded-3xl shadow-md border border-amber-100 print:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="text-base md:text-lg font-black text-gray-800">📚 ผลของ "ความรู้เรื่องนี้"</h3>
          <p className="text-xs text-gray-500 mt-0.5">วัดว่าเด็กเปิดอ่านจริงไหม และเปิดแล้วทำได้ดีขึ้นหรือเปล่า</p>
        </div>
        <button onClick={onEdit} className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-extrabold rounded-xl cursor-pointer print:hidden">
          ✏️ {hasKnowledge ? 'แก้ไขความรู้ชุดนี้' : 'เพิ่มความรู้ชุดนี้'}
        </button>
      </div>

      {!hasKnowledge ? (
        <p className="text-sm text-gray-400 text-center py-4">ชุดนี้ยังไม่มีเนื้อหาความรู้ กด "เพิ่มความรู้ชุดนี้" เพื่อไปเขียนในหน้าทำแบบฝึก</p>
      ) : stats.tracked === 0 ? (
        <p className="text-sm text-gray-400 text-center py-4">ยังไม่มีข้อมูล ระบบเริ่มเก็บตั้งแต่อัปเดตนี้ จะแสดงเมื่อเด็กเริ่มทำชุดนี้</p>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Mini label="เด็กที่เปิดอ่าน" value={`${stats.openers}/${stats.doers} คน`} sub={`เปิดแวบเดียว (< ${THRESHOLDS.skimMs / 1000} วิ) ${stats.skims} ครั้ง`} />
            <Mini label="เวลาอ่าน (มัธยฐาน)" value={fmtDur(stats.medianReadMs)} sub={`${stats.opens} ครั้งที่เปิด`} />
            <Mini
              label="ถูกตั้งแต่ครั้งแรก"
              value={`${pctRatio(stats.first.opened)} vs ${pctRatio(stats.first.notOpened)}`}
              sub={`เปิดอ่านแล้ว (${stats.first.opened.n}) vs ยังไม่เปิด (${stats.first.notOpened.n})`}
            />
            <Mini
              label="ตอบผิดแล้ว ครั้งถัดไปถูก"
              value={`${pctRatio(stats.afterWrong.opened)} vs ${pctRatio(stats.afterWrong.notOpened)}`}
              sub={`เปิดอ่านระหว่างครั้ง (${stats.afterWrong.opened.n}) vs ไม่เปิด (${stats.afterWrong.notOpened.n})`}
            />
          </div>
          <p className="text-[11px] text-gray-400 leading-relaxed">
            ⚠️ อ่านอย่างระวัง: เด็กที่ไม่ค่อยเก่งมักเป็นคนเปิดอ่านมากกว่า ตัวเลข "ตั้งแต่ครั้งแรก" จึงอาจดูต่ำกว่าทั้งที่ความรู้ช่วยได้ ส่วน "ตอบผิดแล้วครั้งถัดไปถูก" เทียบเด็กที่ผิดเหมือนกัน เชื่อถือได้มากกว่า แต่ต้องมีจำนวนครั้งมากพอ (อย่างน้อยหลักสิบ) ก่อนสรุป
          </p>
        </div>
      )}
    </section>
  )
}

export function KnowledgeChips({ k }: { k?: KnowledgeStats }) {
  if (!k || k.tracked === 0) return null
  const cmpFirst = k.first.opened.n >= 3 && k.first.notOpened.n >= 3
  const aw = k.afterWrong
  return (
    <>
      <span className={`text-[11px] font-extrabold ${k.openers > 0 ? 'text-amber-700' : 'text-gray-400'}`}>
        📚 {k.openers > 0 ? `เปิดอ่านความรู้ ${k.openers}/${k.doers} คน` : 'ยังไม่มีใครเปิดอ่านความรู้'}
      </span>
      {cmpFirst && (
        <span className="text-[11px] font-extrabold text-amber-700" title="สัดส่วนที่ถูกตั้งแต่ครั้งแรก เทียบเด็กที่เปิดอ่านความรู้แล้ว กับยังไม่เปิด (เด็กที่ไม่เก่งมักเปิดมากกว่า ตัวเลขนี้จึงอาจเอนเอียง)">
          ถูกครั้งแรก เปิดอ่าน {pctRatio(k.first.opened)} vs ไม่เปิด {pctRatio(k.first.notOpened)}
        </span>
      )}
      {aw.opened.n >= 2 && (
        <span className="text-[11px] font-extrabold text-amber-700" title="เด็กที่ตอบผิดแล้ว ระหว่างครั้งเปิดอ่านความรู้ ครั้งถัดไปถูกกี่ %">
          หลังผิดแล้วเปิดอ่าน → ถูกต่อ {pctRatio(aw.opened)} ({aw.opened.correct}/{aw.opened.n}){aw.notOpened.n >= 2 ? ` vs ไม่เปิด ${pctRatio(aw.notOpened)}` : ''}
        </span>
      )}
    </>
  )
}
