/** ด่านแมปพิมพ์ไทย (slug ตรงกับตาราง blaster_sectors) */
import { SECTORS, type SectorCfg } from './content'

const BASE = Object.values(SECTORS).filter((s) => s.mode === 'drill').sort((a, b) => b.keys.length - a.keys.length)[0]
const LESSONS: [string, string][] = [
  ['ด ่', 'ดด ด่ ดด่ ด่ด ด่ดด่'],
  ['ก า', 'กา ดา กาก กาด ด่า ก่า'],
  ['ห ส', 'หา สา สาก หาด สาด ห่า'],
  ['ฟ ว', 'ฟา วาด หาว ดาว กาว สาว ว่าว'],
  ['เ ้', 'เก เก่า เสา ก้าว เก้า เว้า'],
  ['ง', 'กาง หาง ฟาง งา เก่ง ง่วง'],
  ['ะ ั', 'กะ วะ หัว วัด กัด หัก สั่ง'],
  ['พ ร', 'พา รา พระ รัก ราว พัด เรา'],
  ['ำ ี', 'ดำ กำ รำ สี พี่ ดี'],
  ['น ย', 'นา ยา นำ ยาย น้า ยัง'],
  ['ไ ๆ', 'ไก่ ไร่ ไหว ไส้ ไวๆ'],
  ['บ ล', 'บ้า ลา บัว ลำ เล่น บ้าน'],
  ['อ ิ', 'อา อิ กิน ดิน บิน อ่าง'],
  ['ท ม', 'ทา มา ทำ มี ม้า ทาน'],
  ['แ ื', 'แม่ แกะ มือ ยืน แดง แมว'],
  ['ป ใ', 'ปา ใบ ใน ปีน ใหม่'],
  ['ผ ฝ', 'ผม ฝา ผา ฝน ผัก ฝัน'],
  ['ค ต', 'ตา คน ค่า ตี เต่า'],
  ['จ ข', 'จาน ขา ข้าว ใจ ขิง'],
  ['ช ถ', 'ช้าง ชาม ถัง ถาม'],
  ['ภ ุ ึ', 'ภัย คุย ตึก ถุง ขุด'],
  ['Shift โ ธ ซ ศ', 'โรง ธง ศาลา ซอย โต'],
  ['Shift ู ฉ ฮ ์ ็ ๊ ๋ ญ ฤ', 'ปู ฉัน ฮา จันทร์ เย็น โต๊ะ ก๋ง ญาติ ฤดู'],
]

export const THAI_SECTORS: Record<string, SectorCfg> = {}
export const THAI_WORDS: Record<string, { en: string; th: string }[]> = {}
LESSONS.forEach(([name, list], i) => {
  const slug = `thai-${i + 1}`
  THAI_SECTORS[slug] = {
    ...BASE, no: 300 + i, title: `พิมพ์ไทย: ${name}`, codex: undefined, maxActive: 2, speed: 0.55, pace: 1.6,
    intro: 'พิมพ์คำภาษาไทยบนหุ่นเพื่อยิง ไม่ต้องเปลี่ยนภาษาของเครื่อง',
    stages: [1, 2].map((n) => ({ ...BASE.stages![0], count: 6, title: `คลื่นที่ ${n}`, text: name })),
  }
  THAI_WORDS[slug] = list.split(' ').map((w) => ({ en: w, th: '' }))
})
