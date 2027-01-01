/**
 * lib/blaster/content.ts — เนื้อหาและกฎของเกม MATH BLASTER 3D (ข้อมูลล้วน ไม่มี React/three)
 * เพิ่มด่านใหม่ = เพิ่ม SECTORS ที่นี่ + แถวใน blaster_sectors (blaster.sql)
 */

export type Kind = 'vertex' | 'edge' | 'face' | 'cell'
export type GuideMode = 'full' | 'dim' | 'off'



export const KIND_TH: Record<Kind, string> = { vertex: 'จุดยอด', edge: 'สัน', face: 'หน้า', cell: 'ช่อง' }
export const KIND_UNIT: Record<Kind, string> = { vertex: 'จุด', edge: 'เส้น', face: 'หน้า', cell: 'ช่อง' }
export const KIND_HINT: Record<Kind, string> = {
  vertex: 'จุดมุมที่เส้นขอบมาชนกัน',
  edge: 'เส้นขอบที่หน้าสองหน้ามาชนกัน',
  face: 'พื้นผิวเรียบแต่ละด้าน',
  cell: 'ช่องบนแท่ง',
}
export const KIND_HEX: Record<Kind, number> = { vertex: 0x22d3ee, edge: 0xfb923c, face: 0xe879f9, cell: 0xfde047 }
export const KIND_BORDER: Record<Kind, string> = { vertex: 'border-cyan-300', edge: 'border-orange-300', face: 'border-fuchsia-300', cell: 'border-yellow-300' }
export const KIND_DOT: Record<Kind, string> = { vertex: 'bg-cyan-300', edge: 'bg-orange-300', face: 'bg-fuchsia-300', cell: 'bg-yellow-300' }

/* ───────── แป้นพิมพ์: ตำแหน่งปุ่ม → นิ้ว (ใช้ KeyboardEvent.code จึงไม่ขึ้นกับภาษาที่เปิดอยู่) ───────── */
export const KB_ROWS: string[][] = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/'],
]
export const KEY_FINGER: Record<string, string> = {
  q: 'LP', a: 'LP', z: 'LP', w: 'LR', s: 'LR', x: 'LR', e: 'LM', d: 'LM', c: 'LM',
  r: 'LI', f: 'LI', v: 'LI', t: 'LI', g: 'LI', b: 'LI',
  y: 'RI', h: 'RI', n: 'RI', u: 'RI', j: 'RI', m: 'RI',
  i: 'RM', k: 'RM', ',': 'RM', o: 'RR', l: 'RR', '.': 'RR', p: 'RP', ';': 'RP', '/': 'RP',
}
export const FINGER_TH: Record<string, string> = { LP: 'นิ้วก้อยซ้าย', LR: 'นิ้วนางซ้าย', LM: 'นิ้วกลางซ้าย', LI: 'นิ้วชี้ซ้าย', RI: 'นิ้วชี้ขวา', RM: 'นิ้วกลางขวา', RR: 'นิ้วนางขวา', RP: 'นิ้วก้อยขวา' }
export const FINGER_COLOR: Record<string, string> = { LP: 'bg-rose-300', LR: 'bg-orange-300', LM: 'bg-yellow-300', LI: 'bg-lime-300', RI: 'bg-cyan-300', RM: 'bg-sky-300', RR: 'bg-violet-300', RP: 'bg-pink-300' }
export const CODE2KEY: Record<string, string> = { Semicolon: ';', Comma: ',', Period: '.', Slash: '/' }
for (const c of 'abcdefghijklmnopqrstuvwxyz') CODE2KEY['Key' + c.toUpperCase()] = c

/* ───────── รูปทรง ───────── */
export interface ShapeDef { id: string; th: string; V: number[][]; F: number[][] }
export const SHAPES: Record<string, ShapeDef> = {
  cube: {
    id: 'cube', th: 'ลูกบาศก์',
    V: [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
    F: [[0, 1, 5, 4], [3, 2, 6, 7], [0, 1, 2, 3], [4, 5, 6, 7], [0, 3, 7, 4], [1, 2, 6, 5]],
  },
  pyramid: {
    id: 'pyramid', th: 'พีระมิดฐานสี่เหลี่ยม',
    V: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [0, 1, 0]],
    F: [[0, 1, 2, 3], [0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]],
  },
  tetra: {
    id: 'tetra', th: 'พีระมิดฐานสามเหลี่ยม',
    V: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
    F: [[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]],
  },
  octa: {
    id: 'octa', th: 'ทรงแปดหน้า',
    V: [[1.2, 0, 0], [-1.2, 0, 0], [0, 1.2, 0], [0, -1.2, 0], [0, 0, 1.2], [0, 0, -1.2]],
    F: [[0, 2, 4], [0, 2, 5], [0, 3, 4], [0, 3, 5], [1, 2, 4], [1, 2, 5], [1, 3, 4], [1, 3, 5]],
  },
  prism: {
    id: 'prism', th: 'ปริซึมสามเหลี่ยม',
    V: [[-1, -1, -1], [1, -1, -1], [0, -1, 1], [-1, 1, -1], [1, 1, -1], [0, 1, 1]],
    F: [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [1, 2, 5, 4], [2, 0, 3, 5]],
  },
}

export function edgesOf(sh: ShapeDef): [number, number][] {
  const seen = new Set<string>()
  const out: [number, number][] = []
  for (const f of sh.F) {
    for (let i = 0; i < f.length; i++) {
      const a = f[i]
      const b = f[(i + 1) % f.length]
      const k = a < b ? `${a}-${b}` : `${b}-${a}`
      if (!seen.has(k)) { seen.add(k); out.push([a, b]) }
    }
  }
  return out
}

type V3 = [number, number, number]
interface El { kind: Kind; pos: V3; sides?: number }
export function elementsOf(sh: ShapeDef): { vertex: El[]; edge: El[]; face: El[] } {
  const mid = (idx: number[]): V3 => {
    const p: V3 = [0, 0, 0]
    for (const i of idx) { p[0] += sh.V[i][0]; p[1] += sh.V[i][1]; p[2] += sh.V[i][2] }
    return [p[0] / idx.length, p[1] / idx.length, p[2] / idx.length]
  }
  return {
    vertex: sh.V.map((v) => ({ kind: 'vertex' as Kind, pos: [v[0], v[1], v[2]] as V3 })),
    edge: edgesOf(sh).map((e) => ({ kind: 'edge' as Kind, pos: mid(e) })),
    face: sh.F.map((f) => ({ kind: 'face' as Kind, pos: mid(f), sides: f.length })),
  }
}

/* ───────── สมุดบันทึกอสูร (Codex): ข้อความสร้างจากรหัส จึงไม่ต้องเก็บข้อความในฐานข้อมูล ───────── */
export function codexText(id: string): string {
  const [a, b] = id.split('.')
  if (a === 'type') {
    const T: Record<string, string> = {
      bump: 'ปุ่ม F และ J มีขีดนูน ใช้คลำหาตำแหน่งเหย้าโดยไม่ต้องมองแป้น',
      mid: 'นิ้วกลางกด D (ซ้าย) และ K (ขวา) กดเสร็จแล้วกลับมาวางที่แถวเหย้าเสมอ',
      ring: 'นิ้วนางกด S (ซ้าย) และ L (ขวา)',
      pinky: 'นิ้วก้อยกด A (ซ้าย) และ ; (ขวา) ซึ่งเป็นปุ่มสุดขอบของแถวเหย้า',
      reach: 'นิ้วชี้เอื้อมไปกด G (ซ้าย) และ H (ขวา) แล้วรีบกลับมาวางที่ F และ J',
      home: 'แถวเหย้า A S D F J K L ; คือบ้านของนิ้วทั้งแปด พิมพ์เสร็จให้กลับมาวางที่นี่เสมอ',
    }
    return T[b] || id
  }
  if (a === 'prime') {
    if (b === 'def') return 'จำนวนเฉพาะ คือจำนวนนับที่มากกว่า 1 และหารลงตัวเพียง 1 กับตัวมันเอง'
    if (b === 'two') return '2 เป็นจำนวนเฉพาะที่เป็นเลขคู่เพียงตัวเดียว'
    if (b === 'list') return `จำนวนเฉพาะไม่เกิน 30 มี 10 ตัว: ${primesIn(2, 30).join(' ')}`
  }
  if (a === 'bar') {
    if (b.startsWith('gt')) { const n = Number(b.slice(2)); return `ช่องที่มากกว่า ${n / 10} มี ${10 - n} ช่อง จาก 10 ช่อง` }
    const n = Number(b)
    return `${n / 10} = ${n}/10 คือ ${n} ช่อง จาก 10 ช่อง`
  }
  const sh = SHAPES[a]
  if (!sh) return id
  const e = elementsOf(sh)
  if (b === 'V') return `${sh.th} มี ${e.vertex.length} จุดยอด`
  if (b === 'E') return `${sh.th} มี ${e.edge.length} สัน`
  if (b === 'F') return `${sh.th} มี ${e.face.length} หน้า`
  if (b === 'f3') return `${sh.th} มีหน้าสามเหลี่ยม ${e.face.filter((f) => f.sides === 3).length} หน้า`
  if (b === 'f4') return `${sh.th} มีหน้าสี่เหลี่ยม ${e.face.filter((f) => f.sides === 4).length} หน้า`
  if (b === 'top') return `${sh.th} มีจุดยอดด้านบน ${e.vertex.filter((v) => v.pos[1] > 0.01).length} จุด`
  return id
}

/* ───────── กฎการรบและการสร้าง Wave ───────── */
export type Rule =
  | { t: 'kind'; kind: 'vertex' | 'edge' | 'face'; n: number }
  | { t: 'all'; kind: 'vertex' | 'edge' | 'face' }
  | { t: 'sides'; sides: 3 | 4 }
  | { t: 'top' }
  | { t: 'bar-eq'; n: number }
  | { t: 'bar-gt'; n: number }
export interface WaveSpec { shape?: string; rule: Rule; predict?: boolean }
export interface Marker { id: number; kind: Kind; pos: V3; letter: string; valid: boolean }
export interface PredictOpt { letter: string; label: string; correct: boolean }
export interface Wave {
  module: 'shape' | 'bar'
  shapeId?: string
  shapeTh: string
  rule: string
  legend: Kind[]
  markers: Marker[]
  ticks: { pos: V3; text: string }[]
  predict?: { question: string; options: PredictOpt[] }
  codexId: string
  validCount: number
}

const shuffle = <T,>(a: T[]): T[] => {
  const r = a.slice()
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]] }
  return r
}

function pickLetters(count: number, keys: string[], focus: string[]): string[] {
  const f = shuffle(focus.filter((k) => keys.includes(k)))
  const rest = shuffle(keys.filter((k) => !f.includes(k)))
  return shuffle([...f, ...rest].slice(0, count))
}

function makePredict(question: string, correct: number, keys: string[]): { question: string; options: PredictOpt[] } {
  const want = Math.min(3, keys.length)
  const cand: number[] = []
  for (const d of [1, -1, 2, -2, 3, -3, 4]) { const v = correct + d; if (v >= 1 && !cand.includes(v)) cand.push(v) }
  const nums = shuffle([correct, ...cand.slice(0, want - 1)])
  const letters = shuffle(keys).slice(0, nums.length)
  return { question, options: nums.map((n, i) => ({ letter: letters[i], label: String(n), correct: n === correct })) }
}

export function buildWave(spec: WaveSpec, keys: string[], focus: string[]): Wave {
  const cap = Math.min(keys.length, 10)
  const r = spec.rule

  /* ----- แท่งทศนิยม (10 ช่อง) ----- */
  if (r.t === 'bar-eq' || r.t === 'bar-gt') {
    const cellX = (i: number) => (i - 4.5) * 0.5
    const idxs = Array.from({ length: 10 }, (_, i) => i)
    const validIdx = r.t === 'bar-eq' ? idxs.filter((i) => i < r.n) : idxs.filter((i) => i >= r.n)
    const poolIdx = shuffle(idxs.filter((i) => !validIdx.includes(i)))
    if (validIdx.length > cap) throw new Error('bar rule needs more keys')
    const chosen = [...validIdx, ...poolIdx.slice(0, Math.max(1, cap - validIdx.length))]
    const letters = pickLetters(chosen.length, keys, focus)
    const markers: Marker[] = chosen.map((i, k) => ({ id: k, kind: 'cell', pos: [cellX(i), 0, 0.3], letter: letters[k], valid: validIdx.includes(i) }))
    const ticks = idxs.map((i) => ({ pos: [cellX(i), -0.62, 0] as V3, text: i === 9 ? '1.0' : String((i + 1) / 10) }))
    const text = r.t === 'bar-eq' ? `ยิงช่องที่รวมกันได้ ${r.n / 10} (= ${r.n}/10) ดูตัวเลขใต้แท่ง` : `ยิงช่องที่อยู่เหนือ ${r.n / 10} ขึ้นไป (มากกว่า ${r.n / 10}) ดูตัวเลขใต้แท่ง`
    return {
      module: 'bar', shapeTh: 'แท่งทศนิยม', rule: text, legend: ['cell'], markers, ticks,
      predict: spec.predict && r.t === 'bar-eq' ? makePredict(`ต้องยิงกี่ช่อง จึงจะรวมกันได้ ${r.n / 10}?`, r.n, keys) : undefined,
      codexId: r.t === 'bar-eq' ? `bar.${r.n}` : `bar.gt${r.n}`, validCount: validIdx.length,
    }
  }

  /* ----- รูปทรง 3 มิติ ----- */
  const sh = SHAPES[spec.shape || 'cube']
  const el = elementsOf(sh)
  const all = [...el.vertex, ...el.edge, ...el.face]
  let valid: El[] = []
  let pool: El[] = []
  let text = ''
  let codexId = ''
  let predict: Wave['predict']
  let decoyN = 2
  if (r.t === 'kind') {
    valid = shuffle(el[r.kind]).slice(0, r.n)
    pool = all.filter((x) => x.kind !== r.kind)
    decoyN = cap - valid.length
    text = `ยิงเฉพาะ “${KIND_TH[r.kind]}” (${KIND_HINT[r.kind]}) — ห้ามยิงอย่างอื่น`
    codexId = `${sh.id}.${r.kind === 'vertex' ? 'V' : r.kind === 'edge' ? 'E' : 'F'}`
  } else if (r.t === 'all') {
    valid = el[r.kind].slice()
    pool = all.filter((x) => x.kind !== r.kind)
    text = `ยิง “${KIND_TH[r.kind]}” ทุกอันของ${sh.th}ให้ครบ`
    codexId = `${sh.id}.${r.kind === 'vertex' ? 'V' : r.kind === 'edge' ? 'E' : 'F'}`
    if (spec.predict) predict = makePredict(`${sh.th}มี${KIND_TH[r.kind]}กี่${KIND_UNIT[r.kind]}?`, valid.length, keys)
  } else if (r.t === 'sides') {
    valid = el.face.filter((f) => f.sides === r.sides)
    pool = el.face.filter((f) => f.sides !== r.sides)
    decoyN = cap - valid.length
    text = `ยิงเฉพาะ “หน้าที่เป็นรูป${r.sides === 3 ? 'สามเหลี่ยม' : 'สี่เหลี่ยม'}”`
    codexId = `${sh.id}.f${r.sides}`
  } else {
    valid = el.vertex.filter((v) => v.pos[1] > 0.01)
    pool = el.vertex.filter((v) => v.pos[1] <= 0.01)
    decoyN = 2
    text = 'ยิงเฉพาะ “จุดยอดที่อยู่ด้านบน”'
    codexId = `${sh.id}.top`
  }
  if (valid.length > cap) throw new Error(`rule needs ${valid.length} keys but only ${cap}`)
  const decoys = shuffle(pool).slice(0, Math.max(0, Math.min(decoyN, cap - valid.length, pool.length)))
  const picked = [...valid.map((v) => ({ v, ok: true })), ...decoys.map((v) => ({ v, ok: false }))]
  const letters = pickLetters(picked.length, keys, focus)
  const markers: Marker[] = picked.map((p, i) => ({ id: i, kind: p.v.kind, pos: p.v.pos, letter: letters[i], valid: p.ok }))
  const legend = Array.from(new Set(markers.map((m) => m.kind)))
  return { module: 'shape', shapeId: sh.id, shapeTh: sh.th, rule: text, legend, markers, ticks: [], predict, codexId, validCount: valid.length }
}

/* ───────── ด่าน (Sector) ───────── */
export interface NumStage {
  kind: 'letters' | 'numbers' | 'pattern' | 'mix' | 'words'
  count: number
  min: number
  max: number
  sheet: boolean // แสดงตารางช่วยจำจำนวนเฉพาะ
  title: string
  text: string
}
export const isPrime = (n: number): boolean => {
  if (n < 2) return false
  for (let i = 2; i * i <= n; i++) if (n % i === 0) return false
  return true
}
export const primesIn = (min: number, max: number): number[] => Array.from({ length: max - min + 1 }, (_, i) => min + i).filter(isPrime)
export const compositesIn = (min: number, max: number): number[] => Array.from({ length: max - min + 1 }, (_, i) => min + i).filter((n) => n >= 2 && !isPrime(n))
/** คำอธิบายสั้นๆ หลังตอบ/พลาด เพื่อให้เห็น "เหตุผล" ไม่ใช่แค่ถูกผิด */
export function primeWhy(n: number): string {
  if (isPrime(n)) return `${n} เป็นจำนวนเฉพาะ: หารลงตัวแค่ 1 กับ ${n}`
  let d = 2
  while (n % d !== 0) d++
  return `${n} ไม่ใช่จำนวนเฉพาะ: ${n} = ${d} × ${n / d}`
}

/* ───────── โรงเรียนนักบิน: ตัวสร้างข้อความฝึกพิมพ์ (ไม่เกี่ยวกับคณิต) ───────── */
export const WORDS: string[] = [
  'all', 'add', 'ads', 'ask', 'asks', 'dad', 'dads', 'fad', 'fads', 'fall', 'falls', 'flag', 'flags', 'flask', 'flasks', 'gas', 'gash', 'gal',
  'glad', 'glass', 'had', 'hag', 'hall', 'halls', 'half', 'has', 'hash', 'lad', 'lads', 'lag', 'lass', 'sad', 'sag', 'salad', 'salads', 'sash',
  'shall', 'slash', 'flash', 'dash', 'jag', 'haha', 'alfalfa', 'sass', 'lash', 'gasp',
].filter((w) => !w.includes('p'))
const noTriple = (str: string) => !/(.)\1\1/.test(str)
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)]
export function wordsFor(keys: string[], min: number, max: number): string[] {
  return WORDS.filter((w) => w.length >= min && w.length <= max && [...w].every((c) => keys.includes(c)))
}
/** ช่วงปุ่มใหม่: ซ้ำปุ่มใหม่ 2 ตัวสลับกัน เช่น ff jj fj jf (เหมือนบทเรียนปุ่มใหม่ของ typingstudy) */
export function patternFor(newKeys: string[], min: number, max: number): string {
  const [a, b] = [newKeys[0], newKeys[1] ?? newKeys[0]]
  const len = min + Math.floor(Math.random() * (max - min + 1))
  const opts = [a.repeat(len), b.repeat(len), (a + b).repeat(Math.ceil(len / 2)).slice(0, len), (b + a).repeat(Math.ceil(len / 2)).slice(0, len), (a + a + b + b).repeat(Math.ceil(len / 4)).slice(0, len), (b + b + a + a).repeat(Math.ceil(len / 4)).slice(0, len)]
  return pick(opts.filter(noTriple).length ? opts.filter(noTriple) : opts)
}
/** ช่วงผสม: สุ่มจากปุ่มที่เรียนแล้ว ให้มีปุ่มใหม่อย่างน้อย 1 ตัว และสลับมือซ้าย/ขวา */
export function mixFor(keys: string[], newKeys: string[], min: number, max: number): string {
  const len = min + Math.floor(Math.random() * (max - min + 1))
  for (let tries = 0; tries < 50; tries++) {
    let out = ''
    for (let i = 0; i < len; i++) out += pick(i === 0 && Math.random() < 0.6 ? newKeys : keys)
    if (noTriple(out) && newKeys.some((k) => out.includes(k)) && new Set(out).size >= Math.min(2, keys.length)) return out
  }
  return newKeys[0].repeat(len)
}

export interface SectorCfg {
  mode?: 'numbers' | 'drill'
  stages?: NumStage[]
  intro?: string
  codex?: string
  speed?: number // คูณความเร็วปีศาจ (ค่าเริ่ม 1)
  pace?: number // คูณช่วงห่างระหว่างตัว (มาก = ช้า)
  maxActive?: number
  tips?: string[]
  slug: string
  no: number
  title: string
  newKeys: string[]
  keys: string[]
  guide: GuideMode
  warmup: number
  waves: WaveSpec[]
}
const K1 = ['f', 'j']
const K2 = [...K1, 'd', 'k']
const K3 = [...K2, 's', 'l']
const K4 = [...K3, 'a', ';']
const K5 = [...K4, 'g', 'h']
export const SECTORS: Record<string, SectorCfg> = {
  /* ───────── โรงเรียนนักบิน (ฝึกพิมพ์ล้วน เริ่มจากศูนย์) ───────── */
  'academy-1': {
    slug: 'academy-1', no: 1, title: 'บทที่ 1: นิ้วชี้ F และ J', newKeys: ['f', 'j'], keys: K1, guide: 'full', warmup: 0, waves: [], mode: 'drill', codex: 'type.bump',
    speed: 0.8, pace: 1.5, maxActive: 2,
    intro: 'ยินดีต้อนรับนักบินใหม่! พิมพ์ตัวอักษรบนปีศาจตามลำดับเพื่อยิง ปีศาจที่อยู่หน้าสุดคือเป้าหมาย ตัวอักษรที่ต้องกดต่อไปจะสว่างบนแป้นด้านล่าง',
    tips: ['นั่งหลังตรง ข้อศอกงอเล็กน้อย', 'วางนิ้วชี้ซ้ายบน F และนิ้วชี้ขวาบน J (คลำหาขีดนูน)', 'นิ้วโป้งวางที่แป้น Space ไม่ต้องมองแป้น มองที่จอ'],
    stages: [
      { kind: 'pattern', count: 10, min: 2, max: 2, sheet: false, title: 'ช่วงที่ 1: ปุ่มใหม่ F และ J', text: 'พิมพ์ทีละตัว: F ใช้นิ้วชี้ซ้าย • J ใช้นิ้วชี้ขวา' },
      { kind: 'pattern', count: 10, min: 3, max: 4, sheet: false, title: 'ช่วงที่ 2: สลับมือ', text: 'สลับมือซ้าย-ขวาให้เป็นจังหวะ' },
      { kind: 'pattern', count: 10, min: 4, max: 6, sheet: false, title: 'ช่วงที่ 3: ต่อเนื่อง', text: 'พิมพ์ให้แม่นก่อน ความเร็วจะตามมาเอง' },
    ],
  },
  'academy-2': {
    slug: 'academy-2', no: 2, title: 'บทที่ 2: นิ้วกลาง D และ K', newKeys: ['d', 'k'], keys: K2, guide: 'full', warmup: 0, waves: [], mode: 'drill', codex: 'type.mid',
    speed: 0.9, pace: 1.35, maxActive: 2,
    intro: 'เพิ่มนิ้วกลาง: D (ซ้าย) และ K (ขวา) กดเสร็จแล้วให้นิ้วกลับมาวางที่แถวเหย้าทุกครั้ง',
    stages: [
      { kind: 'pattern', count: 10, min: 2, max: 3, sheet: false, title: 'ช่วงที่ 1: ปุ่มใหม่ D และ K', text: 'D ใช้นิ้วกลางซ้าย • K ใช้นิ้วกลางขวา' },
      { kind: 'mix', count: 12, min: 3, max: 4, sheet: false, title: 'ช่วงที่ 2: ผสมกับ F และ J', text: 'ปุ่มที่เรียนแล้วมาผสมกัน' },
      { kind: 'mix', count: 12, min: 4, max: 6, sheet: false, title: 'ช่วงที่ 3: ต่อเนื่อง', text: 'แม่นก่อน เร็วทีหลัง' },
    ],
  },
  'academy-3': {
    slug: 'academy-3', no: 3, title: 'บทที่ 3: นิ้วนาง S และ L', newKeys: ['s', 'l'], keys: K3, guide: 'full', warmup: 0, waves: [], mode: 'drill', codex: 'type.ring',
    speed: 1.0, pace: 1.25, maxActive: 2,
    intro: 'เพิ่มนิ้วนาง: S (ซ้าย) และ L (ขวา) นิ้วนางมักอ่อนแรง ลองพิมพ์ช้าๆ ให้แม่นก่อน',
    stages: [
      { kind: 'pattern', count: 10, min: 2, max: 3, sheet: false, title: 'ช่วงที่ 1: ปุ่มใหม่ S และ L', text: 'S ใช้นิ้วนางซ้าย • L ใช้นิ้วนางขวา' },
      { kind: 'mix', count: 12, min: 3, max: 5, sheet: false, title: 'ช่วงที่ 2: ผสมปุ่ม', text: 'ปุ่มทั้งหมดที่เรียนแล้ว' },
      { kind: 'mix', count: 12, min: 4, max: 6, sheet: false, title: 'ช่วงที่ 3: ต่อเนื่อง', text: 'จังหวะสม่ำเสมอสำคัญกว่าความเร็ว' },
    ],
  },
  'academy-4': {
    slug: 'academy-4', no: 4, title: 'บทที่ 4: นิ้วก้อย A และ ;', newKeys: ['a', ';'], keys: K4, guide: 'full', warmup: 0, waves: [], mode: 'drill', codex: 'type.pinky',
    speed: 1.05, pace: 1.2, maxActive: 3,
    intro: 'เพิ่มนิ้วก้อย: A (ซ้าย) และ ; (ขวา) ครบแถวเหย้าหลักแล้ว ช่วงสุดท้ายมีคำจริงให้พิมพ์ด้วย',
    stages: [
      { kind: 'pattern', count: 10, min: 2, max: 3, sheet: false, title: 'ช่วงที่ 1: ปุ่มใหม่ A และ ;', text: 'A ใช้นิ้วก้อยซ้าย • ; ใช้นิ้วก้อยขวา' },
      { kind: 'mix', count: 12, min: 3, max: 5, sheet: false, title: 'ช่วงที่ 2: ผสมปุ่ม', text: 'ปุ่มแถวเหย้าที่เรียนแล้ว' },
      { kind: 'words', count: 12, min: 3, max: 6, sheet: false, title: 'ช่วงที่ 3: คำจริง', text: 'ask, sad, fall, salad ... พิมพ์เป็นคำ' },
    ],
  },
  'academy-5': {
    slug: 'academy-5', no: 5, title: 'บทที่ 5: นิ้วชี้เอื้อม G และ H', newKeys: ['g', 'h'], keys: K5, guide: 'full', warmup: 0, waves: [], mode: 'drill', codex: 'type.reach',
    speed: 1.1, pace: 1.15, maxActive: 3,
    intro: 'นิ้วชี้เอื้อมไปกด G (ซ้าย) และ H (ขวา) แล้วรีบกลับมาวางที่ F และ J',
    stages: [
      { kind: 'pattern', count: 10, min: 2, max: 3, sheet: false, title: 'ช่วงที่ 1: ปุ่มใหม่ G และ H', text: 'เอื้อมนิ้วชี้ไปกด แล้วกลับมาวางที่ F และ J' },
      { kind: 'mix', count: 12, min: 3, max: 5, sheet: false, title: 'ช่วงที่ 2: ผสมปุ่ม', text: 'ปุ่มทั้งแถวเหย้า' },
      { kind: 'words', count: 12, min: 3, max: 6, sheet: false, title: 'ช่วงที่ 3: คำจริง', text: 'glad, flag, half, glass, flash ...' },
    ],
  },
  'academy-6': {
    slug: 'academy-6', no: 6, title: 'บทที่ 6: รวมแถวเหย้า', newKeys: ['g', 'h'], keys: K5, guide: 'dim', warmup: 0, waves: [], mode: 'drill', codex: 'type.home',
    speed: 1.25, pace: 1.0, maxActive: 3,
    intro: 'บททบทวนรวมแถวเหย้า A S D F G H J K L ; ปีศาจเร็วขึ้นเล็กน้อย แป้นบนจอจางลง ลองพิมพ์โดยไม่ต้องก้มมองแป้น',
    stages: [
      { kind: 'mix', count: 14, min: 4, max: 6, sheet: false, title: 'ช่วงที่ 1: สุ่มปุ่มทั้งแถว', text: 'ทุกปุ่มในแถวเหย้า' },
      { kind: 'words', count: 14, min: 3, max: 5, sheet: false, title: 'ช่วงที่ 2: คำสั้น', text: 'คำจริงสั้นๆ' },
      { kind: 'words', count: 14, min: 4, max: 7, sheet: false, title: 'ช่วงที่ 3: คำยาว', text: 'salad, glass, flasks, alfalfa ...' },
    ],
  },

  'blaster-n1': {
    slug: 'blaster-n1', no: 1, title: 'Sector 1: ปีศาจจำนวนเฉพาะ F และ J', newKeys: ['f', 'j'], keys: K1, guide: 'full', warmup: 0, waves: [],
    mode: 'numbers',
    intro: 'ปีศาจตัวเลขลอยมาเป็นแถว! ยิงตัวที่อยู่หน้าสุดเสมอ • ถ้าเป็นจำนวนเฉพาะ กด J (นิ้วชี้ขวา กระบอกขวา) • ถ้าไม่ใช่ กด F (นิ้วชี้ซ้าย กระบอกซ้าย)',
    stages: [
      { kind: 'letters', count: 16, min: 0, max: 0, sheet: false, title: 'ช่วงที่ 1: อุ่นนิ้ว', text: 'พิมพ์ตัวอักษรบนปีศาจ: F ใช้นิ้วชี้ซ้าย • J ใช้นิ้วชี้ขวา สลับมือไปเรื่อยๆ' },
      { kind: 'numbers', count: 24, min: 2, max: 20, sheet: true, title: 'ช่วงที่ 2: จำนวนเฉพาะหรือไม่?', text: 'จำนวนเฉพาะ = หารลงตัวเพียง 1 กับตัวมันเอง → กด J • ถ้าไม่ใช่ → กด F (ดูตารางช่วยจำ)' },
      { kind: 'numbers', count: 20, min: 2, max: 30, sheet: false, title: 'ช่วงที่ 3: ไม่มีตัวช่วย', text: 'ตารางช่วยจำหายไปแล้ว ใช้ความเข้าใจของคุณ J = จำนวนเฉพาะ • F = ไม่ใช่' },
    ],
  },
  'blaster-s1': {
    slug: 'blaster-s1', no: 2, title: 'Sector 2: รูปทรงกับ F และ J', newKeys: ['f', 'j'], keys: K1, guide: 'full', warmup: 8,
    waves: [
      { shape: 'cube', rule: { t: 'kind', kind: 'vertex', n: 1 } },
      { shape: 'pyramid', rule: { t: 'kind', kind: 'face', n: 1 } },
      { rule: { t: 'bar-eq', n: 1 } },
      { shape: 'tetra', rule: { t: 'kind', kind: 'edge', n: 1 } },
      { shape: 'octa', rule: { t: 'kind', kind: 'vertex', n: 1 } },
    ],
  },
  'blaster-s2': {
    slug: 'blaster-s2', no: 3, title: 'Sector 3: นิ้วกลาง D และ K', newKeys: ['d', 'k'], keys: K2, guide: 'full', warmup: 8,
    waves: [
      { shape: 'cube', rule: { t: 'kind', kind: 'vertex', n: 2 } },
      { shape: 'pyramid', rule: { t: 'kind', kind: 'edge', n: 2 } },
      { rule: { t: 'bar-eq', n: 2 } },
      { shape: 'octa', rule: { t: 'kind', kind: 'face', n: 2 } },
      { rule: { t: 'bar-gt', n: 7 } },
    ],
  },
  'blaster-s3': {
    slug: 'blaster-s3', no: 4, title: 'Sector 4: นิ้วนาง S และ L', newKeys: ['s', 'l'], keys: K3, guide: 'dim', warmup: 10,
    waves: [
      { shape: 'pyramid', rule: { t: 'sides', sides: 3 } },
      { shape: 'prism', rule: { t: 'sides', sides: 4 } },
      { shape: 'tetra', rule: { t: 'all', kind: 'vertex' }, predict: true },
      { rule: { t: 'bar-eq', n: 3 }, predict: true },
      { shape: 'cube', rule: { t: 'top' } },
    ],
  },
  'blaster-s4': {
    slug: 'blaster-s4', no: 5, title: 'Sector 5: ครบแถวเหย้า A ;', newKeys: ['a', ';'], keys: K4, guide: 'dim', warmup: 10,
    waves: [
      { shape: 'cube', rule: { t: 'all', kind: 'vertex' }, predict: true },
      { shape: 'pyramid', rule: { t: 'all', kind: 'vertex' }, predict: true },
      { shape: 'prism', rule: { t: 'all', kind: 'vertex' }, predict: true },
      { rule: { t: 'bar-eq', n: 5 }, predict: true },
      { shape: 'octa', rule: { t: 'all', kind: 'face' }, predict: true },
      { shape: 'prism', rule: { t: 'sides', sides: 3 } },
    ],
  },
  'blaster-s5': {
    slug: 'blaster-s5', no: 6, title: 'Sector 6: นิ้วชี้เอื้อม G และ H', newKeys: ['g', 'h'], keys: K5, guide: 'off', warmup: 10,
    waves: [
      { shape: 'pyramid', rule: { t: 'all', kind: 'edge' }, predict: true },
      { shape: 'prism', rule: { t: 'all', kind: 'edge' }, predict: true },
      { shape: 'octa', rule: { t: 'all', kind: 'vertex' }, predict: true },
      { rule: { t: 'bar-gt', n: 4 } },
      { shape: 'cube', rule: { t: 'kind', kind: 'edge', n: 4 } },
      { shape: 'tetra', rule: { t: 'all', kind: 'edge' }, predict: true },
    ],
  },
}

export interface SortieStats {
  hits: number
  wave_hits: number
  concept: number
  typo: number
  miss: number
  pred_total: number
  pred_correct: number
  waves_total: number
  waves_cleared: number
  shield_left: number
  duration_ms: number
  max_combo: number
  key_stats: Record<string, { h: number; m: number }>
  codex: string[]
  practice: boolean
  guide: GuideMode
  rank?: 'S' | 'A' | 'B' | 'C'
  streak_max?: number
}
