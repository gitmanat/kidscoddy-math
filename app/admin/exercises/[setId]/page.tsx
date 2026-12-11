'use client'

import { useEffect, useRef, useState, use, Suspense } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import 'katex/dist/katex.min.css'
import { InlineMath } from 'react-katex'
import AssignDateField, { toLocalDateStr } from '@/components/AssignDateField'
import {
  circled,
  isMultiChoice,
  parseChoices,
  normalizeMulti,
  toMultiString,
  formatMultiAnswer,
  validateChoiceInput,
  DEFAULT_CHOICE_COUNT,
  MAX_CHOICES,
  MIN_CHOICES,
} from '@/lib/multiChoice'

// วันของชุดโจทย์ = target_date (ถ้าไม่มีใช้วันที่สร้างตามเวลาเครื่อง)
const getSetDay = (set: any): string => {
  if (set?.target_date) return String(set.target_date).slice(0, 10)
  if (set?.created_at) return toLocalDateStr(new Date(set.created_at))
  return ''
}

// =====================================================================
// 📥 นำเข้าข้อสอบจาก JSON
// รูปแบบ: [ { "question_text": "...", "correct_answer": "...", "solution_text": "..." } ]
// - ไม่บังคับ: image_url, order_num (ถ้าไม่ใส่ จะเรียงต่อท้ายข้อที่มีอยู่ในชุดอัตโนมัติ)
// - รองรับชื่อสั้น: question / answer / solution และรูปแบบ { "problems": [...] } หรือ Object เดี่ยว
// =====================================================================
type ImportRow = {
  order_num: number
  question_text: string
  correct_answer: string
  solution_text: string
  image_url: string | null
  answer_type: 'text' | 'multi_choice'
  choices: string[]
}

const SAMPLE_JSON = JSON.stringify(
  [
    {
      question_text: 'จงหาค่าของ $(-8) + 13$',
      correct_answer: '5',
      solution_text: '1. ลบค่าสัมบูรณ์กัน $13 - 8 = 5$\n2. ตอบตามเครื่องหมายของตัวที่มากกว่า ได้ $5$',
    },
    {
      question_text: 'จงหาค่าของ $(-6) \\times (-7)$',
      correct_answer: '42',
      solution_text: 'เครื่องหมายเหมือนกัน ผลคูณเป็นบวก $6 \\times 7 = 42$',
    },
    {
      question_text: 'ข้อใดเป็นจำนวนเฉพาะ (เลือกได้มากกว่า 1 ข้อ)',
      answer_type: 'multi_choice',
      choices: ['$2$', '$9$', '$11$', '$15$'],
      correct_answer: '1,3',
      solution_text: '2 และ 11 มีตัวประกอบแค่ 1 กับตัวมันเอง',
    },
  ],
  null,
  2
)

// 🤖 พรอมต์สำหรับให้ AI (ChatGPT / Claude / Gemini) แปลงข้อสอบเป็น JSON ให้พร้อมนำเข้า
const AI_PROMPT = [
  'คุณคือผู้ช่วยแปลงข้อสอบให้เป็นไฟล์ JSON สำหรับระบบแบบฝึกหัดออนไลน์ (คณิตศาสตร์ / วิทยาศาสตร์ / วิชาอื่นๆ)',
  'งานของคุณ: แปลงข้อสอบที่ฉันให้ (ข้อความ รูป หรือไฟล์แนบ) เป็น JSON Array ตามรูปแบบด้านล่าง',
  'ตอบกลับเป็น JSON ล้วนๆ ในบล็อกโค้ดเดียว ห้ามมีคำอธิบายหรือข้อความอื่นปน',
  '',
  '== ชนิดของข้อสอบ (เลือกให้ตรงกับแต่ละข้อ ผสมกันในชุดเดียวได้) ==',
  '',
  '1) แบบพิมพ์คำตอบ (ค่าเริ่มต้น) ใช้กับข้อที่ตอบเป็นตัวเลข เศษส่วน หรือสมการ',
  '{ "question_text": "...", "correct_answer": "5", "solution_text": "..." }',
  '',
  '2) แบบตัวเลือก เลือกได้หลายข้อ (เหมือนข้อสอบ TEDET) ใช้กับข้อที่มีตัวเลือก ①②③④',
  '{ "question_text": "...", "answer_type": "multi_choice", "choices": ["...", "...", "...", "..."], "correct_answer": "1,3", "solution_text": "..." }',
  '',
  '== กฎสำคัญ ==',
  '- choices มี 2-6 ข้อ (ส่วนใหญ่ 4 ข้อ) ใส่เฉพาะเนื้อหาของตัวเลือก ห้ามใส่ ① ② 1) หรือ ก. นำหน้า เพราะระบบใส่เลขให้เอง',
  '- correct_answer ของแบบตัวเลือก = เลขลำดับข้อที่ถูก คั่นด้วยจุลภาค เช่น "1,3" (ถูกข้อเดียวใส่ "2" / ถูกทั้งหมดใส่ "1,2,3,4")',
  '- ถ้าโจทย์ระบุว่าตอบถูกได้มากกว่า 1 ข้อ หรือให้เลือกทุกข้อที่ถูก ให้ใช้แบบตัวเลือกเสมอ นักเรียนต้องเลือกให้ครบจึงได้คะแนน',
  '- ถ้าโจทย์ไม่ได้ให้ตัวเลือกมา และตอบเป็นค่าเดียว ให้ใช้แบบพิมพ์คำตอบ โดย correct_answer ใส่เฉพาะคำตอบสุดท้ายแบบสั้น เช่น 5 หรือ 3/4 หรือ x=5',
  '- ข้อที่มีรูปภาพ: เขียนโจทย์ให้อ่านรู้เรื่องโดยไม่ต้องเห็นรูป หรืออ้างอิงเช่น "(ดูรูปที่ 1)" และไม่ต้องใส่ image_url เพราะฉันจะเลือกรูปจากเครื่องตอนนำเข้า (ฉันจะตั้งชื่อไฟล์รูปเป็นเลขลำดับข้อ เช่น 3.png)',
  '- สมการใช้ LaTeX คร่อมด้วย $...$ เช่น $\\\\frac{1}{2}$ และใน JSON ต้องเขียน backslash สองตัวเสมอ (\\\\frac, \\\\times, \\\\sqrt) การขึ้นบรรทัดใหม่ใช้ \\n',
  '- solution_text = วิธีทำ/เฉลยแบบกระชับ (ไม่บังคับ แต่ช่วยใส่ให้ถ้าทำได้) ใช้ \\n แยกบรรทัด',
  '- ถ้าข้อสอบไม่มีเฉลยให้: คิดเฉลยเอง และใส่ solution_text ขึ้นต้นด้วย "⚠️ ตรวจเฉลยอีกครั้ง:" เพื่อให้ฉันตรวจ',
  '- ไม่ต้องใส่ order_num (ระบบเรียงลำดับให้เอง) และเรียงข้อตามลำดับในข้อสอบ',
  '- คงภาษาเดิมของข้อสอบไว้ ห้ามแปลหรือเปลี่ยนความหมาย',
  '',
  '== ตัวอย่างผลลัพธ์ที่ถูกต้อง ==',
  SAMPLE_JSON,
  '',
  '== ข้อสอบของฉัน (วางข้อความ หรือแนบรูป/ไฟล์ต่อจากบรรทัดนี้) ==',
].join('\n')

// ตัดรั้วโค้ด ```json ... ``` และข้อความที่ AI พูดนำ/ปิดท้ายออก เหลือเฉพาะ JSON
const stripFences = (text: string) => {
  const x = text.trim().replace(/^```[a-zA-Z]*\s*/, '').replace(/\s*```$/, '')
  const a = x.search(/[\[{]/)
  const b = Math.max(x.lastIndexOf(']'), x.lastIndexOf('}'))
  return a >= 0 && b > a ? x.slice(a, b + 1) : x
}

// ตัดเลขนำหน้าที่ AI ชอบใส่ในตัวเลือก เช่น "① ...", "1) ...", "(2) ..." (ไม่แตะตัวเลขที่เป็นเนื้อหา เช่น "2 และ 3")
const stripChoiceLabel = (c: string) =>
  c.replace(/^\s*(?:[①②③④⑤⑥]|\(?[1-6][.)]\)?(?=\s))\s*/, '').trim()

// อักขระแท็บ/backspace/formfeed/CR ที่โผล่มาเพราะเขียน \times \frac \beta \right ใน JSON แบบ backslash เดียว
const CONTROL_CHARS = /[\u0008\u0009\u000C\u000D]/

// ---------------------------------------------------------------------
// 🖼️ รูปประกอบโจทย์จากเครื่อง (ตอนนำเข้า JSON)
// ---------------------------------------------------------------------
const IMAGE_BUCKET = 'exercise-images'
const MAX_IMAGE_MB = 8
// image_url ที่เป็นลิงก์เต็ม (เก็บตามเดิม) ต่างจากชื่อไฟล์ เช่น "q3.png" (ต้องเลือกไฟล์จากเครื่องมาแนบ)
const isRemoteImage = (u: string | null | undefined) => !!u && /^(https?:)?\/\/|^data:/i.test(u)
const baseName = (p: string) => (p.split(/[\\/]/).pop() || '').toLowerCase()
const stripExt = (n: string) => n.replace(/\.[^.]+$/, '')
const firstNumber = (n: string) => {
  const m = stripExt(n).match(/\d+/)
  return m ? Number(m[0]) : null
}
const validateImageFile = (f: File) =>
  !f.type.startsWith('image/') ? `${f.name}: ไม่ใช่ไฟล์รูปภาพ` : f.size > MAX_IMAGE_MB * 1024 * 1024 ? `${f.name}: ไฟล์ใหญ่เกิน ${MAX_IMAGE_MB} MB` : ''

// จับคู่ไฟล์รูปกับข้อ: ① ชื่อไฟล์ตรงกับ image_url ใน JSON ② เลขในชื่อไฟล์ = ลำดับข้อในไฟล์ JSON (ข้อแรก = 1)
function matchImagesToRows(files: File[], rows: ImportRow[]) {
  const assigned: Record<number, File> = {}
  const unmatched: string[] = []
  files.forEach((f) => {
    const fn = f.name.toLowerCase()
    let idx = rows.findIndex(
      (r) => r.image_url && !isRemoteImage(r.image_url) && (baseName(r.image_url) === fn || stripExt(baseName(r.image_url)) === stripExt(fn))
    )
    if (idx < 0) {
      const n = firstNumber(f.name)
      if (n !== null && n >= 1 && n <= rows.length) idx = n - 1
    }
    if (idx >= 0 && !assigned[idx]) assigned[idx] = f
    else unmatched.push(f.name)
  })
  return { assigned, unmatched }
}

function parseProblemsJson(input: string, startOrder: number) {
  const result = { rows: [] as ImportRow[], errors: [] as string[], warnings: [] as string[], fatal: '' }
  if (!input.trim()) return result

  let data: any
  try {
    data = JSON.parse(stripFences(input))
  } catch (e: any) {
    result.fatal = `รูปแบบ JSON ไม่ถูกต้อง: ${e.message}`
    return result
  }

  if (data && !Array.isArray(data) && Array.isArray(data.problems)) data = data.problems
  if (!Array.isArray(data)) {
    if (typeof data === 'object' && data !== null) data = [data]
    else {
      result.fatal = 'ข้อมูล JSON ต้องอยู่ในรูป Array [...] หรือ Object ที่ถูกต้อง'
      return result
    }
  }

  let nextOrder = startOrder
  data.forEach((item: any, i: number) => {
    const no = i + 1
    const question = String(item?.question_text ?? item?.question ?? '').trim()
    const rawChoices = item?.choices ?? item?.options
    const choices: string[] = Array.isArray(rawChoices) ? rawChoices.map((c: any) => stripChoiceLabel(String(c ?? ''))) : []
    const isMulti = item?.answer_type === 'multi_choice' || choices.length > 0
    const rawAnswer = item?.correct_answer ?? item?.answer ?? ''
    // multi_choice: เก็บเป็น "1,3" (รับได้ทั้ง "1,3" / "①③" / [1,3])
    const answer = isMulti ? toMultiString(normalizeMulti(rawAnswer)) : String(rawAnswer).trim()
    const solution = String(item?.solution_text ?? item?.solution ?? '').trim()
    const image = String(item?.image_url ?? '').trim()

    if (!question) result.errors.push(`ข้อที่ ${no}: ไม่มี question_text`)
    if (isMulti) {
      const msg = validateChoiceInput(choices, normalizeMulti(rawAnswer))
      if (msg) result.errors.push(`ข้อที่ ${no}: ${msg}`)
    } else if (!answer) {
      result.errors.push(`ข้อที่ ${no}: ไม่มี correct_answer`)
    }
    if (CONTROL_CHARS.test(question + answer + solution + choices.join(''))) {
      result.warnings.push(
        `ข้อที่ ${no}: พบอักขระแท็บ/ขึ้นบรรทัดแปลกๆ น่าจะมาจาก \\times \\frac ที่เขียน backslash ตัวเดียว (ใน JSON ต้องเขียนเป็น \\\\times)`
      )
    }

    result.rows.push({
      order_num: typeof item?.order_num === 'number' ? item.order_num : nextOrder++,
      question_text: question,
      correct_answer: answer,
      solution_text: solution,
      image_url: image || null,
      answer_type: isMulti ? 'multi_choice' : 'text',
      choices: isMulti ? choices : [],
    })
  })

  return result
}

// แก้ backslash ที่ไม่ใช่ escape ของ JSON (เช่น \times \frac \div) ให้เป็น \\times \\frac \\div
// (คง \\ \" \/ \n \uXXXX ไว้ตามเดิม)
const fixLatexBackslashes = (input: string) =>
  input.replace(/\\(\\|"|\/|n|u[0-9a-fA-F]{4})|\\/g, (m, valid) => (valid ? m : '\\\\'))

// ฟังก์ชันช่วยเรนเดอร์ข้อความผสม LaTeX และขึ้นบรรทัดใหม่ให้แม่นยำ 100% (ล้างอักขระขยะอัตโนมัติ)
function RenderMathText({ text }: { text: string }) {
  if (!text) return null

  const cleanText = text
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\\n/g, '\n')

  return (
    <div className="space-y-1.5 leading-relaxed">
      {cleanText.split('\n').map((line, lineIdx) => {
        const parts = line.split(/(\$[^$]+\$)/g)

        return (
          <div key={lineIdx} className="min-h-[1.25rem]">
            {parts.map((part, pIdx) => {
              if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
                const mathContent = part.slice(1, -1).trim()
                return <InlineMath key={pIdx} math={mathContent} />
              }
              return <span key={pIdx}>{part}</span>
            })}
          </div>
        )
      })}
    </div>
  )
}

// 🔀 แท็บเลือกชนิดข้อสอบ: พิมพ์คำตอบ (แบบเดิม) / ตัวเลือกหลายข้อ (TEDET)
function AnswerTypeTabs({ value, onChange }: { value: 'text' | 'multi_choice'; onChange: (v: 'text' | 'multi_choice') => void }) {
  const tabs: { key: 'text' | 'multi_choice'; icon: string; title: string; sub: string }[] = [
    { key: 'text', icon: '✏️', title: 'พิมพ์คำตอบ', sub: 'แบบเดิม (ตัวเลข / เศษส่วน / สมการ)' },
    { key: 'multi_choice', icon: '☑️', title: 'ตัวเลือก 1-4 (เลือกได้หลายข้อ)', sub: 'แบบข้อสอบ TEDET' },
  ]
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 bg-gray-100 rounded-2xl">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          onClick={() => onChange(t.key)}
          className={`text-left px-4 py-2.5 rounded-xl transition cursor-pointer ${
            value === t.key ? 'bg-white shadow-md ring-2 ring-purple-400' : 'hover:bg-white/60'
          }`}
        >
          <span className="block text-sm font-extrabold text-gray-800">
            {t.icon} {t.title}
          </span>
          <span className="block text-[11px] font-semibold text-gray-500">{t.sub}</span>
        </button>
      ))}
    </div>
  )
}

// ☑️ ตัวแก้ไขตัวเลือก: พิมพ์ข้อความแต่ละข้อ + ติ๊กช่อง "ถูก" ได้หลายข้อ (ติ๊กทั้งหมดก็ได้)
function ChoiceEditor({
  choices,
  setChoices,
  correct,
  setCorrect,
}: {
  choices: string[]
  setChoices: (c: string[]) => void
  correct: number[]
  setCorrect: (c: number[]) => void
}) {
  const toggle = (n: number) =>
    setCorrect(correct.includes(n) ? correct.filter((x) => x !== n) : [...correct, n].sort((a, b) => a - b))
  const update = (i: number, v: string) => setChoices(choices.map((c, idx) => (idx === i ? v : c)))
  const remove = (i: number) => {
    setChoices(choices.filter((_, idx) => idx !== i))
    // เลื่อนเลขเฉลยที่อยู่หลังข้อที่ลบ ขึ้นมา 1
    setCorrect(correct.filter((n) => n !== i + 1).map((n) => (n > i + 1 ? n - 1 : n)))
  }

  return (
    <div className="p-4 bg-purple-50/60 rounded-2xl border border-purple-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="font-extrabold text-purple-900">☑️ ตัวเลือกคำตอบ</label>
        <span className="text-[11px] font-bold text-purple-700">
          ติ๊กช่อง “ถูก” ได้หลายข้อ (ติ๊กทั้งหมดก็ได้) — นักเรียนต้องเลือกให้ตรงครบจึงได้คะแนน
        </span>
      </div>

      <div className="space-y-2">
        {choices.map((c, i) => {
          const isRight = correct.includes(i + 1)
          return (
            <div key={i} className={`rounded-xl border p-2.5 space-y-1.5 ${isRight ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-gray-200'}`}>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 shrink-0 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isRight}
                    onChange={() => toggle(i + 1)}
                    className="w-5 h-5 accent-emerald-600 cursor-pointer"
                  />
                  <span className={`text-[11px] font-extrabold ${isRight ? 'text-emerald-700' : 'text-gray-400'}`}>ถูก</span>
                </label>
                <span className="text-lg font-black text-purple-700 shrink-0 w-6 text-center">{circled(i + 1)}</span>
                <input
                  type="text"
                  value={c}
                  onChange={(e) => update(i, e.target.value)}
                  placeholder={`ข้อความตัวเลือก ${circled(i + 1)} (ใช้ $...$ สำหรับสมการได้)`}
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-gray-200 text-sm font-semibold focus:ring-2 focus:ring-purple-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => remove(i)}
                  disabled={choices.length <= MIN_CHOICES}
                  title="ลบตัวเลือกนี้"
                  className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 disabled:opacity-30 disabled:cursor-not-allowed text-rose-600 rounded-lg text-xs font-bold cursor-pointer"
                >
                  🗑️
                </button>
              </div>
              {c.includes('$') && (
                <div className="pl-[4.5rem] text-sm text-gray-700">
                  <RenderMathText text={c} />
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => choices.length < MAX_CHOICES && setChoices([...choices, ''])}
          disabled={choices.length >= MAX_CHOICES}
          className="px-3.5 py-2 bg-white hover:bg-purple-100 disabled:opacity-40 disabled:cursor-not-allowed border border-purple-300 text-purple-700 font-extrabold rounded-xl text-xs cursor-pointer"
        >
          + เพิ่มตัวเลือก ({choices.length}/{MAX_CHOICES})
        </button>
        <span className="text-xs font-extrabold text-emerald-700">
          ✅ เฉลย: {correct.length > 0 ? correct.map(circled).join(' ') : 'ยังไม่ได้ติ๊ก'}
        </span>
      </div>
    </div>
  )
}

// แสดงตัวเลือกในรายการข้อสอบ (ข้อที่ถูกขึ้นสีเขียว)
function ChoiceList({ choices, correct }: { choices: string[]; correct: number[] }) {
  return (
    <div className="space-y-1.5 mt-2">
      {choices.map((c, i) => {
        const isRight = correct.includes(i + 1)
        return (
          <div
            key={i}
            className={`flex items-start gap-2 px-3 py-2 rounded-xl border text-sm font-semibold ${
              isRight ? 'bg-emerald-50 border-emerald-300 text-emerald-900' : 'bg-white border-gray-200 text-gray-700'
            }`}
          >
            <span className="font-black text-purple-700 shrink-0">{circled(i + 1)}</span>
            <div className="flex-1 min-w-0">
              <RenderMathText text={c} />
            </div>
            {isRight && <span className="text-emerald-600 font-black shrink-0">✓</span>}
          </div>
        )
      })}
    </div>
  )
}

function AdminProblemContent({ params }: { params: Promise<{ setId: string }> }) {
  const resolvedParams = use(params)
  const setId = resolvedParams.setId
  const router = useRouter()

  const [adminUser, setAdminUser] = useState<any>(null)
  const [problemSet, setProblemSet] = useState<any>(null)
  const [problems, setProblems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  // State สำหรับฟอร์มเพิ่มโจทย์ทีละข้อ
  const [questionText, setQuestionText] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [uploadingImg, setUploadingImg] = useState(false)
  const [correctAnswer, setCorrectAnswer] = useState('')
  // ☑️ ข้อสอบแบบตัวเลือก (เลือกได้หลายข้อ)
  const [answerType, setAnswerType] = useState<'text' | 'multi_choice'>('text')
  const [choices, setChoices] = useState<string[]>(Array(DEFAULT_CHOICE_COUNT).fill(''))
  const [correctSet, setCorrectSet] = useState<number[]>([])
  const [solutionText, setSolutionText] = useState('')
  const [orderNum, setOrderNum] = useState(1)
  const [isAdding, setIsAdding] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  // 📥 State สำหรับนำเข้าข้อสอบจาก JSON
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [jsonInput, setJsonInput] = useState('')
  const [importMsg, setImportMsg] = useState('')
  const [importing, setImporting] = useState(false)
  const [showAiPrompt, setShowAiPrompt] = useState(false)
  const [promptCopied, setPromptCopied] = useState(false)
  // 🖼️ รูปประกอบโจทย์ที่เลือกจากเครื่อง (key = ลำดับข้อในไฟล์ JSON เริ่มที่ 0) — อัปโหลดจริงตอนกดนำเข้า
  const [localImages, setLocalImages] = useState<Record<number, { file: File; url: string }>>({})
  const [showAllPreview, setShowAllPreview] = useState(false)
  const [imagePool, setImagePool] = useState<File[]>([]) // รูปที่เลือกไว้ก่อนโหลด JSON — จะจับคู่ให้เองเมื่อมีข้อสอบ
  const localImagesRef = useRef(localImages)
  localImagesRef.current = localImages
  useEffect(() => () => Object.values(localImagesRef.current).forEach((x) => URL.revokeObjectURL(x.url)), [])

  // 📅 State สำหรับ "วันของการบ้าน" ของชุดนี้
  const [setDate, setSetDate] = useState('')
  const [savingDate, setSavingDate] = useState(false)
  const [dateMsg, setDateMsg] = useState('')

  // ✏️ State สำหรับแก้ "ชื่อชุด" และ "คำอธิบายย่อย" ของชุดนี้
  const [setTitleInput, setSetTitleInput] = useState('')
  const [setDescInput, setSetDescInput] = useState('')
  const [savingInfo, setSavingInfo] = useState(false)
  const [infoMsg, setInfoMsg] = useState('')

  // State สำหรับฟอร์มแก้ไขโจทย์เดิม
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editOrderNum, setEditOrderNum] = useState(1)
  const [editQuestionText, setEditQuestionText] = useState('')
  const [editImageUrl, setEditImageUrl] = useState('')
  const [editCorrectAnswer, setEditCorrectAnswer] = useState('')
  const [editAnswerType, setEditAnswerType] = useState<'text' | 'multi_choice'>('text')
  const [editChoices, setEditChoices] = useState<string[]>(Array(DEFAULT_CHOICE_COUNT).fill(''))
  const [editCorrectSet, setEditCorrectSet] = useState<number[]>([])
  const [editSolutionText, setEditSolutionText] = useState('')
  const [isUpdating, setIsUpdating] = useState(false)

  useEffect(() => {
    const storedUser = localStorage.getItem('kidscoddy_user')
    if (!storedUser) {
      router.push('/login')
      return
    }
    const user = JSON.parse(storedUser)
    if (user.role !== 'admin') {
      router.push('/dashboard')
      return
    }
    setAdminUser(user)
    fetchSetAndProblems()
  }, [setId, router])

  // ตั้งค่าช่องวันที่ครั้งแรกที่โหลดชุดโจทย์ (ผูกกับ id จึงไม่ถูกรีเซ็ตตอนเพิ่ม/แก้โจทย์แล้วโหลดซ้ำ)
  useEffect(() => {
    if (problemSet) setSetDate(getSetDay(problemSet))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problemSet?.id])

  // ตั้งค่าช่องชื่อ/คำอธิบายครั้งแรกที่โหลดชุดโจทย์ (ผูกกับ id จึงไม่ถูกรีเซ็ตตอนเพิ่ม/แก้โจทย์แล้วโหลดซ้ำ)
  useEffect(() => {
    if (problemSet) {
      setSetTitleInput(problemSet.title || '')
      setSetDescInput(problemSet.description || '')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problemSet?.id])

  const savedTitle = problemSet?.title || ''
  const savedDesc = problemSet?.description || ''
  const infoDirty = setTitleInput.trim() !== savedTitle || setDescInput.trim() !== savedDesc

  // บันทึกชื่อชุดและคำอธิบายลง problem_sets.title / problem_sets.description
  const handleSaveSetInfo = async () => {
    const title = setTitleInput.trim()
    const description = setDescInput.trim()
    if (!title) {
      setInfoMsg('⚠️ ชื่อชุดแบบฝึกหัดต้องไม่เว้นว่าง')
      return
    }
    setSavingInfo(true)
    setInfoMsg('')
    const { error } = await supabase.from('problem_sets').update({ title, description }).eq('id', setId)
    if (error) {
      setInfoMsg(`❌ บันทึกไม่สำเร็จ: ${error.message}`)
    } else {
      setProblemSet((prev: any) => ({ ...prev, title, description }))
      setSetTitleInput(title)
      setSetDescInput(description)
      setInfoMsg('✅ บันทึกชื่อและคำอธิบายเรียบร้อยแล้ว')
    }
    setSavingInfo(false)
  }

  const handleResetSetInfo = () => {
    setSetTitleInput(savedTitle)
    setSetDescInput(savedDesc)
    setInfoMsg('')
  }

  const savedDate = getSetDay(problemSet)
  const dateDirty = !!setDate && setDate !== savedDate

  // บันทึกวันของการบ้านลง problem_sets.target_date
  const handleSaveSetDate = async () => {
    if (!setDate) return
    setSavingDate(true)
    setDateMsg('')
    const { error } = await supabase.from('problem_sets').update({ target_date: setDate }).eq('id', setId)
    if (error) {
      setDateMsg(`❌ บันทึกวันไม่สำเร็จ: ${error.message} (ถ้ายังไม่มีคอลัมน์ target_date ให้รัน add_target_date.sql ก่อน)`)
    } else {
      setProblemSet((prev: any) => ({ ...prev, target_date: setDate }))
      setDateMsg('✅ บันทึกวันของการบ้านเรียบร้อยแล้ว')
    }
    setSavingDate(false)
  }

  const fetchSetAndProblems = async () => {
    try {
      const { data: setData } = await supabase
        .from('problem_sets')
        .select('*')
        .eq('id', setId)
        .single()
      setProblemSet(setData)

      const { data: probData, error: probErr } = await supabase
        .from('problems')
        .select('*')
        .eq('set_id', setId)
        .order('order_num', { ascending: true })

      if (probErr) throw probErr

      setProblems(probData || [])
      setOrderNum((probData?.length || 0) + 1)
    } catch (err) {
      console.error('Error fetching problems:', err)
    } finally {
      setLoading(false)
    }
  }

  // อัปโหลดรูปภาพ
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, isEdit: boolean = false) => {
    const file = e.target.files?.[0]
    if (!file) return

    setUploadingImg(true)
    setErrorMsg('')
    try {
      const fileExt = file.name.split('.').pop()
      const fileName = `${Math.random().toString(36).substring(2)}_${Date.now()}.${fileExt}`
      const filePath = `${fileName}`

      const { error: uploadError } = await supabase.storage
        .from('exercise-images')
        .upload(filePath, file)

      if (uploadError) throw uploadError

      const { data: publicURLData } = supabase.storage
        .from('exercise-images')
        .getPublicUrl(filePath)

      if (isEdit) {
        setEditImageUrl(publicURLData.publicUrl)
      } else {
        setImageUrl(publicURLData.publicUrl)
      }
    } catch (err: any) {
      alert('อัปโหลดรูปภาพไม่สำเร็จ: ' + err.message)
    } finally {
      setUploadingImg(false)
    }
  }

  // ---------- 🖼️ รูปประกอบโจทย์จากเครื่อง ----------
  const attachImages = (assigned: Record<number, File>) => {
    const next = { ...localImagesRef.current }
    Object.entries(assigned).forEach(([k, f]) => {
      const i = Number(k)
      if (next[i]) URL.revokeObjectURL(next[i].url)
      next[i] = { file: f, url: URL.createObjectURL(f) }
    })
    setLocalImages(next)
  }
  const removeLocalImage = (i: number) => {
    const next = { ...localImagesRef.current }
    if (next[i]) URL.revokeObjectURL(next[i].url)
    delete next[i]
    setLocalImages(next)
  }
  const clearAttached = () => {
    Object.values(localImagesRef.current).forEach((x) => URL.revokeObjectURL(x.url))
    setLocalImages({})
  }
  const clearLocalImages = () => {
    clearAttached()
    setImagePool([])
  }
  // เลือกรูปให้ข้อใดข้อหนึ่ง
  const handleRowImage = (e: React.ChangeEvent<HTMLInputElement>, idx: number) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const err = validateImageFile(f)
    if (err) {
      setImportMsg('⚠️ ' + err)
      return
    }
    attachImages({ [idx]: f })
    setImportMsg('')
  }
  // เลือกหลายไฟล์พร้อมกัน แล้วจับคู่ให้อัตโนมัติ
  const handleBulkImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return
    const rows = parseProblemsJson(jsonInput, getImportStartOrder()).rows
    const bad = files.map(validateImageFile).filter(Boolean)
    const ok = files.filter((f) => !validateImageFile(f))
    if (rows.length === 0) {
      // ยังไม่มี JSON: เก็บรูปรอไว้ก่อน จะจับคู่ให้อัตโนมัติเมื่อโหลด/วาง JSON แล้ว
      setImagePool((p) => [...p, ...ok])
      setImportMsg(`🖼️ เก็บรูปไว้ ${ok.length} ไฟล์ — โหลดหรือวาง JSON แล้วระบบจะจับคู่ให้อัตโนมัติ${bad.length ? ` • ข้าม: ${bad.join(' ; ')}` : ''}`)
      return
    }
    const { assigned, unmatched } = matchImagesToRows(ok, rows)
    attachImages(assigned)
    const parts = [`🖼️ จับคู่รูปได้ ${Object.keys(assigned).length} รูป`]
    if (unmatched.length) parts.push(`จับคู่ไม่ได้ ${unmatched.length} ไฟล์ (${unmatched.slice(0, 5).join(', ')}${unmatched.length > 5 ? '…' : ''}) — กด "เลือกรูป" ที่ข้อนั้นเพื่อแนบเอง`)
    if (bad.length) parts.push(`ข้าม: ${bad.join(' ; ')}`)
    setImportMsg(parts.join(' • '))
  }
  // อัปโหลดรูปขึ้น Storage (ชื่อไฟล์สุ่มเหมือนตอนเพิ่มโจทย์ทีละข้อ)
  const uploadLocalImage = async (file: File): Promise<{ url: string; path: string }> => {
    const ext = (file.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png'
    const path = `${Math.random().toString(36).substring(2)}_${Date.now()}.${ext}`
    const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, file)
    if (error) throw error
    const { data } = supabase.storage.from(IMAGE_BUCKET).getPublicUrl(path)
    return { url: data.publicUrl, path }
  }

  // ลำดับข้อเริ่มต้นของการนำเข้า = ต่อท้ายข้อสุดท้ายที่มีอยู่
  const getImportStartOrder = () => Math.max(0, ...problems.map((p) => Number(p.order_num) || 0)) + 1

  // มีรูปที่เลือกรอไว้ + มีข้อสอบจาก JSON แล้ว → จับคู่ให้อัตโนมัติ
  useEffect(() => {
    if (!isImportOpen || imagePool.length === 0 || !jsonInput.trim()) return
    const rows = parseProblemsJson(jsonInput, getImportStartOrder()).rows
    if (rows.length === 0) return
    const { assigned, unmatched } = matchImagesToRows(imagePool, rows)
    attachImages(assigned)
    setImagePool([])
    setImportMsg(
      `🖼️ จับคู่รูปที่เลือกไว้ได้ ${Object.keys(assigned).length} รูป` +
        (unmatched.length ? ` • จับคู่ไม่ได้ ${unmatched.length} ไฟล์ (${unmatched.slice(0, 5).join(', ')}${unmatched.length > 5 ? '…' : ''}) — กด "เลือกรูป" ที่ข้อนั้นเพื่อแนบเอง` : '')
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jsonInput, isImportOpen, imagePool])

  // อ่านไฟล์ .json ที่อัปโหลด
  const handleJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (event) => {
      setJsonInput((event.target?.result as string) || '')
      clearAttached() // ลำดับข้อเปลี่ยน รูปที่จับคู่ไว้เดิมจึงต้องล้าง (รูปที่เลือกรอไว้ยังอยู่)
      setImportMsg('📁 โหลดไฟล์สำเร็จ! ตรวจสอบตัวอย่างด้านล่าง เลือกรูปประกอบ (ถ้ามี) แล้วกดนำเข้าได้เลย')
    }
    reader.readAsText(file)
    e.target.value = '' // เลือกไฟล์เดิมซ้ำได้
  }

  // 📋 คัดลอกพรอมต์สำหรับ AI
  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AI_PROMPT)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = AI_PROMPT
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    setPromptCopied(true)
    setTimeout(() => setPromptCopied(false), 2000)
  }

  // นำเข้าข้อสอบทั้งชุดในครั้งเดียว (ถ้ามีข้อใดผิดพลาดจะไม่บันทึกเลย)
  const handleImportProblems = async () => {
    setImportMsg('')
    if (!jsonInput.trim()) {
      setImportMsg('⚠️ กรุณาอัปโหลดไฟล์หรือวาง JSON ก่อนนำเข้า')
      return
    }
    const parsed = parseProblemsJson(jsonInput, getImportStartOrder())
    if (parsed.fatal) {
      setImportMsg(`❌ ${parsed.fatal}`)
      return
    }
    if (parsed.errors.length > 0) {
      setImportMsg(`❌ ${parsed.errors[0]} (พบปัญหาทั้งหมด ${parsed.errors.length} จุด)`)
      return
    }
    if (parsed.rows.length === 0) {
      setImportMsg('⚠️ ไม่พบข้อสอบใน JSON')
      return
    }
    if (parsed.warnings.length > 0 && !confirm(`พบคำเตือน ${parsed.warnings.length} จุด (สมการ LaTeX อาจแสดงผลผิด) ต้องการนำเข้าต่อหรือไม่?`)) {
      return
    }

    // JSON ระบุเป็นชื่อไฟล์รูป แต่ยังไม่ได้เลือกไฟล์จากเครื่อง → รูปจะไม่แสดง ถามก่อน
    const missingFiles = parsed.rows.filter((r, i) => !localImages[i] && r.image_url && !isRemoteImage(r.image_url))
    if (
      missingFiles.length > 0 &&
      !confirm(
        `มี ${missingFiles.length} ข้อที่ JSON ระบุชื่อไฟล์รูป (เช่น ${missingFiles[0].image_url}) แต่ยังไม่ได้เลือกไฟล์รูปจากเครื่อง\nต้องการนำเข้าโดยไม่มีรูปในข้อเหล่านั้นหรือไม่?`
      )
    ) {
      return
    }

    setImporting(true)
    const uploadedPaths: string[] = []
    try {
      // 🖼️ อัปโหลดรูปที่เลือกจากเครื่อง (ทีละ 3 ไฟล์) ก่อนบันทึกข้อสอบ
      const finalUrls: (string | null)[] = parsed.rows.map((r) => (isRemoteImage(r.image_url) ? r.image_url : null))
      const jobs = Object.entries(localImages)
        .map(([k, v]) => ({ i: Number(k), file: v.file }))
        .filter((j) => j.i < parsed.rows.length)
      if (jobs.length > 0) {
        const queue = [...jobs]
        let done = 0
        const worker = async () => {
          while (queue.length > 0) {
            const j = queue.shift()!
            const up = await uploadLocalImage(j.file)
            uploadedPaths.push(up.path)
            finalUrls[j.i] = up.url
            done++
            setImportMsg(`⏫ กำลังอัปโหลดรูป ${done}/${jobs.length}...`)
          }
        }
        await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, worker))
      }

      const payload = parsed.rows.map((r, idx) => ({
        set_id: setId,
        order_num: r.order_num,
        question_text: r.question_text,
        image_url: finalUrls[idx],
        answer_type: r.answer_type,
        ...(r.answer_type === 'multi_choice' ? { choices: r.choices } : {}),
        correct_answer: r.correct_answer,
        solution_text: r.solution_text,
      }))
      const { error } = await supabase.from('problems').insert(payload)
      if (error) throw error

      setJsonInput('')
      clearLocalImages()
      setImportMsg(`🎉 นำเข้าข้อสอบสำเร็จ ${payload.length} ข้อ${jobs.length ? ` (แนบรูป ${jobs.length} รูป)` : ''}!`)
      fetchSetAndProblems()
    } catch (err: any) {
      // ถ้าล้มเหลวกลางทาง ลบรูปที่เพิ่งอัปโหลดทิ้ง ไม่ให้ค้างใน Storage
      if (uploadedPaths.length > 0) {
        try {
          await supabase.storage.from(IMAGE_BUCKET).remove(uploadedPaths)
        } catch {
          /* ไม่เป็นไร */
        }
      }
      setImportMsg(`❌ นำเข้าไม่สำเร็จ: ${err.message}`)
    } finally {
      setImporting(false)
    }
  }

  // เพิ่มโจทย์ใหม่
  const handleAddProblem = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg('')

    const isMulti = answerType === 'multi_choice'
    if (!questionText.trim()) {
      setErrorMsg('กรุณากรอกโจทย์คำถาม')
      return
    }
    if (isMulti) {
      const msg = validateChoiceInput(choices, correctSet)
      if (msg) {
        setErrorMsg(msg)
        return
      }
    } else if (!correctAnswer.trim()) {
      setErrorMsg('กรุณากรอกโจทย์คำถามและคำตอบที่ถูกต้อง')
      return
    }

    try {
      const { error } = await supabase.from('problems').insert({
        set_id: setId,
        order_num: orderNum,
        question_text: questionText.trim(),
        image_url: imageUrl.trim() || null,
        answer_type: isMulti ? 'multi_choice' : 'text',
        // ส่ง choices เฉพาะข้อแบบตัวเลือก (ข้อแบบเดิมไม่แตะคอลัมน์นี้ จึงใช้ได้แม้ยังไม่ได้เพิ่มคอลัมน์)
        ...(isMulti ? { choices: choices.map((c) => c.trim()) } : {}),
        correct_answer: isMulti ? toMultiString(correctSet) : correctAnswer.trim(),
        solution_text: solutionText.trim(),
      })

      if (error) {
        alert('เกิดข้อผิดพลาด: ' + error.message)
      } else {
        setQuestionText('')
        setImageUrl('')
        setCorrectAnswer('')
        setChoices(Array(DEFAULT_CHOICE_COUNT).fill(''))
        setCorrectSet([])
        setSolutionText('')
        setIsAdding(false)
        fetchSetAndProblems()
      }
    } catch (err) {
      console.error('Error:', err)
    }
  }

  // เริ่มแก้ไขโจทย์เดิม
  const startEditing = (prob: any) => {
    setEditingId(prob.id)
    setEditOrderNum(prob.order_num)
    setEditQuestionText(prob.question_text || '')
    setEditImageUrl(prob.image_url || '')
    setEditCorrectAnswer(isMultiChoice(prob) ? '' : prob.correct_answer || '')
    if (isMultiChoice(prob)) {
      const existing = parseChoices(prob.choices)
      setEditAnswerType('multi_choice')
      setEditChoices(existing.length > 0 ? existing : Array(DEFAULT_CHOICE_COUNT).fill(''))
      setEditCorrectSet(normalizeMulti(prob.correct_answer))
    } else {
      setEditAnswerType('text')
      setEditChoices(Array(DEFAULT_CHOICE_COUNT).fill(''))
      setEditCorrectSet([])
    }
    setEditSolutionText(prob.solution_text || '')
    setIsAdding(false)
  }

  // บันทึกการแก้ไขโจทย์เดิม
  const handleUpdateProblem = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingId || !editQuestionText.trim()) return
    const isMulti = editAnswerType === 'multi_choice'
    if (isMulti) {
      const msg = validateChoiceInput(editChoices, editCorrectSet)
      if (msg) {
        alert(msg)
        return
      }
    } else if (!editCorrectAnswer.trim()) {
      return
    }
    const wasMulti = isMultiChoice(problems.find((p) => p.id === editingId))

    setIsUpdating(true)
    try {
      const { error } = await supabase
        .from('problems')
        .update({
          order_num: editOrderNum,
          question_text: editQuestionText.trim(),
          image_url: editImageUrl.trim() || null,
          answer_type: isMulti ? 'multi_choice' : 'text',
          // ข้อแบบเดิมที่ไม่เคยเป็นตัวเลือก จะไม่แตะคอลัมน์ choices
          ...(isMulti ? { choices: editChoices.map((c) => c.trim()) } : wasMulti ? { choices: null } : {}),
          correct_answer: isMulti ? toMultiString(editCorrectSet) : editCorrectAnswer.trim(),
          solution_text: editSolutionText.trim(),
        })
        .eq('id', editingId)

      if (error) {
        alert('อัปเดตไม่สำเร็จ: ' + error.message)
      } else {
        setEditingId(null)
        fetchSetAndProblems()
      }
    } catch (err) {
      console.error('Error:', err)
    } finally {
      setIsUpdating(false)
    }
  }

  // ลบโจทย์
  const handleDeleteProblem = async (problemId: string) => {
    if (!confirm('คุณต้องการลบโจทย์ข้อนี้ใช่หรือไม่?')) return

    const { error } = await supabase.from('problems').delete().eq('id', problemId)
    if (error) {
      alert('ลบไม่สำเร็จ: ' + error.message)
    } else {
      if (editingId === problemId) setEditingId(null)
      fetchSetAndProblems()
    }
  }

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-gray-500 font-bold">กำลังโหลดข้อมูลข้อสอบ...</div>
  }

  // 👁️ ตัวอย่างข้อสอบที่จะนำเข้า (คำนวณเฉพาะตอนเปิดแผงนำเข้า)
  const importPreview = isImportOpen
    ? parseProblemsJson(jsonInput, getImportStartOrder())
    : { rows: [] as ImportRow[], errors: [] as string[], warnings: [] as string[], fatal: '' }
  const needsBackslashFix = importPreview.warnings.length > 0 || importPreview.fatal.includes('JSON')

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 pb-12">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md shadow-sm border-b border-purple-100 px-6 py-4 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto flex justify-between items-center">
          <button
            onClick={() => router.push('/admin/exercises')}
            className="text-sm font-bold text-purple-600 hover:underline flex items-center gap-1 cursor-pointer"
          >
            ← กลับหน้าจัดการชุดโจทย์
          </button>
          <h1 className="font-extrabold text-gray-800 text-base">{problemSet?.title || 'จัดการข้อสอบ'}</h1>
          <span className="text-xs px-3 py-1 bg-purple-100 text-purple-700 font-bold rounded-full">
            {problems.length} ข้อ
          </span>
        </div>
      </header>

      {/* Main */}
      <main className="max-w-4xl mx-auto px-6 mt-8">
        {/* ✏️ แก้ชื่อชุดและคำอธิบายย่อยได้ที่นี่เลย ไม่ต้องไปแก้ในฐานข้อมูล */}
        <div className="bg-white/95 backdrop-blur-sm p-5 md:p-6 rounded-3xl shadow-sm border border-purple-100 mb-6 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-extrabold text-gray-700">✏️ ชื่อชุดแบบฝึกหัด</label>
            <input
              type="text"
              value={setTitleInput}
              onChange={(e) => {
                setSetTitleInput(e.target.value)
                setInfoMsg('')
              }}
              placeholder="เช่น บวกลบเลขสองหลัก"
              className="w-full px-4 py-2.5 rounded-2xl border border-gray-200 bg-white text-sm font-bold text-gray-800 outline-none focus:ring-2 focus:ring-purple-400"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-extrabold text-gray-700">📝 คำอธิบายย่อย (นักเรียนเห็นใต้ชื่อชุดในหน้าหลัก)</label>
            <textarea
              rows={2}
              value={setDescInput}
              onChange={(e) => {
                setSetDescInput(e.target.value)
                setInfoMsg('')
              }}
              placeholder="เช่น ฝึกบวกลบเลขสองหลักแบบมีการทด"
              className="w-full px-4 py-2.5 rounded-2xl border border-gray-200 bg-white text-sm text-gray-800 outline-none focus:ring-2 focus:ring-purple-400 resize-y"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleSaveSetInfo}
              disabled={!infoDirty || savingInfo}
              className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-extrabold text-xs rounded-2xl shadow-md transition cursor-pointer"
            >
              {savingInfo ? 'กำลังบันทึก...' : infoDirty ? '💾 บันทึกชื่อและคำอธิบาย' : '✓ บันทึกแล้ว'}
            </button>
            {infoDirty && !savingInfo && (
              <button
                type="button"
                onClick={handleResetSetInfo}
                className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 font-extrabold text-xs rounded-2xl transition cursor-pointer"
              >
                ↩️ ยกเลิกการแก้ไข
              </button>
            )}
            {infoMsg && <span className="text-xs font-bold text-gray-600">{infoMsg}</span>}
          </div>
        </div>

        {/* 📅 วันของการบ้านชุดนี้ — นักเรียนจะเห็นชุดนี้ตามวันที่กำหนด */}
        <div className="bg-white/95 backdrop-blur-sm p-5 md:p-6 rounded-3xl shadow-sm border border-purple-100 mb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <AssignDateField value={setDate} onChange={(v) => { setSetDate(v); setDateMsg('') }} label="📅 วันของการบ้านชุดนี้" />
          <div className="flex flex-col items-start md:items-end gap-2">
            <button
              type="button"
              onClick={handleSaveSetDate}
              disabled={!dateDirty || savingDate}
              className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-extrabold text-xs rounded-2xl shadow-md transition cursor-pointer"
            >
              {savingDate ? 'กำลังบันทึก...' : dateDirty ? '💾 บันทึกวันที่' : '✓ บันทึกแล้ว'}
            </button>
            {dateMsg && <span className="text-xs font-bold text-gray-600">{dateMsg}</span>}
          </div>
        </div>

        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-black text-gray-800">รายการข้อสอบในชุดนี้ (แบบเติมคำตอบ)</h2>
            <p className="text-sm text-gray-500">จัดการข้อสอบ อัปโหลดรูปภาพประกอบ และเฉลยแบบเติมคำ (รองรับ LaTeX)</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => {
                setIsImportOpen(!isImportOpen)
                setIsAdding(false)
                setEditingId(null)
                setImportMsg('')
              }}
              className={`px-5 py-2.5 font-extrabold text-xs rounded-2xl shadow-md transition cursor-pointer ${
                isImportOpen
                  ? 'bg-gray-200 hover:bg-gray-300 text-gray-700'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
            >
              {isImportOpen ? '✕ ปิดแผงนำเข้า' : '📥 นำเข้าจาก JSON'}
            </button>
            <button
              onClick={() => {
                setIsAdding(!isAdding)
                setIsImportOpen(false)
                setEditingId(null)
              }}
              className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-xs rounded-2xl shadow-md transition cursor-pointer"
            >
              {isAdding ? '✕ ปิดฟอร์ม' : '+ เพิ่มข้อสอบใหม่'}
            </button>
          </div>
        </div>

        {/* 📥 แผงนำเข้าข้อสอบจาก JSON (เพิ่มทีละหลายข้อได้ในครั้งเดียว และเลือกรูปประกอบโจทย์จากเครื่องได้) */}
        {isImportOpen && (
          <div className="bg-white/95 backdrop-blur-sm p-6 md:p-8 rounded-3xl shadow-xl border border-emerald-200 mb-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-gray-800">📥 นำเข้าข้อสอบจาก JSON</h3>
              <span className="text-xs font-bold px-3 py-1 bg-emerald-50 text-emerald-700 rounded-full border border-emerald-200">
                จะเริ่มต่อที่ข้อที่ {getImportStartOrder()}
              </span>
            </div>

            {/* 🤖 ให้ AI ช่วยสร้าง JSON */}
            <div className="p-4 bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-200 rounded-2xl space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-extrabold text-sky-900 text-sm">🤖 ให้ AI สร้าง JSON ให้ (ChatGPT / Claude / Gemini)</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPrompt}
                    className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white font-extrabold rounded-xl shadow cursor-pointer"
                  >
                    {promptCopied ? '✅ คัดลอกแล้ว!' : '📋 คัดลอกพรอมต์'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAiPrompt((v) => !v)}
                    className="px-3 py-2 bg-white hover:bg-sky-100 border border-sky-300 text-sky-800 font-bold rounded-xl cursor-pointer"
                  >
                    {showAiPrompt ? 'ซ่อนพรอมต์' : '👁️ ดูพรอมต์'}
                  </button>
                </div>
              </div>
              <ol className="list-decimal pl-5 space-y-0.5 text-sky-900 font-semibold leading-relaxed">
                <li>กด “คัดลอกพรอมต์” แล้ววางในแชทของ AI</li>
                <li>วางข้อสอบต่อท้าย หรือแนบรูป/ไฟล์ข้อสอบ (รองรับทั้งแบบพิมพ์คำตอบและแบบตัวเลือกหลายข้อ)</li>
                <li>คัดลอกผลลัพธ์ JSON ที่ AI ตอบมาวางในช่องด้านล่างได้เลย (มี ```json ครอบอยู่ก็ได้ ระบบตัดให้เอง) แล้วตรวจตัวอย่างก่อนกดนำเข้า</li>
                <li>ข้อที่มีรูปประกอบ: นำเข้าก่อน แล้วกด ✏️ แก้ไขข้อนั้นเพื่ออัปโหลดรูป</li>
              </ol>
              {showAiPrompt && (
                <textarea
                  readOnly
                  rows={12}
                  value={AI_PROMPT}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white font-mono text-[11px] text-gray-700 outline-none"
                />
              )}
            </div>

            <details className="text-xs bg-gray-50 border border-gray-200 rounded-2xl p-3">
              <summary className="font-extrabold text-gray-700 cursor-pointer">📖 รูปแบบ JSON ที่ใช้ได้</summary>
              <div className="mt-2 space-y-2 text-gray-600 leading-relaxed">
                <p>
                  ฟิลด์ที่ต้องมี: <code className="font-mono text-emerald-700">question_text</code>,{' '}
                  <code className="font-mono text-emerald-700">correct_answer</code> — ไม่บังคับ:{' '}
                  <code className="font-mono">solution_text</code>, <code className="font-mono">image_url</code>,{' '}
                  <code className="font-mono">order_num</code> (ถ้าไม่ใส่ จะเรียงต่อท้ายข้อเดิมให้อัตโนมัติ)
                </p>
                <p>
                  <b>รูปประกอบโจทย์:</b> ไม่ต้องใส่ <code className="font-mono">image_url</code> ก็ได้ — หลังโหลด JSON แล้วกด "เลือกรูปจากเครื่อง" ได้ทั้งแบบหลายไฟล์พร้อมกัน
                  (ตั้งชื่อไฟล์เป็นเลขลำดับข้อในไฟล์ เช่น <code className="font-mono">1.png</code>, <code className="font-mono">3.jpg</code> หรือให้ตรงกับ{' '}
                  <code className="font-mono">{'"image_url": "q3.png"'}</code> ใน JSON) หรือเลือกรูปทีละข้อในตัวอย่าง ถ้า <code className="font-mono">image_url</code> เป็นลิงก์ http(s) ระบบใช้ลิงก์นั้นตามเดิม
                </p>
                <p>
                  ข้อแบบ <b>ตัวเลือกเลือกได้หลายข้อ</b>: ใส่{' '}
                  <code className="font-mono text-emerald-700">{'"answer_type": "multi_choice"'}</code>,{' '}
                  <code className="font-mono text-emerald-700">{'"choices": ["...", "..."]'}</code> และ{' '}
                  <code className="font-mono text-emerald-700">correct_answer</code> เป็นเลขข้อที่ถูก เช่น{' '}
                  <code className="font-mono">{'"1,3"'}</code> หรือ <code className="font-mono">[1,3]</code> (ติ๊กทั้งหมด = <code className="font-mono">{'"1,2,3,4"'}</code>)
                </p>
                <p>
                  สมการ LaTeX ต้องใช้ backslash <b>สองตัว</b> ใน JSON เช่น <code className="font-mono">\\times</code>,{' '}
                  <code className="font-mono">\\frac</code> และขึ้นบรรทัดใหม่ใช้ <code className="font-mono">\n</code>
                  (ถ้าเผลอพิมพ์ตัวเดียว กดปุ่ม "แก้ \ ให้อัตโนมัติ" ได้)
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setJsonInput(SAMPLE_JSON)
                    clearLocalImages()
                    setImportMsg('')
                  }}
                  className="px-3 py-1.5 bg-white hover:bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold rounded-lg cursor-pointer"
                >
                  ใส่ตัวอย่างลงในช่อง
                </button>
              </div>
            </details>

            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-gray-700">1. เลือกไฟล์ .json:</label>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleJsonFile}
                className="w-full text-xs text-gray-500 file:mr-4 file:py-2.5 file:px-5 file:rounded-xl file:border-0 file:text-xs file:font-extrabold file:bg-emerald-600 file:text-white hover:file:bg-emerald-700 file:cursor-pointer cursor-pointer border border-gray-200 rounded-2xl p-2"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-gray-700">2. หรือวาง / แก้ไข JSON ตรงนี้:</label>
              <textarea
                rows={10}
                value={jsonInput}
                onChange={(e) => {
                  setJsonInput(e.target.value)
                  setImportMsg('')
                }}
                placeholder='[ { "question_text": "จงหาค่าของ $(-8) + 13$", "correct_answer": "5", "solution_text": "..." } ]'
                className="w-full p-4 rounded-2xl border border-gray-200 focus:ring-2 focus:ring-emerald-500 outline-none font-mono text-xs text-gray-800 bg-gray-50"
              />
              {needsBackslashFix && jsonInput.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setJsonInput(fixLatexBackslashes(jsonInput))
                    setImportMsg('🔧 แก้ backslash ให้แล้ว ตรวจตัวอย่างด้านล่างอีกครั้ง')
                  }}
                  className="px-3.5 py-2 bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-extrabold rounded-xl cursor-pointer"
                >
                  🔧 แก้ \ ให้อัตโนมัติ (เช่น \times → \\times)
                </button>
              )}
            </div>

            {/* 🖼️ เลือกรูปประกอบโจทย์จากเครื่อง */}
            {(
              <div className="space-y-2 p-4 bg-sky-50/70 border border-sky-200 rounded-2xl">
                <label className="block text-xs font-extrabold text-sky-900">3. (ไม่บังคับ) 🖼️ เลือกรูปประกอบโจทย์จากเครื่อง (Choose File):</label>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleBulkImages}
                  className="w-full text-xs text-gray-500 file:mr-4 file:py-2.5 file:px-5 file:rounded-xl file:border-0 file:text-xs file:font-extrabold file:bg-sky-600 file:text-white hover:file:bg-sky-700 file:cursor-pointer"
                />
                <p className="text-[11px] text-sky-800 leading-relaxed font-semibold">
                  เลือกได้หลายไฟล์พร้อมกัน ระบบจับคู่ให้อัตโนมัติ — ① ชื่อไฟล์ตรงกับ image_url ใน JSON (เช่น q3.png) หรือ ② เลขในชื่อไฟล์ = ลำดับข้อในไฟล์ JSON
                  (1.png → ข้อแรกในไฟล์, ข้อ3.jpg → ข้อที่ 3 ในไฟล์) หรือกด "เลือกรูป" ที่แต่ละข้อในตัวอย่างด้านล่างทีละข้อ รูปจะอัปโหลดตอนกด "นำเข้า" (ไม่เกิน {MAX_IMAGE_MB} MB ต่อรูป)
                </p>
                {imagePool.length > 0 && importPreview.rows.length === 0 && (
                  <p className="text-[11px] font-extrabold text-sky-900">⏳ เลือกรูปไว้แล้ว {imagePool.length} ไฟล์ — รอโหลด/วาง JSON เพื่อจับคู่อัตโนมัติ</p>
                )}
                {(Object.keys(localImages).length > 0 || imagePool.length > 0) && (
                  <div className="flex items-center gap-3 text-[11px] font-extrabold text-sky-900">
                    <span>แนบรูปแล้ว {Object.keys(localImages).length} รูป{imagePool.length > 0 ? ` • รอจับคู่ ${imagePool.length} ไฟล์` : ''}</span>
                    <button type="button" onClick={clearLocalImages} className="px-2.5 py-1 rounded-lg bg-white border border-sky-200 hover:bg-sky-100 cursor-pointer">
                      ล้างรูปทั้งหมด
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* ผลตรวจสอบ + ตัวอย่าง */}
            {importPreview.fatal && jsonInput.trim() && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs font-bold">
                ⚠️ {importPreview.fatal}
              </div>
            )}
            {importPreview.errors.length > 0 && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs font-bold space-y-1">
                {importPreview.errors.slice(0, 5).map((er, i) => (
                  <p key={i}>❌ {er}</p>
                ))}
                {importPreview.errors.length > 5 && <p>…และอีก {importPreview.errors.length - 5} จุด</p>}
              </div>
            )}
            {importPreview.warnings.length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl text-xs font-bold space-y-1">
                {importPreview.warnings.slice(0, 3).map((w, i) => (
                  <p key={i}>⚠️ {w}</p>
                ))}
                {importPreview.warnings.length > 3 && <p>…และอีก {importPreview.warnings.length - 3} จุด</p>}
              </div>
            )}

            {importPreview.rows.length > 0 && (
              <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-2xl space-y-3">
                <p className="text-xs font-extrabold text-indigo-800">
                  👁️ ตัวอย่างข้อสอบที่จะนำเข้า ({importPreview.rows.length} ข้อ)
                </p>
                <div className={`space-y-3 overflow-y-auto pr-1 ${showAllPreview ? 'max-h-[32rem]' : 'max-h-80'}`}>
                  {(showAllPreview ? importPreview.rows : importPreview.rows.slice(0, 5)).map((r, i) => (
                    <div key={i} className="bg-white p-3 rounded-xl border border-indigo-100 text-sm space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 bg-purple-100 text-purple-700 text-xs font-bold rounded-full">
                          ข้อที่ {r.order_num}
                        </span>
                        {r.order_num !== i + 1 && <span className="text-[10px] text-gray-400 font-bold">(ลำดับ {i + 1} ในไฟล์)</span>}
                        <span className="text-xs text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                          {r.answer_type === 'multi_choice' ? `☑️ เฉลย: ${formatMultiAnswer(r.correct_answer)}` : `คำตอบ: ${r.correct_answer}`}
                        </span>
                        {localImages[i] ? (
                          <span className="text-[10px] text-sky-600 font-bold">🖼️ แนบรูปจากเครื่อง</span>
                        ) : r.image_url && isRemoteImage(r.image_url) ? (
                          <span className="text-[10px] text-sky-600 font-bold">🖼️ ใช้ลิงก์รูปจาก JSON</span>
                        ) : r.image_url ? (
                          <span className="text-[10px] text-amber-600 font-bold">⚠️ รอเลือกไฟล์: {r.image_url}</span>
                        ) : null}
                      </div>
                      <div className="text-gray-800 font-semibold">
                        <RenderMathText text={r.question_text} />
                      </div>
                      {r.answer_type === 'multi_choice' && <ChoiceList choices={r.choices} correct={normalizeMulti(r.correct_answer)} />}
                      {r.solution_text && (
                        <div className="text-xs text-amber-900 bg-amber-50/70 border border-amber-100 p-2 rounded-lg">
                          <RenderMathText text={r.solution_text} />
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {localImages[i] && (
                          <>
                            <img src={localImages[i].url} alt="รูปประกอบ" className="w-14 h-14 object-contain rounded-lg border border-sky-200 bg-white" />
                            <span className="text-[11px] text-gray-500 font-bold max-w-[180px] truncate">{localImages[i].file.name}</span>
                            <button type="button" onClick={() => removeLocalImage(i)} className="text-[11px] font-extrabold text-rose-500 hover:text-rose-700 cursor-pointer">
                              ✕ เอาออก
                            </button>
                          </>
                        )}
                        <label className="px-2.5 py-1 rounded-lg bg-sky-100 hover:bg-sky-200 text-sky-800 text-[11px] font-extrabold cursor-pointer">
                          🖼️ {localImages[i] ? 'เปลี่ยนรูป' : 'เลือกรูป'}
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => handleRowImage(e, i)} />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
                {importPreview.rows.length > 5 && (
                  <button type="button" onClick={() => setShowAllPreview(!showAllPreview)} className="text-[11px] text-indigo-600 hover:text-indigo-800 font-extrabold cursor-pointer">
                    {showAllPreview ? '▲ ย่อให้เหลือ 5 ข้อแรก' : `▼ แสดงทั้งหมด (อีก ${importPreview.rows.length - 5} ข้อ) เพื่อเลือกรูปรายข้อ`}
                  </button>
                )}
              </div>
            )}

            {importMsg && (
              <div className="p-3 bg-purple-50 border border-purple-200 rounded-2xl text-purple-900 text-xs font-bold">
                {importMsg}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  setJsonInput('')
                  clearLocalImages()
                  setImportMsg('')
                }}
                className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 font-semibold rounded-xl transition cursor-pointer text-xs"
              >
                ล้างช่อง
              </button>
              <button
                type="button"
                onClick={handleImportProblems}
                disabled={importing || importPreview.rows.length === 0}
                className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-extrabold rounded-xl shadow-md transition cursor-pointer text-xs"
              >
                {importing ? 'กำลังนำเข้า...' : `🚀 นำเข้า ${importPreview.rows.length || ''} ข้อ`}
              </button>
            </div>
          </div>
        )}

        {/* ฟอร์มเพิ่มโจทย์ข้อใหม่ */}
        {isAdding && (
          <div className="bg-white/95 backdrop-blur-sm p-6 md:p-8 rounded-3xl shadow-xl border border-purple-100 mb-8 space-y-4">
            <h3 className="text-lg font-bold text-gray-800">✨ เพิ่มข้อสอบข้อที่ {orderNum}</h3>
            
            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl text-xs font-bold">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAddProblem} className="space-y-4 text-xs">
              <AnswerTypeTabs value={answerType} onChange={setAnswerType} />

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  โจทย์คำถาม (ใช้ $ คร่อมสมการ LaTeX เช่น $\frac{1}{2}$) <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="พิมพ์โจทย์คำถามที่นี่..."
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl border border-gray-200 text-sm font-semibold focus:ring-2 focus:ring-purple-500 outline-none"
                />
                {questionText && (
                  <div className="mt-2 p-3 bg-indigo-50/60 rounded-xl border border-indigo-100 text-sm text-gray-800">
                    <span className="text-xs font-bold text-indigo-500 block mb-1">👁️ ตัวอย่างการแสดงผลโจทย์:</span>
                    <RenderMathText text={questionText} />
                  </div>
                )}
              </div>

              {/* อัปโหลดรูปภาพประกอบโจทย์ */}
              <div className="p-4 bg-indigo-50/50 rounded-2xl border border-indigo-100 space-y-2">
                <label className="block font-extrabold text-indigo-900">🖼️ รูปภาพประกอบโจทย์จากเครื่อง (ถ้ามี)</label>
                <div className="flex items-center gap-3">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleImageUpload(e, false)}
                    disabled={uploadingImg}
                    className="w-full text-xs text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-extrabold file:bg-indigo-600 file:text-white hover:file:bg-indigo-700 cursor-pointer"
                  />
                  {uploadingImg && <span className="text-indigo-600 font-bold animate-pulse">กำลังอัปโหลด...</span>}
                </div>

                {imageUrl && (
                  <div className="mt-2 flex items-center gap-4 bg-white p-3 rounded-xl border border-indigo-200">
                    <img src={imageUrl} alt="Preview" className="w-20 h-20 object-contain rounded-lg" />
                    <div className="space-y-1">
                      <p className="font-bold text-emerald-600">✓ อัปโหลดรูปภาพสำเร็จแล้ว</p>
                      <button
                        type="button"
                        onClick={() => setImageUrl('')}
                        className="px-2.5 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg text-[10px] font-bold cursor-pointer"
                      >
                        ลบรูปภาพนี้
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {answerType === 'multi_choice' && (
                <ChoiceEditor choices={choices} setChoices={setChoices} correct={correctSet} setCorrect={setCorrectSet} />
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">ลำดับที่ (Order)</label>
                  <input
                    type="number"
                    value={orderNum}
                    onChange={(e) => setOrderNum(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 font-semibold focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                </div>
                {answerType === 'text' && (
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      คำตอบที่ถูกต้อง (Correct Answer) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="เช่น 3/4 หรือ x=5"
                      value={correctAnswer}
                      onChange={(e) => setCorrectAnswer(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-gray-200 font-semibold focus:ring-2 focus:ring-purple-500 outline-none"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">วิธีทำ / เฉลยละเอียด (รองรับ LaTeX และขึ้นบรรทัดใหม่)</label>
                <textarea
                  rows={3}
                  placeholder="อธิบายขั้นตอนวิธีทำ..."
                  value={solutionText}
                  onChange={(e) => setSolutionText(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl border border-gray-200 font-semibold focus:ring-2 focus:ring-purple-500 outline-none"
                />
                {/* 👁️ เพิ่มกล่อง Preview สำหรับเฉลยวิธีทำ */}
                {solutionText && (
                  <div className="mt-2 p-3 bg-amber-50/70 rounded-xl border border-amber-200 text-xs text-amber-900">
                    <span className="font-bold block mb-1 text-amber-700">👁️ ตัวอย่างการแสดงผลเฉลยวิธีทำ:</span>
                    <RenderMathText text={solutionText} />
                  </div>
                )}
              </div>

              <div className="flex justify-end space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 font-semibold rounded-xl transition cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl shadow-md transition cursor-pointer"
                >
                  บันทึกโจทย์ข้อนี้
                </button>
              </div>
            </form>
          </div>
        )}

        {/* รายการข้อสอบทั้งหมด */}
        {problems.length === 0 ? (
          <div className="bg-white/80 rounded-3xl p-12 text-center border border-purple-100 shadow-sm">
            <p className="text-gray-500 mb-2">ยังไม่มีข้อสอบในชุดนี้</p>
            <p className="text-xs text-gray-400">กดปุ่ม "+ เพิ่มข้อสอบใหม่" ด้านบนเพื่อเริ่มสร้างโจทย์ได้เลยครับ</p>
          </div>
        ) : (
          <div className="space-y-4">
            {problems.map((prob) => (
              <div
                key={prob.id}
                className={`bg-white/95 backdrop-blur-sm p-6 rounded-3xl shadow-sm border transition ${
                  editingId === prob.id ? 'border-amber-400 ring-2 ring-amber-200' : 'border-purple-100'
                }`}
              >
                {editingId === prob.id ? (
                  /* ==========================================
                     โหมดแก้ไขโจทย์เดิม (Edit Mode)
                     ========================================== */
                  <form onSubmit={handleUpdateProblem} className="space-y-4 text-xs">
                    <div className="flex justify-between items-center border-b border-amber-100 pb-3">
                      <span className="text-sm font-extrabold text-amber-700">
                        ✏️ กำลังแก้ไขข้อสอบข้อที่ {prob.order_num}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="text-xs text-gray-400 hover:text-gray-600 font-bold cursor-pointer"
                      >
                        ✕ ยกเลิก
                      </button>
                    </div>

                    <AnswerTypeTabs value={editAnswerType} onChange={setEditAnswerType} />

                    <div>
                      <label className="block font-bold text-gray-700 mb-1">
                        โจทย์คำถาม (รองรับ LaTeX ด้วยเครื่องหมาย $)
                      </label>
                      <textarea
                        rows={3}
                        required
                        value={editQuestionText}
                        onChange={(e) => setEditQuestionText(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-xl border border-gray-300 focus:ring-2 focus:ring-amber-400 outline-none text-sm font-semibold"
                      />
                      {editQuestionText && (
                        <div className="mt-2 p-2.5 bg-indigo-50/60 rounded-xl border border-indigo-100 text-sm text-gray-800">
                          <span className="text-[11px] font-bold text-indigo-500 block mb-0.5">👁️ ตัวอย่างโจทย์:</span>
                          <RenderMathText text={editQuestionText} />
                        </div>
                      )}
                    </div>

                    {/* แก้ไขรูปภาพประกอบ */}
                    <div className="p-3 bg-amber-50/50 rounded-xl border border-amber-200 space-y-2">
                      <label className="block font-bold text-amber-900">🖼️ รูปภาพประกอบโจทย์</label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleImageUpload(e, true)}
                        className="w-full text-xs text-gray-500 file:mr-4 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-amber-600 file:text-white hover:file:bg-amber-700 cursor-pointer"
                      />
                      {editImageUrl && (
                        <div className="flex items-center gap-3 bg-white p-2 rounded-lg border border-amber-200 mt-2">
                          <img src={editImageUrl} alt="Preview" className="w-16 h-16 object-contain rounded" />
                          <button
                            type="button"
                            onClick={() => setEditImageUrl('')}
                            className="px-2 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded text-[10px] font-bold cursor-pointer"
                          >
                            ลบรูปภาพ
                          </button>
                        </div>
                      )}
                    </div>

                    {editAnswerType === 'multi_choice' && (
                      <ChoiceEditor choices={editChoices} setChoices={setEditChoices} correct={editCorrectSet} setCorrect={setEditCorrectSet} />
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-gray-700 mb-1">ลำดับข้อ (Order)</label>
                        <input
                          type="number"
                          value={editOrderNum}
                          onChange={(e) => setEditOrderNum(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-xl border border-gray-300 font-semibold focus:ring-2 focus:ring-amber-400 outline-none"
                        />
                      </div>
                      {editAnswerType === 'text' && (
                        <div>
                          <label className="block font-bold text-gray-700 mb-1">คำตอบที่ถูกต้อง</label>
                          <input
                            type="text"
                            required
                            value={editCorrectAnswer}
                            onChange={(e) => setEditCorrectAnswer(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 font-semibold focus:ring-2 focus:ring-amber-400 outline-none"
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block font-bold text-gray-700 mb-1">วิธีทำ / เฉลยละเอียด</label>
                      <textarea
                        rows={3}
                        value={editSolutionText}
                        onChange={(e) => setEditSolutionText(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 font-semibold focus:ring-2 focus:ring-amber-400 outline-none"
                      />
                      {/* 👁️ เพิ่มกล่อง Preview สำหรับโหมดแก้ไขเฉลยวิธีทำ */}
                      {editSolutionText && (
                        <div className="mt-2 p-2.5 bg-amber-50/70 rounded-xl border border-amber-200 text-xs text-amber-900">
                          <span className="font-bold block mb-1 text-amber-700">👁️ ตัวอย่างการแสดงผลเฉลยวิธีทำ:</span>
                          <RenderMathText text={editSolutionText} />
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-600 font-bold rounded-xl transition cursor-pointer"
                      >
                        ยกเลิก
                      </button>
                      <button
                        type="submit"
                        disabled={isUpdating}
                        className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-white font-extrabold rounded-xl shadow transition cursor-pointer"
                      >
                        {isUpdating ? 'กำลังบันทึก...' : '💾 บันทึกการแก้ไข'}
                      </button>
                    </div>
                  </form>
                ) : (
                  /* ==========================================
                     โหมดแสดงรายการปกติ (View Mode)
                     ========================================== */
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div className="space-y-2 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-3 py-0.5 bg-purple-100 text-purple-700 text-xs font-bold rounded-full">
                          ข้อที่ {prob.order_num}
                        </span>
                        <span className="text-xs text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md">
                          {isMultiChoice(prob) ? `เฉลย: ${formatMultiAnswer(prob.correct_answer)}` : `คำตอบ: ${prob.correct_answer}`}
                        </span>
                        {isMultiChoice(prob) && (
                          <span className="text-xs text-purple-700 font-bold bg-purple-50 border border-purple-200 px-2.5 py-0.5 rounded-md">
                            ☑️ ตัวเลือก (เลือกได้หลายข้อ)
                          </span>
                        )}
                      </div>

                      <div className="text-gray-800 font-semibold pt-1">
                        <RenderMathText text={prob.question_text} />
                      </div>

                      {/* แสดงรูปภาพถ้ามี */}
                      {prob.image_url && (
                        <div className="mt-2">
                          <img src={prob.image_url} alt="Question" className="max-h-40 rounded-xl border border-purple-100 object-contain bg-white p-1" />
                        </div>
                      )}

                      {isMultiChoice(prob) && (
                        <ChoiceList choices={parseChoices(prob.choices)} correct={normalizeMulti(prob.correct_answer)} />
                      )}

                      {prob.solution_text && (
                        <div className="text-xs text-amber-900 bg-amber-50/70 border border-amber-100 p-3 rounded-xl mt-2">
                          <span className="font-bold block mb-1 text-amber-700">💡 วิธีทำละเอียด:</span>
                          <RenderMathText text={prob.solution_text} />
                        </div>
                      )}
                    </div>

                    {/* ปุ่มจัดการ (แก้ไข / ลบ) */}
                    <div className="flex gap-2 self-end md:self-center shrink-0">
                      <button
                        onClick={() => startEditing(prob)}
                        className="px-4 py-2 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-xs font-bold rounded-xl transition cursor-pointer"
                      >
                        ✏️ แก้ไข
                      </button>
                      <button
                        onClick={() => handleDeleteProblem(prob.id)}
                        className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-bold rounded-xl transition cursor-pointer"
                      >
                        🗑️ ลบ
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  )
}

export default function AdminProblemDetail({ params }: { params: Promise<{ setId: string }> }) {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-purple-600 font-bold">กำลังโหลดระบบจัดการข้อสอบ...</div>}>
      <AdminProblemContent params={params} />
    </Suspense>
  )
}