'use client'

import { useEffect, useRef, useState } from 'react'
import KnowledgeContent from '@/components/KnowledgeContent'

// =====================================================================
// Popup "📚 ความรู้เรื่องนี้"
//  - เด็ก: อ่านอย่างเดียว
//  - แอดมิน: สลับ 👀 มุมมองเด็ก / ✏️ แก้ไข (มีแถบเครื่องมือ + แผงสัญลักษณ์คณิต + พรีวิวสด)
// =====================================================================

export interface KnowledgeVersion {
  id: number | string
  knowledge_text: string
  note?: string | null
  saved_by_name?: string | null
  saved_at: string
}

interface Props {
  open: boolean
  onClose: () => void
  title?: string
  text: string
  isAdmin: boolean
  /** คืนข้อความเตือน (ถ้ามี) เช่น บันทึกประวัติไม่สำเร็จ */
  onSave: (text: string) => Promise<string | void>
  onLoadHistory?: () => Promise<KnowledgeVersion[]>
}

type Snip = { label: string; title?: string; before: string; after?: string; ph?: string; block?: boolean }

const CALLOUT_BTNS: Snip[] = [
  { label: '💡 ทริก', before: ':::tip ทริก\n', after: '\n:::\n', ph: 'เขียนทริก/เทคนิคที่นี่', block: true },
  { label: '📌 สูตร', before: ':::formula สูตรสำคัญ\n', after: '\n:::\n', ph: '$a^2 + b^2 = c^2$', block: true },
  { label: '⚠️ ระวัง', before: ':::warn ข้อควรระวัง\n', after: '\n:::\n', ph: 'จุดที่เด็กมักพลาด', block: true },
  { label: '✏️ ตัวอย่าง', before: ':::example ตัวอย่าง\n', after: '\n:::\n', ph: 'โจทย์ ... \nวิธีทำ ...', block: true },
  { label: '📝 จดไว้', before: ':::note จดไว้\n', after: '\n:::\n', ph: 'ข้อความ', block: true },
  { label: '⭐ สรุป', before: ':::key สรุป\n', after: '\n:::\n', ph: 'สรุปสั้น ๆ', block: true },
]

const FORMAT_BTNS: Snip[] = [
  { label: 'B', title: 'ตัวหนา', before: '**', after: '**', ph: 'ข้อความหนา' },
  { label: 'I', title: 'ตัวเอียง', before: '*', after: '*', ph: 'ข้อความเอียง' },
  { label: 'ไฮไลต์', title: 'ไฮไลต์สีเหลือง', before: '==', after: '==', ph: 'ข้อความสำคัญ' },
  { label: 'H2', title: 'หัวข้อใหญ่', before: '## ', ph: 'หัวข้อ', block: true },
  { label: 'H3', title: 'หัวข้อย่อย', before: '### ', ph: 'หัวข้อย่อย', block: true },
  { label: '• รายการ', before: '- ', ph: 'ข้อที่ 1\n- ข้อที่ 2', block: true },
  { label: '1. เรียงลำดับ', before: '1. ', ph: 'ขั้นที่ 1\n2. ขั้นที่ 2', block: true },
  { label: '▦ ตาราง', before: '| หัวข้อ A | หัวข้อ B |\n|:---:|:---:|\n| ', after: ' | ข้อมูล |\n', ph: 'ข้อมูล', block: true },
  { label: '── เส้นคั่น', before: '---\n', block: true },
  { label: '🖼 รูป', before: '![', after: '](https://...)', ph: 'คำอธิบายรูป' },
]

const MATH_BTNS: Snip[] = [
  { label: 'a/b', title: 'เศษส่วน', before: '$\\frac{', after: '}{b}$', ph: 'a' },
  { label: '2⅓', title: 'จำนวนคละ', before: '$2\\frac{', after: '}{3}$', ph: '1' },
  { label: '√', title: 'รากที่สอง', before: '$\\sqrt{', after: '}$', ph: 'x' },
  { label: 'ⁿ√', title: 'รากที่ n', before: '$\\sqrt[3]{', after: '}$', ph: 'x' },
  { label: 'x²', title: 'ยกกำลัง', before: '$x^{', after: '}$', ph: '2' },
  { label: 'x₁', title: 'ตัวห้อย', before: '$x_{', after: '}$', ph: '1' },
  { label: '×', before: '$\\times$' },
  { label: '÷', before: '$\\div$' },
  { label: '±', before: '$\\pm$' },
  { label: '≤', before: '$\\le$' },
  { label: '≥', before: '$\\ge$' },
  { label: '≠', before: '$\\ne$' },
  { label: '≈', before: '$\\approx$' },
  { label: 'π', before: '$\\pi$' },
  { label: '°', title: 'องศา', before: '$^\\circ$' },
  { label: '∞', before: '$\\infty$' },
  { label: '∠', title: 'มุม', before: '$\\angle$' },
  { label: '△', title: 'สามเหลี่ยม', before: '$\\triangle$' },
  { label: '⊥', title: 'ตั้งฉาก', before: '$\\perp$' },
  { label: '∥', title: 'ขนาน', before: '$\\parallel$' },
  { label: '∴', title: 'ดังนั้น', before: '$\\therefore$' },
  { label: '→', before: '$\\rightarrow$' },
  { label: '|x|', title: 'ค่าสัมบูรณ์', before: '$|', after: '|$', ph: 'x' },
  { label: '$$ สูตรเด่น', title: 'สูตรบรรทัดกลางจอ (หลายบรรทัดได้)', before: '$$\n', after: '\n$$\n', ph: 'x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}', block: true },
]

const TEMPLATE = `## 📚 สรุปเรื่อง ...

:::formula สูตรสำคัญ
$a + b = c$
:::

:::tip ทริก / เทคนิค
- ข้อที่ 1
- ข้อที่ 2
:::

:::warn ข้อควรระวัง
จุดที่เด็กมักพลาด
:::

:::example ตัวอย่าง
**โจทย์:** ...

**วิธีทำ:** ...
:::
`

export default function KnowledgeModal({ open, onClose, title, text, isAdmin, onSave, onLoadHistory }: Props) {
  const [draft, setDraft] = useState(text)
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [versions, setVersions] = useState<KnowledgeVersion[]>([])
  const [histLoading, setHistLoading] = useState(false)
  const [histError, setHistError] = useState('')
  const [previewId, setPreviewId] = useState<number | string | null>(null)

  const dirty = isAdmin && draft !== text

  // เปิด popup ทุกครั้ง: โหลดข้อความล่าสุด, แอดมินที่ยังไม่มีเนื้อหาให้เข้าโหมดแก้ไขเลย
  useEffect(() => {
    if (!open) return
    setDraft(text)
    setMsg(null)
    setShowHistory(false)
    setPreviewId(null)
    setMode(isAdmin && !text.trim() ? 'edit' : 'view')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const requestClose = () => {
    if (dirty && !window.confirm('มีการแก้ไขที่ยังไม่ได้บันทึก ปิดโดยไม่บันทึกใช่ไหม?')) return
    onClose()
  }

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dirty])

  if (!open) return null

  const insert = (s: Snip) => {
    const ta = taRef.current
    if (!ta) return
    const start = ta.selectionStart
    const end = ta.selectionEnd
    const sel = draft.slice(start, end) || s.ph || ''
    let before = s.before
    let after = s.after || ''
    if (s.block) {
      if (start > 0 && draft[start - 1] !== '\n') before = '\n' + before
      if (!after.endsWith('\n')) after += '\n'
    }
    const next = draft.slice(0, start) + before + sel + after + draft.slice(end)
    setDraft(next)
    requestAnimationFrame(() => {
      ta.focus()
      const a = start + before.length
      ta.setSelectionRange(a, a + sel.length)
    })
  }

  const insertTemplate = () => {
    if (draft.trim() && !window.confirm('แทรกเทมเพลตต่อท้ายเนื้อหาเดิมใช่ไหม?')) return
    setDraft((d) => (d.trim() ? d.replace(/\s+$/, '') + '\n\n' : '') + TEMPLATE)
  }

  const save = async () => {
    setSaving(true)
    setMsg(null)
    try {
      const warning = await onSave(draft)
      setMsg(warning ? { ok: false, text: `✅ บันทึกเนื้อหาแล้ว แต่ ⚠️ ${warning}` } : { ok: true, text: '✅ บันทึกแล้ว เด็กจะเห็นเนื้อหานี้ทันที (เก็บเป็นเวอร์ชันในประวัติแล้ว)' })
    } catch (e: any) {
      setMsg({ ok: false, text: `❌ บันทึกไม่สำเร็จ: ${e?.message || 'ไม่ทราบสาเหตุ'}` })
    } finally {
      setSaving(false)
    }
  }

  const openHistory = async () => {
    setShowHistory(true)
    setPreviewId(null)
    setHistError('')
    if (!onLoadHistory) return
    setHistLoading(true)
    try {
      setVersions(await onLoadHistory())
    } catch (e: any) {
      setHistError(e?.message || 'โหลดประวัติไม่สำเร็จ')
    } finally {
      setHistLoading(false)
    }
  }

  const restore = (v: KnowledgeVersion) => {
    setDraft(v.knowledge_text)
    setShowHistory(false)
    setMode('edit')
    setMsg({ ok: true, text: '↩️ กู้คืนเป็นฉบับร่างแล้ว ตรวจดูแล้วกด 💾 บันทึก เพื่อใช้จริง' })
  }

  const fmtWhen = (iso: string) => new Date(iso).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })
  const plain = (s: string) => s.replace(/[#*=`>|:$\\{}[\]!_-]+/g, ' ').replace(/\s+/g, ' ').trim()

  const editing = isAdmin && mode === 'edit'
  const btn = 'px-2 py-1 rounded-lg border border-gray-200 bg-white hover:bg-indigo-50 hover:border-indigo-300 text-xs font-extrabold text-gray-700 cursor-pointer transition'

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-3 md:p-6" onClick={requestClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`bg-white rounded-3xl shadow-2xl border border-amber-100 w-full flex flex-col max-h-[92vh] ${editing ? 'max-w-5xl' : 'max-w-2xl'}`}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 md:px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-3xl">📚</span>
            <div className="min-w-0">
              <h3 className="font-black text-gray-800 text-base md:text-lg">ความรู้สำหรับเรื่องนี้</h3>
              {title && <p className="text-xs text-gray-500 truncate">{title}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isAdmin && (
              <div className="flex rounded-xl overflow-hidden border border-indigo-200 text-xs font-extrabold">
                <button onClick={() => { setMode('view'); setShowHistory(false) }} className={`px-3 py-1.5 cursor-pointer ${mode === 'view' && !showHistory ? 'bg-indigo-600 text-white' : 'bg-white text-indigo-700 hover:bg-indigo-50'}`}>
                  👀 มุมมองเด็ก
                </button>
                <button onClick={() => { setMode('edit'); setShowHistory(false) }} className={`px-3 py-1.5 cursor-pointer ${mode === 'edit' && !showHistory ? 'bg-indigo-600 text-white' : 'bg-white text-indigo-700 hover:bg-indigo-50'}`}>
                  ✏️ แก้ไข
                </button>
              </div>
            )}
            {isAdmin && onLoadHistory && (
              <button onClick={openHistory} className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold cursor-pointer ${showHistory ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-amber-700 border-amber-200 hover:bg-amber-50'}`}>
                🕘 ประวัติ
              </button>
            )}
            <button onClick={requestClose} className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 font-black cursor-pointer" aria-label="ปิด">
              ✕
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 md:px-6 py-5">
          {showHistory ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-gray-500">ทุกครั้งที่บันทึกจะเก็บเป็นเวอร์ชัน ลบประวัติจากหน้านี้ไม่ได้ กด "กู้คืน" เพื่อนำกลับมาเป็นฉบับร่าง แล้วค่อยกด 💾 บันทึก</p>
              {histLoading && <p className="text-center text-gray-400 font-bold py-8">กำลังโหลดประวัติ...</p>}
              {histError && <p className="text-sm font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">❌ {histError}</p>}
              {!histLoading && !histError && versions.length === 0 && <p className="text-center text-gray-400 font-bold py-8">ยังไม่มีประวัติ (จะเริ่มเก็บตั้งแต่การบันทึกครั้งถัดไป)</p>}
              {versions.map((v, idx) => {
                const isCurrent = v.knowledge_text === text
                return (
                  <div key={v.id} className={`rounded-2xl border px-4 py-3 space-y-2 ${isCurrent ? 'border-emerald-300 bg-emerald-50/50' : 'border-gray-200 bg-white'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-gray-700">
                        <span>{fmtWhen(v.saved_at)}</span>
                        {v.saved_by_name && <span className="text-gray-400">โดย {v.saved_by_name}</span>}
                        {v.note && <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">{v.note}</span>}
                        {isCurrent && <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">ฉบับปัจจุบัน</span>}
                        <span className="font-semibold text-gray-400">{v.knowledge_text.length.toLocaleString()} ตัวอักษร</span>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => setPreviewId(previewId === v.id ? null : v.id)} className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-xs font-extrabold text-gray-700 cursor-pointer">{previewId === v.id ? 'ซ่อน' : '👁 ดู'}</button>
                        {!isCurrent && <button onClick={() => restore(v)} className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-extrabold text-white cursor-pointer">↩️ กู้คืน</button>}
                      </div>
                    </div>
                    {previewId === v.id ? (
                      <div className="max-h-72 overflow-y-auto p-3 rounded-xl border border-dashed border-amber-200 bg-amber-50/20">
                        {v.knowledge_text.trim() ? <KnowledgeContent text={v.knowledge_text} /> : <p className="text-gray-300 font-bold text-center">(ว่างเปล่า)</p>}
                      </div>
                    ) : (
                      <p className="text-xs font-semibold text-gray-400 truncate">{plain(v.knowledge_text).slice(0, 120) || '(ว่างเปล่า)'}</p>
                    )}
                  </div>
                )
              })}
            </div>
          ) : !editing ? (
            (isAdmin ? draft : text).trim() ? (
              <KnowledgeContent text={isAdmin ? draft : text} />
            ) : (
              <p className="text-center text-gray-400 font-bold py-10">ครูยังไม่ได้เพิ่มความรู้สำหรับเรื่องนี้</p>
            )
          ) : (
            <div className="space-y-3">
              {/* แถบเครื่องมือ */}
              <div className="space-y-2 bg-gray-50 border border-gray-200 rounded-2xl p-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-black text-gray-400 w-16">กล่องเน้น</span>
                  {CALLOUT_BTNS.map((b) => (
                    <button key={b.label} type="button" onClick={() => insert(b)} className={btn}>
                      {b.label}
                    </button>
                  ))}
                  <button type="button" onClick={insertTemplate} className="px-2 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-extrabold text-amber-800 cursor-pointer">
                    📋 เทมเพลต
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-black text-gray-400 w-16">จัดหน้า</span>
                  {FORMAT_BTNS.map((b) => (
                    <button key={b.label} type="button" title={b.title} onClick={() => insert(b)} className={btn}>
                      {b.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-black text-gray-400 w-16">สัญลักษณ์คณิต</span>
                  {MATH_BTNS.map((b) => (
                    <button key={b.label} type="button" title={b.title} onClick={() => insert(b)} className={`${btn} font-serif text-sm`}>
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-extrabold text-gray-500 mb-1">✏️ พิมพ์ที่นี่</div>
                  <textarea
                    ref={taRef}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    spellCheck={false}
                    placeholder={'พิมพ์สรุป/ทริก/เทคนิคของเรื่องนี้\nกดปุ่มด้านบนเพื่อแทรกสูตร กล่องเน้น ตาราง ฯลฯ'}
                    className="w-full h-[46vh] md:h-[52vh] p-3 rounded-2xl border-2 border-gray-200 focus:border-indigo-400 outline-none font-mono text-sm leading-relaxed resize-none"
                  />
                </div>
                <div>
                  <div className="text-xs font-extrabold text-gray-500 mb-1">👀 ตัวอย่างที่เด็กจะเห็น</div>
                  <div className="h-[46vh] md:h-[52vh] overflow-y-auto p-4 rounded-2xl border-2 border-dashed border-amber-200 bg-amber-50/20">
                    {draft.trim() ? <KnowledgeContent text={draft} /> : <p className="text-gray-300 font-bold text-center py-10">พรีวิวจะแสดงที่นี่</p>}
                  </div>
                </div>
              </div>

              <details className="text-xs text-gray-600 bg-sky-50/60 border border-sky-100 rounded-2xl px-4 py-3">
                <summary className="font-extrabold text-sky-800 cursor-pointer">📖 วิธีเขียน (กดดู)</summary>
                <div className="mt-2 space-y-1 font-semibold leading-relaxed">
                  <p>
                    <b>สูตรในบรรทัด:</b> <code>$\frac{'{1}{2}'} + \frac{'{1}{3}'}$</code> &nbsp; <b>สูตรกลางจอ:</b> <code>$$ ... $$</code> (ขึ้นหลายบรรทัดได้)
                  </p>
                  <p>
                    <b>ตัวหนา</b> <code>**ข้อความ**</code> • <i>ตัวเอียง</i> <code>*ข้อความ*</code> • ไฮไลต์ <code>==ข้อความ==</code> • หัวข้อ <code># / ## / ###</code> • เส้นคั่น <code>---</code>
                  </p>
                  <p>
                    <b>กล่องเน้น:</b> <code>:::tip ชื่อ</code> ... <code>:::</code> (ชนิด: tip, formula, warn, example, note, key)
                  </p>
                  <p>
                    <b>ตาราง:</b> <code>| หัว A | หัว B |</code> แล้วบรรทัดถัดไป <code>|---|---|</code> • <b>รูป:</b> <code>![คำอธิบาย](https://ลิงก์รูป)</code>
                  </p>
                  <p>
                    <b>เครื่องหมายดอลลาร์จริง ๆ</b> เช่นราคา ให้พิมพ์ <code>\$</code> เพื่อไม่ให้ถูกมองเป็นสูตร
                  </p>
                </div>
              </details>
            </div>
          )}
        </div>

        {/* Footer */}
        {editing && !showHistory && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 md:px-6 py-3 border-t border-gray-100 bg-gray-50/60 rounded-b-3xl">
            <div className="text-xs font-bold">
              {msg ? <span className={msg.ok ? 'text-emerald-600' : 'text-rose-600'}>{msg.text}</span> : dirty ? <span className="text-amber-600">● มีการแก้ไขที่ยังไม่ได้บันทึก</span> : <span className="text-gray-400">🛠 โหมดแอดมิน • บันทึกแล้วเด็กทุกคนในชุดนี้เห็นทันที</span>}
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setDraft(text); setMsg(null) }} disabled={!dirty || saving} className="px-4 py-2 rounded-xl bg-white border border-gray-200 text-gray-600 text-xs font-extrabold disabled:opacity-40 cursor-pointer">
                ยกเลิกการแก้ไข
              </button>
              <button onClick={save} disabled={!dirty || saving} className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold disabled:opacity-40 cursor-pointer">
                {saving ? 'กำลังบันทึก...' : '💾 บันทึก'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
