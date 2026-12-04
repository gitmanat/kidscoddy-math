// =====================================================================
// วิเคราะห์ log การตอบรายครั้ง (ตาราง submission_attempts)
// ปรับเกณฑ์ได้ที่ THRESHOLDS ด้านล่าง
// =====================================================================

export interface AttemptRow {
  id?: number | string
  user_id: string
  problem_id: string
  set_id?: string | null
  attempt_no: number
  answer: string | null
  is_correct: boolean
  is_review?: boolean | null
  viewed_solution_before?: boolean | null
  shown_at?: string | null
  submitted_at: string
  wall_ms?: number | null
  active_ms?: number | null
  first_input_ms?: number | null
  typing_ms?: number | null
  hidden_count?: number | null
  hidden_ms?: number | null
  keystrokes?: number | null
  keypad_taps?: number | null
  paste_count?: number | null
  max_jump?: number | null
  input_mode?: string | null
  knowledge_opened?: boolean | null // null = ข้อมูลก่อนมีระบบนี้
  knowledge_ms?: number | null
  knowledge_before?: boolean | null
}

export const THRESHOLDS = {
  guessWrongMs: 4000, // ตอบผิดภายในกี่ ms = น่าจะเดา
  instantCorrectMs: 2500, // ตอบถูกภายในกี่ ms = เร็วมาก (รู้อยู่แล้ว/ลอกมา)
  awayMs: 5000, // ออกจากหน้าจอรวมกี่ ms ถึงนับว่า "ออกไปทำอย่างอื่น"
  burstChars: 5, // คำตอบโผล่ทีเดียวกี่ตัวอักษร (โดยกดคีย์ไม่เกิน 2 ครั้ง)
  slowMs: 5 * 60 * 1000, // นานเกินกี่ ms = นานผิดปกติ
  skimMs: 3000, // เปิดอ่านความรู้น้อยกว่านี้ = เปิดแวบเดียว ไม่ได้อ่านจริง
}

export type AttemptFlagCode = 'paste' | 'left' | 'burst' | 'guess' | 'instant' | 'slow'

export const FLAG_INFO: Record<AttemptFlagCode, { icon: string; label: string; tip: string; level: 'high' | 'mid' | 'low' }> = {
  paste: { icon: '📋', label: 'วางคำตอบ', tip: 'มีการกดวาง (paste) ในช่องคำตอบ', level: 'high' },
  left: { icon: '📱', label: 'ออกจากหน้าจอ', tip: 'ออกจากหน้านี้ระหว่างทำข้อ อาจเปิดเครื่องคิดเลข/ค้นเว็บ/แชท', level: 'mid' },
  burst: { icon: '⚡', label: 'ใส่คำตอบทีเดียว', tip: 'คำตอบโผล่ทีเดียวทั้งก้อน (วาง/เสียงพูด/ลอก)', level: 'mid' },
  guess: { icon: '🎲', label: 'เดา', tip: 'ตอบผิดเร็วมาก น่าจะไม่ได้คิด', level: 'mid' },
  instant: { icon: '💨', label: 'ถูกเร็วมาก', tip: 'ตอบถูกในไม่กี่วินาที อาจรู้คำตอบอยู่แล้วหรือมีคนบอก', level: 'low' },
  slow: { icon: '🐢', label: 'นานผิดปกติ', tip: 'อยู่ที่ข้อนี้นานมาก อาจติดจริง หรือเปิดหน้าทิ้งไว้', level: 'low' },
}

const n = (v: number | null | undefined) => (typeof v === 'number' && isFinite(v) ? v : 0)

export const hasTiming = (a: AttemptRow) => typeof a.active_ms === 'number'

export function classifyAttempt(a: AttemptRow): AttemptFlagCode[] {
  if (!hasTiming(a)) return []
  const out: AttemptFlagCode[] = []
  const active = n(a.active_ms)
  if (n(a.paste_count) > 0) out.push('paste')
  if (n(a.hidden_count) > 0 && n(a.hidden_ms) >= THRESHOLDS.awayMs) out.push('left')
  if (n(a.paste_count) === 0 && n(a.max_jump) >= THRESHOLDS.burstChars && n(a.keystrokes) <= 2 && n(a.keypad_taps) === 0 && a.input_mode === 'native') out.push('burst')
  if (!a.is_review) {
    if (!a.is_correct && active < THRESHOLDS.guessWrongMs) out.push('guess')
    if (a.is_correct && active < THRESHOLDS.instantCorrectMs) out.push('instant')
  }
  if (active > THRESHOLDS.slowMs) out.push('slow')
  return out
}

// ---------- ตัวช่วยแสดงผล ----------
export function fmtDur(ms?: number | null): string {
  if (ms === null || ms === undefined || !isFinite(ms)) return '–'
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s} วิ`
  const m = Math.floor(s / 60)
  const r = s % 60
  if (m < 60) return r ? `${m} นาที ${r} วิ` : `${m} นาที`
  return `${Math.floor(m / 60)} ชม. ${m % 60} นาที`
}

export const fmtClock = (iso: string) =>
  new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

export const fmtDateShort = (iso: string) =>
  new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })

export const fmtDateLong = (iso: string) =>
  new Date(iso).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', year: '2-digit' })

/** วันที่ตามเวลาเครื่อง (YYYY-MM-DD) */
export function localDay(iso: string): string {
  const d = new Date(iso)
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function median(nums: number[]): number | null {
  if (!nums.length) return null
  const s = [...nums].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}

// ---------- จัดกลุ่ม ----------
export function groupByProblem(rows: AttemptRow[]): Map<string, AttemptRow[]> {
  const map = new Map<string, AttemptRow[]>()
  rows.forEach((a) => {
    const k = String(a.problem_id)
    if (!map.has(k)) map.set(k, [])
    map.get(k)!.push(a)
  })
  map.forEach((list) => list.sort((x, y) => x.submitted_at.localeCompare(y.submitted_at) || x.attempt_no - y.attempt_no))
  return map
}

export function buildAttemptIndex(rows: AttemptRow[]) {
  const byUser = new Map<string, AttemptRow[]>()
  const firstActive = new Map<string, number[]>()
  rows.forEach((a) => {
    const u = String(a.user_id)
    if (!byUser.has(u)) byUser.set(u, [])
    byUser.get(u)!.push(a)
    if (a.attempt_no === 1 && !a.is_review && hasTiming(a)) {
      const k = String(a.problem_id)
      if (!firstActive.has(k)) firstActive.set(k, [])
      firstActive.get(k)!.push(n(a.active_ms))
    }
  })
  byUser.forEach((list) => list.sort((x, y) => x.submitted_at.localeCompare(y.submitted_at)))
  const medianFirstByProblem = new Map<string, number>()
  firstActive.forEach((list, k) => {
    if (list.length >= 3) medianFirstByProblem.set(k, median(list)!)
  })
  return { byUser, medianFirstByProblem }
}

export interface SetTimeSummary {
  activeMs: number
  attempts: number
  first: string
  last: string
}

export function summarizeBySet(rows: AttemptRow[], setOf: (a: AttemptRow) => string | undefined) {
  const map = new Map<string, SetTimeSummary>()
  rows.forEach((a) => {
    const sid = setOf(a)
    if (!sid) return
    const cur = map.get(sid) || { activeMs: 0, attempts: 0, first: a.submitted_at, last: a.submitted_at }
    cur.activeMs += n(a.active_ms)
    cur.attempts += 1
    if (a.submitted_at < cur.first) cur.first = a.submitted_at
    if (a.submitted_at > cur.last) cur.last = a.submitted_at
    map.set(sid, cur)
  })
  return map
}

export interface DaySummary {
  day: string
  iso: string
  attempts: number
  correct: number
  problems: number
  activeMs: number
  first: string
  last: string
  flagged: number
}

export function summarizeDays(rows: AttemptRow[]): DaySummary[] {
  const map = new Map<string, DaySummary & { _p: Set<string> }>()
  rows.forEach((a) => {
    const day = localDay(a.submitted_at)
    const cur = map.get(day) || { day, iso: a.submitted_at, attempts: 0, correct: 0, problems: 0, activeMs: 0, first: a.submitted_at, last: a.submitted_at, flagged: 0, _p: new Set<string>() }
    cur.attempts += 1
    if (a.is_correct) cur.correct += 1
    cur.activeMs += n(a.active_ms)
    cur._p.add(String(a.problem_id))
    if (a.submitted_at < cur.first) cur.first = a.submitted_at
    if (a.submitted_at > cur.last) cur.last = a.submitted_at
    if (classifyAttempt(a).some((f) => f !== 'slow' && f !== 'instant')) cur.flagged += 1
    map.set(day, cur)
  })
  return [...map.values()]
    .map(({ _p, ...d }) => ({ ...d, problems: _p.size }))
    .sort((x, y) => y.day.localeCompare(x.day))
}

// ---------- สรุปพฤติกรรมของเด็กหนึ่งคน ----------
export interface BehaviorSummary {
  total: number
  timed: number
  medianActiveMs: number | null
  medianThinkMs: number | null
  wrongTimed: number
  guesses: number
  guessRate: number | null
  leftCount: number
  leftRate: number | null
  pasteCount: number
  burstCount: number
  instantCorrect: number
  slowCount: number
}

export function behaviorSummary(rows: AttemptRow[]): BehaviorSummary {
  const timed = rows.filter((a) => hasTiming(a) && !a.is_review)
  const flags = timed.map((a) => ({ a, f: classifyAttempt(a) }))
  const wrong = timed.filter((a) => !a.is_correct)
  const guesses = flags.filter((x) => x.f.includes('guess')).length
  const left = flags.filter((x) => x.f.includes('left')).length
  return {
    total: rows.length,
    timed: timed.length,
    medianActiveMs: median(timed.map((a) => n(a.active_ms))),
    medianThinkMs: median(timed.filter((a) => a.first_input_ms != null).map((a) => n(a.first_input_ms))),
    wrongTimed: wrong.length,
    guesses,
    guessRate: wrong.length ? guesses / wrong.length : null,
    leftCount: left,
    leftRate: timed.length ? left / timed.length : null,
    pasteCount: flags.filter((x) => x.f.includes('paste')).length,
    burstCount: flags.filter((x) => x.f.includes('burst')).length,
    instantCorrect: flags.filter((x) => x.f.includes('instant')).length,
    slowCount: flags.filter((x) => x.f.includes('slow')).length,
  }
}

export function behaviorInsights(s: BehaviorSummary): string[] {
  const out: string[] = []
  if (s.timed < 5) return ['ข้อมูลเวลายังน้อย (ต่ำกว่า 5 ครั้ง) ยังสรุปพฤติกรรมไม่ได้ รอให้เด็กทำเพิ่มอีกสักหน่อย']
  if (s.guessRate !== null && s.wrongTimed >= 4 && s.guessRate >= 0.4)
    out.push(`ข้อที่ตอบผิด ${Math.round(s.guessRate * 100)}% ถูกส่งภายใน ${THRESHOLDS.guessWrongMs / 1000} วินาที: เด็กน่าจะ "เดา" มากกว่าคิด ลองให้อธิบายวิธีคิดทีละข้อ`)
  if (s.leftRate !== null && s.leftCount >= 3 && s.leftRate >= 0.25)
    out.push(`ออกจากหน้าจอระหว่างทำข้อ ${s.leftCount} ครั้ง (${Math.round(s.leftRate * 100)}% ของการตอบ): อาจเปิดเครื่องคิดเลข ค้นเว็บ หรือถามคนอื่น ลองดูว่าข้อที่ออกจากหน้าจอแล้วตอบถูกเป็นข้อประเภทไหน`)
  if (s.pasteCount > 0) out.push(`มีการวางคำตอบ ${s.pasteCount} ครั้ง: ตรวจดูรายข้อที่มีธง 📋`)
  if (s.burstCount >= 3) out.push(`คำตอบโผล่ทีเดียวทั้งก้อน ${s.burstCount} ครั้ง: ผิดปกติสำหรับการพิมพ์เอง`)
  if (s.instantCorrect >= 3 && s.medianActiveMs !== null && s.medianActiveMs < 8000)
    out.push(`ตอบถูกเร็วมาก ${s.instantCorrect} ครั้ง: ถ้าโจทย์ไม่ง่ายขนาดนั้น ลองสุ่มถามวิธีทำสด ๆ เพื่อยืนยัน`)
  if (s.slowCount >= 2) out.push(`มี ${s.slowCount} ครั้งที่อยู่ข้อเดียวนานเกิน 5 นาที: อาจติดจริง ควรเข้าไปช่วย`)
  if (out.length === 0) out.push('พฤติกรรมการทำดูปกติ: เวลาที่ใช้สอดคล้องกับการคิดเอง ไม่พบสัญญาณเดาหรือออกจากหน้าจอผิดปกติ')
  out.push('หมายเหตุ: ธงเหล่านี้เป็น "สัญญาณ" ไม่ใช่คำตัดสิน ควรใช้ประกอบการพูดคุยกับเด็ก')
  return out
}

// ---------- ผลของ "ความรู้" ----------
export interface Ratio {
  n: number
  correct: number
}
export interface KnowledgeStats {
  tracked: number // จำนวนครั้งที่ตอบที่มีข้อมูลเรื่องความรู้
  doers: number // เด็กที่ทำ (ในข้อมูลที่มีข้อมูลความรู้)
  openers: number // เด็กที่เปิดอ่านอย่างน้อย 1 ครั้ง
  opens: number // จำนวนครั้งที่ตอบที่มีการเปิดอ่านในช่วงนั้น
  skims: number // เปิดแต่แวบเดียว
  medianReadMs: number | null
  first: { opened: Ratio; notOpened: Ratio } // ตอบครั้งแรก: เปิดอ่านแล้ว/ยังไม่เปิด -> ถูกกี่ %
  afterWrong: { opened: Ratio; notOpened: Ratio } // หลังตอบผิด: ระหว่างครั้ง เปิดอ่าน/ไม่เปิด -> ครั้งถัดไปถูกกี่ %
}

const ratio = (): Ratio => ({ n: 0, correct: 0 })
export const pctRatio = (r: Ratio) => (r.n ? `${Math.round((100 * r.correct) / r.n)}%` : '–')

export function knowledgeStats(rows: AttemptRow[]): KnowledgeStats {
  const tracked = rows.filter((a) => typeof a.knowledge_opened === 'boolean')
  const doers = new Set<string>()
  const openers = new Set<string>()
  const reads: number[] = []
  let skims = 0
  let opens = 0
  tracked.forEach((a) => {
    doers.add(String(a.user_id))
    if (a.knowledge_opened) {
      opens += 1
      openers.add(String(a.user_id))
      reads.push(n(a.knowledge_ms))
      if (n(a.knowledge_ms) < THRESHOLDS.skimMs) skims += 1
    }
  })

  const first = { opened: ratio(), notOpened: ratio() }
  const afterWrong = { opened: ratio(), notOpened: ratio() }
  const groups = new Map<string, AttemptRow[]>()
  rows.forEach((a) => {
    if (a.is_review) return
    const k = `${a.user_id}|${a.problem_id}`
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(a)
  })
  groups.forEach((list) => {
    list.sort((x, y) => x.submitted_at.localeCompare(y.submitted_at))
    const f = list[0]
    if (typeof f.knowledge_opened === 'boolean') {
      const b = f.knowledge_opened || f.knowledge_before ? first.opened : first.notOpened
      b.n += 1
      if (f.is_correct) b.correct += 1
    }
    for (let k = 1; k < list.length; k++) {
      if (list[k - 1].is_correct) break
      const cur = list[k]
      if (typeof cur.knowledge_opened !== 'boolean') continue
      const b = cur.knowledge_opened ? afterWrong.opened : afterWrong.notOpened
      b.n += 1
      if (cur.is_correct) b.correct += 1
    }
  })

  return { tracked: tracked.length, doers: doers.size, openers: openers.size, opens, skims, medianReadMs: median(reads), first, afterWrong }
}

export function knowledgeStatsByProblem(rows: AttemptRow[]): Map<string, KnowledgeStats> {
  const by = new Map<string, AttemptRow[]>()
  rows.forEach((a) => {
    const k = String(a.problem_id)
    if (!by.has(k)) by.set(k, [])
    by.get(k)!.push(a)
  })
  const out = new Map<string, KnowledgeStats>()
  by.forEach((list, k) => out.set(k, knowledgeStats(list)))
  return out
}

// ---------- CSV ----------
export function attemptCsvRows(
  rows: AttemptRow[],
  ctx: {
    userById: Map<string, any>
    problemById: Map<string, any>
    setTitleById: Map<string, string>
  }
): (string | number)[][] {
  const head = [
    'ชื่อ', 'username', 'กลุ่ม', 'วันที่', 'เวลา', 'ชุด', 'ข้อที่', 'ครั้งที่', 'คำตอบ', 'เฉลย', 'ผล', 'ทบทวน(ถูกแล้ว)',
    'อยู่หน้าจอ(วิ)', 'นาฬิกาจริง(วิ)', 'คิดก่อนพิมพ์(วิ)', 'พิมพ์(วิ)', 'ออกจากหน้าจอ(ครั้ง)', 'ออกจากหน้าจอ(วิ)',
    'กดคีย์', 'แป้นแอป', 'วาง', 'ตัวอักษรพรวดสูงสุด', 'ช่องทาง', 'ดูเฉลยก่อนส่ง', 'เปิดอ่านความรู้ในครั้งนี้', 'อ่านความรู้(วิ)', 'เคยเปิดความรู้ก่อนหน้า', 'ธงเตือน',
  ]
  const sec = (v?: number | null) => (v === null || v === undefined ? '' : Math.round(v / 100) / 10)
  const out: (string | number)[][] = [head]
  rows.forEach((a) => {
    const u = ctx.userById.get(String(a.user_id)) || {}
    const p = ctx.problemById.get(String(a.problem_id)) || {}
    const setId = String(a.set_id ?? p.set_id ?? '')
    out.push([
      u.display_name || '', u.username || '', u.group_name || 'ทั่วไป',
      localDay(a.submitted_at), fmtClock(a.submitted_at),
      ctx.setTitleById.get(setId) || '', p.order_num ?? '', a.attempt_no,
      a.answer ?? '', p.correct_answer ?? '', a.is_correct ? 'ถูก' : 'ผิด', a.is_review ? 'ใช่' : '',
      sec(a.active_ms), sec(a.wall_ms), sec(a.first_input_ms), sec(a.typing_ms),
      a.hidden_count ?? '', sec(a.hidden_ms), a.keystrokes ?? '', a.keypad_taps ?? '', a.paste_count ?? '', a.max_jump ?? '',
      a.input_mode ?? '', a.viewed_solution_before ? 'ใช่' : '',
      a.knowledge_opened == null ? '' : a.knowledge_opened ? 'ใช่' : 'ไม่', a.knowledge_opened ? sec(a.knowledge_ms) : '', a.knowledge_before == null ? '' : a.knowledge_before ? 'ใช่' : 'ไม่',
      classifyAttempt(a).map((f) => FLAG_INFO[f].label).join(' | '),
    ])
  })
  return out
}
