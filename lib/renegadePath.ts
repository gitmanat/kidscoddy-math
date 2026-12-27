// =====================================================================
// 🌌 เส้นทางบำเพ็ญ "ฝืนลิขิตฟ้า ข้าขอเป็นเซียน" (Renegade Immortal / 仙逆 โดย เอ๋อเกิน)
//
// เริ่มเมื่อเด็กถึงจุดสูงสุดของสายเดิม (Lv.100 จักรพรรดิเซียนผู้อมตะ = XP สะสม 4,950)
// แล้วไต่ต่อเป็น "ขั้นบำเพ็ญ" ตามภพในเรื่อง ขั้นละอย่างน้อย 100 XP
//
// ✅ คำนวณจาก XP ล้วนๆ — ไม่ต้องแก้ฐานข้อมูล ไม่กระทบสูตรเลเวล floor(xp/50)+1 เดิม
// ✅ อยากปรับความยาก: แก้ xpPerStage ของแต่ละภพด้านล่างได้เลย (ต้อง ≥ 100)
//
// ที่มาของลำดับภพ: ระบบบำเพ็ญในนิยาย/อนิเมะ (14 ลำดับหลัก)
//   ก้าวแรก  : ควบแน่นลมปราณ → สร้างรากฐาน → ก่อจินตัน → ทารกวิญญาณ → หลอมวิญญาณเป็นเทพ → แปรวิญญาณ → ท้าชิงยอด
//   ก้าวที่สอง: หยินมายา → หยางเป็นรูป → ชำเลืองนิพพาน → ชำระนิพพาน → ทลายนิพพาน
//   ก้าวที่สาม: ภพห้วงว่าง (นิพพานว่างเปล่า / วิญญาณห้วงว่าง / ห้วงว่างลี้ลับ / ทัณฑ์ห้วงว่าง)
//   จุดสูงสุด : ย่ำเหยียบฟ้า
// ⚠️ แหล่งข้อมูลแฟนเรื่องเรียก "ก้าวที่สาม" ต่างกันเล็กน้อย — ชื่อไทยทั้งหมดเป็นคำแปลเพื่อให้เด็กอ่านง่าย แก้ได้ที่ไฟล์นี้ไฟล์เดียว
// =====================================================================

export const RI_START_XP = 4950 // = (100 - 1) * 50  → ถึง Lv.100 แล้วเริ่มสายใหม่
export const RI_MIN_XP_PER_STAGE = 100

export type RiStep = 'first' | 'second' | 'third' | 'peak'
export const RI_STEP_LABEL: Record<RiStep, string> = {
  first: 'ก้าวแรก',
  second: 'ก้าวที่สอง',
  third: 'ก้าวที่สาม',
  peak: 'จุดสูงสุดแห่งเส้นทาง',
}

export interface RiRealm {
  key: string
  emoji: string
  th: string // ชื่อภพ (ไทย)
  cn: string // อักษรจีน
  pinyin: string
  en: string
  step: RiStep
  stages: string[] // ชื่อขั้นย่อยในภพ
  xpPerStage: number // ต้อง ≥ 100
  story: string // ภพนี้คืออะไร (ตามเรื่อง)
  breakthrough: string // ข้อความตอนทะลวงเข้าสู่ภพนี้
}

const LAYERS_15 = Array.from({ length: 15 }, (_, i) => `ชั้น ${i + 1}`)
const FOUR = ['ระยะต้น', 'ระยะกลาง', 'ระยะปลาย', 'ขั้นสมบูรณ์']
const THREE = ['ระยะต้น', 'ระยะกลาง', 'ระยะปลาย']
const THREE_END = ['ระยะต้น', 'ระยะกลาง', 'ขั้นสมบูรณ์']

export const RI_REALMS: RiRealm[] = [
  {
    key: 'qi',
    emoji: '🌱',
    th: 'ควบแน่นลมปราณ',
    cn: '凝气',
    pinyin: 'níng qì',
    en: 'Qi Condensation',
    step: 'first',
    stages: LAYERS_15,
    xpPerStage: 100,
    story:
      'ขั้นแรกของผู้บำเพ็ญ ดูดซับปราณฟ้าดินเข้าสู่ร่างผ่าน 15 ชั้น หวังหลินถูกตัดสินว่าไร้พรสวรรค์ แต่ก็เข้าสำนักเหิงเยว่ได้อย่างหวุดหวิด — ทุกการบ้านที่ทำคือการฝึกฝนทีละวัน',
    breakthrough: 'ท่านก้าวเข้าสู่เส้นทางผู้บำเพ็ญแล้ว! เริ่มควบแน่นลมปราณเหมือนหวังหลินในวันแรก',
  },
  {
    key: 'foundation',
    emoji: '🪨',
    th: 'สถาปนารากฐาน',
    cn: '筑基',
    pinyin: 'zhù jī',
    en: 'Foundation Establishment',
    step: 'first',
    stages: FOUR,
    xpPerStage: 100,
    story: 'ปราณนิ่งสงบและมั่นคง ผู้บำเพ็ญในระดับนี้เป็นศิษย์สำคัญของสำนักแล้ว',
    breakthrough: 'ปราณตั้งมั่น! สถาปนารากฐานสำเร็จ ท่านกลายเป็นศิษย์สำคัญของสำนัก',
  },
  {
    key: 'core',
    emoji: '🟡',
    th: 'ก่อกำเนิดจินตัน',
    cn: '结丹',
    pinyin: 'jié dān',
    en: 'Core Formation',
    step: 'first',
    stages: FOUR,
    xpPerStage: 100,
    story: 'ปราณตกผลึกเป็นแก่นในตันเถียน ในขั้นนี้หวังหลินมีพลังมากพอจะล้างแค้นให้ครอบครัว',
    breakthrough: 'แก่นทองก่อตัวแล้ว! พลังของท่านเปลี่ยนไปอย่างสิ้นเชิง',
  },
  {
    key: 'nascent',
    emoji: '🔮',
    th: 'กำเนิดทารกวิญญาณ',
    cn: '元婴',
    pinyin: 'yuán yīng',
    en: 'Nascent Soul',
    step: 'first',
    stages: FOUR,
    xpPerStage: 100,
    story: 'ทุบแก่นให้เกิดเป็นทารกวิญญาณที่ออกจากร่างได้ นี่คือระดับของประมุขสำนัก',
    breakthrough: 'ทารกวิญญาณถือกำเนิด! ท่านเป็นผู้บำเพ็ญระดับประมุขสำนักแล้ว',
  },
  {
    key: 'soulform',
    emoji: '🌀',
    th: 'หลอมวิญญาณเป็นเทพ',
    cn: '化神',
    pinyin: 'huà shén',
    en: 'Soul Formation',
    step: 'first',
    stages: FOUR,
    xpPerStage: 120,
    story:
      'ทารกวิญญาณหลอมรวมกับผู้บำเพ็ญ เริ่มสัมผัสกฎของโลก (โดเมน) จุดโฟกัสเปลี่ยนจากร่างกายสู่จิตใจ ความแข็งแกร่งของแต่ละคนเริ่มต่างกันมาก',
    breakthrough: 'เริ่มเข้าใจกฎแห่งฟ้าดิน! จากนี้ต้องฝึกทั้งใจและปัญญา',
  },
  {
    key: 'soultrans',
    emoji: '🔄',
    th: 'แปรเปลี่ยนวิญญาณ',
    cn: '婴变',
    pinyin: 'yīng biàn',
    en: 'Soul Transformation',
    step: 'first',
    stages: FOUR,
    xpPerStage: 120,
    story: 'แปรเปลี่ยนวิญญาณของตนเอง เตรียมก้าวสู่ภพที่สูงกว่า',
    breakthrough: 'วิญญาณแปรเปลี่ยน! ประตูสู่ภพที่สูงกว่าเริ่มเปิดออก',
  },
  {
    key: 'ascendant',
    emoji: '🏔️',
    th: 'ท้าชิงยอดสูงสุด',
    cn: '问鼎',
    pinyin: 'wèn dǐng',
    en: 'Ascendant',
    step: 'first',
    stages: FOUR,
    xpPerStage: 120,
    story: 'จุดสูงสุดของก้าวแรก ผู้บำเพ็ญต้องทะลวงสู่ก้าวที่สอง ไม่เช่นนั้นจะสิ้นอายุขัย',
    breakthrough: 'ท่านยืนอยู่บนยอดของก้าวแรกแล้ว! ข้างหน้าคือก้าวที่สอง… หรือสิ้นอายุขัย',
  },
  {
    key: 'yin',
    emoji: '🌑',
    th: 'หยินมายา',
    cn: '阴虚',
    pinyin: 'yīn xū',
    en: 'Illusory Yin',
    step: 'second',
    stages: THREE,
    xpPerStage: 150,
    story: 'ก้าวที่สองเริ่มต้นที่นี่ — เข้าใจด้านหยิน (ด้านไร้รูป) ของการดำรงอยู่ของตน วิญญาณต้นกำเนิดเริ่มดูดกลืนพลังต้นกำเนิด',
    breakthrough: 'ทะลวงสู่ก้าวที่สอง! ท่านมองเห็นด้านที่ไร้รูปของตัวเอง',
  },
  {
    key: 'yang',
    emoji: '☀️',
    th: 'หยางเป็นรูป',
    cn: '阳实',
    pinyin: 'yáng shí',
    en: 'Corporeal Yang',
    step: 'second',
    stages: THREE,
    xpPerStage: 150,
    story: 'หลังหยินคือหยาง — ให้รูปแก่ความเข้าใจ ปราณสวรรค์ถูกแทนที่ด้วยพลังต้นกำเนิด',
    breakthrough: 'หยางก่อรูปแล้ว! พลังต้นกำเนิดเข้ามาแทนปราณสวรรค์',
  },
  {
    key: 'scryer',
    emoji: '👁️',
    th: 'ชำเลืองนิพพาน',
    cn: '窥涅',
    pinyin: 'kuī niè',
    en: 'Nirvana Scryer',
    step: 'second',
    stages: FOUR,
    xpPerStage: 200,
    story: 'ผู้บำเพ็ญชำเลืองเห็นนิพพาน — วัฏจักรของความตายและการเกิดใหม่',
    breakthrough: 'ท่านเห็นนิพพานแล้ว! วัฏจักรเกิด–ดับปรากฏต่อหน้า',
  },
  {
    key: 'cleanser',
    emoji: '💧',
    th: 'ชำระนิพพาน',
    cn: '净涅',
    pinyin: 'jìng niè',
    en: 'Nirvana Cleanser',
    step: 'second',
    stages: FOUR,
    xpPerStage: 200,
    story: 'ชำระวิญญาณผ่านวัฏจักรนั้น แล้วเข้าใกล้นิพพานยิ่งขึ้น',
    breakthrough: 'วิญญาณถูกชำระแล้ว! ท่านเข้าใกล้นิพพานอีกก้าว',
  },
  {
    key: 'shatterer',
    emoji: '💥',
    th: 'ทลายนิพพาน',
    cn: '碎涅',
    pinyin: 'suì niè',
    en: 'Nirvana Shatterer',
    step: 'second',
    stages: FOUR,
    xpPerStage: 200,
    story: 'จุดสูงสุดของก้าวที่สอง — ทลายนิพพานเพื่อหลุดพ้นจากมัน และเตรียมก้าวสู่ก้าวที่สาม',
    breakthrough: 'ทลายนิพพานสำเร็จ! ขอบฟ้าของก้าวที่สามอยู่ตรงหน้าแล้ว',
  },
  {
    key: 'voidnirvana',
    emoji: '🕳️',
    th: 'นิพพานว่างเปล่า',
    cn: '空涅',
    pinyin: 'kōng niè',
    en: 'Void Nirvana',
    step: 'third',
    stages: THREE,
    xpPerStage: 250,
    story: 'หลังผ่านทัณฑ์อันน่าสะพรึง ผู้บำเพ็ญก้าวสู่ภพที่มีเพียงไม่กี่ชีวิตในจักรวาลไปถึง — นี่คือก้าวแรกของก้าวที่สาม',
    breakthrough: 'ท่านผ่านทัณฑ์สวรรค์! ก้าวที่สามเปิดออก — ภพที่นับคนได้ทั้งจักรวาล',
  },
  {
    key: 'spiritvoid',
    emoji: '🌠',
    th: 'วิญญาณห้วงว่าง',
    cn: '空灵',
    pinyin: 'kōng líng',
    en: 'Spirit Void',
    step: 'third',
    stages: THREE,
    xpPerStage: 250,
    story: 'ภพห้วงว่างขั้นที่สอง ผู้ที่ไปถึงยิ่งหายากกว่าเดิม',
    breakthrough: 'ท่านทะลวงสู่วิญญาณห้วงว่าง! ผู้ไปถึงที่นี่หายากยิ่งกว่าเดิม',
  },
  {
    key: 'arcanevoid',
    emoji: '🎴',
    th: 'ห้วงว่างลี้ลับ',
    cn: '空玄',
    pinyin: 'kōng xuán',
    en: 'Arcane Void',
    step: 'third',
    stages: THREE,
    xpPerStage: 250,
    story: 'ภพห้วงว่างขั้นที่สาม ความลึกลับของฟ้าดินเปิดเผยแก่ผู้ที่เดินมาไกลเท่านั้น',
    breakthrough: 'ท่านก้าวสู่ห้วงว่างลี้ลับ! ความลับของฟ้าดินเปิดเผยแก่ท่าน',
  },
  {
    key: 'voidtribulant',
    emoji: '⚡',
    th: 'ทัณฑ์ห้วงว่าง',
    cn: '空劫',
    pinyin: 'kōng jié',
    en: 'Void Tribulant',
    step: 'third',
    stages: THREE,
    xpPerStage: 250,
    story: 'ภพสุดท้ายก่อนถึงยอดสูงสุด ต้องฝ่าทัณฑ์ที่ใหญ่หลวงกว่าทุกครั้งที่ผ่านมา',
    breakthrough: 'ท่านเผชิญทัณฑ์ห้วงว่าง! อีกเพียงก้าวเดียวก็ถึงยอดสูงสุดของเส้นทาง',
  },
  {
    key: 'trample',
    emoji: '☄️',
    th: 'ย่ำเหยียบฟ้า',
    cn: '踏天',
    pinyin: 'tà tiān',
    en: 'Heaven Trampling',
    step: 'peak',
    stages: THREE_END,
    xpPerStage: 500,
    story: 'ยอดสูงสุดของเส้นทางบำเพ็ญทั้งหมดในเรื่อง เป็นจุดสุดท้ายของการเดินทางของหวังหลิน — ผู้ที่ไม่ยอมก้มหัวให้ลิขิตฟ้า',
    breakthrough: 'ท่านย่ำเหยียบฟ้าได้แล้ว! ฝืนลิขิตฟ้าจนถึงที่สุดเหมือนหวังหลิน 🌌',
  },
]

// ---------------------------------------------------------------------
// ขั้นทั้งหมด (แบนราบ) + XP สะสม
// ---------------------------------------------------------------------
export interface RiStage {
  index: number
  realmIndex: number
  realm: RiRealm
  label: string // ชื่อขั้นย่อย เช่น "ชั้น 7" / "ระยะกลาง"
  title: string // ฉายาเต็ม เช่น "🌱 ควบแน่นลมปราณ ชั้น 7"
  cost: number // XP ที่ต้องใช้ในขั้นนี้
  from: number // XP สัมพัทธ์ (นับจาก RI_START_XP) ที่เริ่มขั้นนี้
  to: number
  startXp: number // XP สะสมรวมที่เริ่มขั้นนี้
  isFirstOfRealm: boolean
  isLastOfRealm: boolean
}

export const RI_STAGES: RiStage[] = (() => {
  const out: RiStage[] = []
  let acc = 0
  RI_REALMS.forEach((realm, realmIndex) => {
    const cost = Math.max(RI_MIN_XP_PER_STAGE, realm.xpPerStage)
    realm.stages.forEach((label, i) => {
      out.push({
        index: out.length,
        realmIndex,
        realm,
        label,
        title: `${realm.emoji} ${realm.th} ${label}`,
        cost,
        from: acc,
        to: acc + cost,
        startXp: RI_START_XP + acc,
        isFirstOfRealm: i === 0,
        isLastOfRealm: i === realm.stages.length - 1,
      })
      acc += cost
    })
  })
  return out
})()

export const RI_TOTAL_XP = RI_STAGES[RI_STAGES.length - 1].to // XP ทั้งหมดที่ต้องใช้จนจบเส้นทาง
export const RI_FINAL_XP = RI_START_XP + RI_TOTAL_XP

export interface RiProgress {
  stage: RiStage
  next: RiStage | null
  xpInto: number // XP ที่สะสมในขั้นปัจจุบัน
  xpToNext: number // XP ที่ขาดอีกเพื่อเลื่อนขั้น
  pct: number // % ในขั้นปัจจุบัน
  totalPct: number // % ของทั้งเส้นทาง
  maxed: boolean
}

/** XP < 4,950 → null (ยังอยู่สายเดิม) */
export function getRiProgress(xp: number | null | undefined): RiProgress | null {
  const x = Math.floor(Number(xp) || 0)
  if (x < RI_START_XP) return null
  const rel = x - RI_START_XP
  if (rel >= RI_TOTAL_XP) {
    const last = RI_STAGES[RI_STAGES.length - 1]
    return { stage: last, next: null, xpInto: last.cost, xpToNext: 0, pct: 100, totalPct: 100, maxed: true }
  }
  const stage = RI_STAGES.find((s) => rel >= s.from && rel < s.to)!
  const xpInto = rel - stage.from
  return {
    stage,
    next: RI_STAGES[stage.index + 1] || null,
    xpInto,
    xpToNext: stage.cost - xpInto,
    pct: (xpInto / stage.cost) * 100,
    totalPct: (rel / RI_TOTAL_XP) * 100,
    maxed: false,
  }
}

/** ฉายาตาม XP (ใช้แทนฉายาตามเลเวลเมื่อ XP ≥ 4,950) */
export function getRiTitle(xp: number | null | undefined): string {
  const p = getRiProgress(xp)
  return p ? p.stage.title : ''
}

/** จำนวน XP รวมของแต่ละภพ (ไว้โชว์ในรายการ) */
export const riRealmTotalXp = (r: RiRealm) => r.stages.length * Math.max(RI_MIN_XP_PER_STAGE, r.xpPerStage)

export const RI_INTRO_STORY =
  'ท่านเดินมาถึงจุดสูงสุดของเส้นทางเซียนเดิมแล้ว — จักรพรรดิเซียนผู้อมตะ! แต่เส้นทางยังไม่จบ… ฟ้าลิขิตให้เดินต่อ และท่านจะ "ฝืนลิขิตฟ้า" ตามรอยหวังหลิน ศิษย์ที่ถูกตัดสินว่าไร้พรสวรรค์ แต่ด้วยความมุ่งมั่นไม่ยอมแพ้ก็ก้าวผ่านทุกภพ ' +
  'ทุก XP จากการทำการบ้านคือลมปราณที่ท่านสะสม ยิ่งขยัน ยิ่งทะลวงขั้นได้เร็ว!'
