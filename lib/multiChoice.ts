// =====================================================================
// ☑️ ตัวช่วยข้อสอบแบบ "ตัวเลือก 1-4 เลือกได้หลายข้อ" (สไตล์ TEDET)
//
// การเก็บข้อมูลในตาราง problems
//   answer_type    = 'multi_choice'   (แบบเดิม = 'text')
//   choices        = ["ข้อ 1", "ข้อ 2", ...]   (jsonb, 2-6 ตัวเลือก)
//   correct_answer = "1,3"   เลขตัวเลือกที่ถูก เรียงน้อย→มาก คั่นด้วยจุลภาค
// คำตอบของนักเรียน (submissions.student_answer) ใช้รูปแบบเดียวกัน เช่น "1,3"
// กติกาตรวจ: ต้องเลือกถูก "ครบทุกข้อ และไม่เลือกข้อผิด" จึงได้คะแนน (ตามคำชี้แจง TEDET)
// =====================================================================

export const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥']
export const MIN_CHOICES = 2
export const MAX_CHOICES = 6
export const DEFAULT_CHOICE_COUNT = 4

export const circled = (n: number) => CIRCLED[n - 1] ?? String(n)

export const isMultiChoice = (p: any): boolean => p?.answer_type === 'multi_choice'

// อ่าน choices ได้ทั้งแบบ Array และแบบ JSON string
export function parseChoices(raw: any): string[] {
  let v = raw
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      return []
    }
  }
  return Array.isArray(v) ? v.map((c) => String(c ?? '')) : []
}

// แปลงคำตอบหลายรูปแบบ ("1,3" / "1 3" / "①③" / [1,3]) → [1,3] (ไม่ซ้ำ เรียงน้อย→มาก)
export function normalizeMulti(raw: any): number[] {
  let text = Array.isArray(raw) ? raw.join(',') : String(raw ?? '')
  CIRCLED.forEach((c, i) => {
    text = text.split(c).join(`,${i + 1},`)
  })
  const nums = (text.match(/\d+/g) || []).map((x) => parseInt(x, 10)).filter((n) => n > 0)
  return Array.from(new Set(nums)).sort((a, b) => a - b)
}

export const toMultiString = (nums: number[]) => [...nums].sort((a, b) => a - b).join(',')

// "1,3" → "① ③"
export const formatMultiAnswer = (raw: any) =>
  normalizeMulti(raw)
    .map(circled)
    .join(' ')

// ตรวจคำตอบ: ต้องตรงกันทุกข้อพอดี
export function checkMultiAnswer(student: string, correct: string): { correct: boolean; hint?: string } {
  const s = normalizeMulti(student)
  const c = normalizeMulti(correct)
  if (s.length === c.length && s.every((n, i) => n === c[i])) return { correct: true }
  const missingOnly = s.every((n) => c.includes(n)) && s.length < c.length
  return {
    correct: false,
    hint: missingOnly
      ? 'ที่เลือกมาถูกแล้ว แต่ยังเลือกไม่ครบนะ ข้อนี้มีคำตอบที่ถูกมากกว่านี้'
      : 'มีตัวเลือกที่ยังไม่ถูกต้อง ลองอ่านโจทย์และตัวเลือกอีกครั้ง',
  }
}

// ตรวจความถูกต้องของข้อมูลที่แอดมินกรอก (คืนข้อความ error หรือ '' ถ้าผ่าน)
export function validateChoiceInput(choices: string[], correct: number[]): string {
  if (choices.length < MIN_CHOICES) return `ต้องมีตัวเลือกอย่างน้อย ${MIN_CHOICES} ข้อ`
  if (choices.length > MAX_CHOICES) return `มีตัวเลือกได้ไม่เกิน ${MAX_CHOICES} ข้อ`
  const emptyIdx = choices.findIndex((c) => !c.trim())
  if (emptyIdx >= 0) return `ตัวเลือก ${circled(emptyIdx + 1)} ยังว่างอยู่ (กรอกข้อความ หรือกดลบตัวเลือกนี้)`
  if (correct.length === 0) return 'กรุณาติ๊กตัวเลือกที่ถูกต้องอย่างน้อย 1 ข้อ'
  if (correct.some((n) => n < 1 || n > choices.length)) return 'เฉลยอ้างถึงตัวเลือกที่ไม่มีอยู่'
  return ''
}
