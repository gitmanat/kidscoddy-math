'use client'

/** โรงเรียนนักบิน: ฝึกคำศัพท์ ป.4–ป.6 เตรียมสอบเข้า ม.1 */
import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import { SECTORS, type GuideMode } from '@/lib/blaster/content'

const CorridorGame = dynamic(() => import('./CorridorGame'), { ssr: false })

type Word = { en: string; th: string; cat: number }
type Save = { stars: Record<string, number>; weak: string[] }
type Flight = { id: string; title: string; words: Word[]; no: number; n: number; state: 'brief' | 'play' | 'done'; pct: number; failed: boolean }
type Prefs = { guide: GuideMode | 'auto'; practice: boolean; sound: boolean; reduceMotion: boolean }

const CATS: [string, string, string][] = [
  ['🏫', 'โรงเรียน', 'subject:วิชา|homework:การบ้าน|library:ห้องสมุด|classroom:ห้องเรียน|science:วิทยาศาสตร์|history:ประวัติศาสตร์|dictionary:พจนานุกรม|ruler:ไม้บรรทัด|eraser:ยางลบ|scissors:กรรไกร|student:นักเรียน|lesson:บทเรียน|examination:การสอบ|answer:คำตอบ|question:คำถาม|knowledge:ความรู้|principal:ผู้อำนวยการ|uniform:เครื่องแบบ|canteen:โรงอาหาร|playground:สนามเด็กเล่น|notebook:สมุด|holiday:วันหยุด|practice:ฝึกฝน|explain:อธิบาย'],
  ['👨‍👩‍👧', 'ครอบครัวและผู้คน', 'parents:พ่อแม่|grandfather:ปู่ หรือ ตา|grandmother:ย่า หรือ ยาย|uncle:ลุง หรือ อา (ชาย)|aunt:ป้า หรือ น้า (หญิง)|cousin:ลูกพี่ลูกน้อง|nephew:หลานชาย (ของลุงป้าน้าอา)|niece:หลานสาว (ของลุงป้าน้าอา)|daughter:ลูกสาว|son:ลูกชาย|neighbor:เพื่อนบ้าน|friend:เพื่อน|doctor:หมอ|nurse:พยาบาล|farmer:ชาวนา|police officer:ตำรวจ|soldier:ทหาร|engineer:วิศวกร|dentist:ทันตแพทย์|chef:พ่อครัว|firefighter:นักดับเพลิง|pilot:นักบิน|vet:สัตวแพทย์|merchant:พ่อค้าแม่ค้า'],
  ['🍎', 'อาหาร', 'vegetable:ผัก|fruit:ผลไม้|meat:เนื้อสัตว์|breakfast:อาหารเช้า|lunch:อาหารกลางวัน|dinner:อาหารเย็น|delicious:อร่อย|hungry:หิว|thirsty:กระหายน้ำ|sweet:หวาน|sour:เปรี้ยว|salty:เค็ม|bitter:ขม|spicy:เผ็ด|pineapple:สับปะรด|watermelon:แตงโม|cabbage:กะหล่ำปลี|garlic:กระเทียม|onion:หัวหอม|sugar:น้ำตาล|salt:เกลือ|beverage:เครื่องดื่ม|dessert:ของหวาน|recipe:สูตรอาหาร'],
  ['🐘', 'สัตว์และธรรมชาติ', 'forest:ป่าไม้|mountain:ภูเขา|river:แม่น้ำ|ocean:มหาสมุทร|island:เกาะ|waterfall:น้ำตก|desert:ทะเลทราย|valley:หุบเขา|insect:แมลง|butterfly:ผีเสื้อ|crocodile:จระเข้|buffalo:ควาย|monkey:ลิง|dolphin:โลมา|whale:วาฬ|mosquito:ยุง|squirrel:กระรอก|turtle:เต่า|leaf:ใบไม้|root:ราก|seed:เมล็ด|soil:ดิน|environment:สิ่งแวดล้อม|pollution:มลพิษ'],
  ['⛅', 'อากาศและเวลา', 'weather:สภาพอากาศ|season:ฤดูกาล|sunny:แดดออก|cloudy:มีเมฆมาก|rainy:ฝนตก|windy:ลมแรง|storm:พายุ|rainbow:รุ้งกินน้ำ|temperature:อุณหภูมิ|flood:น้ำท่วม|thunder:ฟ้าร้อง|lightning:ฟ้าแลบ|yesterday:เมื่อวาน|today:วันนี้|tomorrow:พรุ่งนี้|morning:ตอนเช้า|afternoon:ตอนบ่าย|evening:ตอนเย็น|midnight:เที่ยงคืน|week:สัปดาห์|month:เดือน|year:ปี|century:ศตวรรษ|calendar:ปฏิทิน'],
  ['🏥', 'ร่างกายและสุขภาพ', 'shoulder:ไหล่|elbow:ข้อศอก|knee:หัวเข่า|stomach:ท้อง|throat:ลำคอ|finger:นิ้วมือ|toe:นิ้วเท้า|tooth:ฟัน|tongue:ลิ้น|brain:สมอง|heart:หัวใจ|lung:ปอด|bone:กระดูก|blood:เลือด|skin:ผิวหนัง|headache:ปวดหัว|fever:ไข้|cough:ไอ|medicine:ยา|hospital:โรงพยาบาล|healthy:สุขภาพดี|exercise:ออกกำลังกาย|disease:โรค|injury:การบาดเจ็บ'],
  ['🗺️', 'สถานที่และการเดินทาง', 'airport:สนามบิน|station:สถานี|market:ตลาด|temple:วัด|museum:พิพิธภัณฑ์|bank:ธนาคาร|post office:ไปรษณีย์|bridge:สะพาน|village:หมู่บ้าน|province:จังหวัด|country:ประเทศ|capital:เมืองหลวง|bicycle:จักรยาน|airplane:เครื่องบิน|ticket:ตั๋ว|journey:การเดินทาง|map:แผนที่|left:ซ้าย|right:ขวา|straight:ตรงไป|near:ใกล้|far:ไกล|between:ระหว่าง|opposite:ตรงข้าม'],
  ['🏃', 'คำกริยาใช้บ่อย', 'arrive:มาถึง|leave:ออกจาก|borrow:ยืม|lend:ให้ยืม|buy:ซื้อ|sell:ขาย|bring:นำมา|choose:เลือก|decide:ตัดสินใจ|remember:จำได้|forget:ลืม|understand:เข้าใจ|believe:เชื่อ|invite:เชิญ|receive:ได้รับ|send:ส่ง|build:สร้าง|destroy:ทำลาย|protect:ปกป้อง|improve:ปรับปรุง|compare:เปรียบเทียบ|discover:ค้นพบ|prepare:เตรียม|follow:ทำตาม'],
  ['🎨', 'คำคุณศัพท์', 'beautiful:สวยงาม|ugly:น่าเกลียด|difficult:ยาก|easy:ง่าย|expensive:แพง|cheap:ราคาถูก|dangerous:อันตราย|safe:ปลอดภัย|heavy:หนัก|light:เบา|strong:แข็งแรง|weak:อ่อนแอ|careful:ระมัดระวัง|careless:สะเพร่า|brave:กล้าหาญ|afraid:กลัว|polite:สุภาพ|rude:หยาบคาย|diligent:ขยัน|lazy:ขี้เกียจ|famous:มีชื่อเสียง|important:สำคัญ|quiet:เงียบ|noisy:เสียงดัง'],
  ['🔤', 'คำเชื่อมและคำบอกความถี่', 'because:เพราะว่า|although:ถึงแม้ว่า|however:อย่างไรก็ตาม|therefore:ดังนั้น|but:แต่|or:หรือ|if:ถ้า|unless:เว้นแต่ว่า|while:ในขณะที่|before:ก่อน|after:หลังจาก|until:จนกระทั่ง|always:เสมอ|usually:โดยปกติ|often:บ่อยครั้ง|sometimes:บางครั้ง|never:ไม่เคย|already:เรียบร้อยแล้ว|yet:ยัง (ในประโยคปฏิเสธ)|almost:เกือบ|enough:เพียงพอ|together:ด้วยกัน|instead:แทนที่|also:อีกด้วย'],
]
const WORDS: Word[] = CATS.flatMap(([, , list], cat) => list.split('|').map((x) => { const [en, th] = x.split(':'); return { en, th, cat } }))
const RANKS: [number, string][] = [[70, 'กัปตัน'], [40, 'นักบิน'], [15, 'ผู้ช่วยนักบิน'], [0, 'นักเรียนการบิน']]
const shuffle = <T,>(a: T[]): T[] => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]] } return r }
/* ใช้ด่านพิมพ์ที่มีปุ่มครบที่สุดเป็นแม่แบบ */
const BASE = Object.values(SECTORS).filter((s) => s.mode === 'drill').sort((a, b) => b.keys.length - a.keys.length)[0]

export default function VocabAcademy({ userId, prefs }: { userId?: string; prefs: Prefs }) {
  const key = `vocab-v1-${userId ?? 'guest'}`
  const [save, setSave] = useState<Save>({ stars: {}, weak: [] })
  const [cat, setCat] = useState(0)
  const [recall, setRecall] = useState(false)
  const [flight, setFlight] = useState<Flight | null>(null)

  useEffect(() => {
    try { setSave({ stars: {}, weak: [], ...JSON.parse(localStorage.getItem(key) || '{}') }) } catch { /* เริ่มใหม่ */ }
  }, [key])
  const update = (f: (s: Save) => Save) => setSave((old) => {
    const s = f(old)
    try { localStorage.setItem(key, JSON.stringify(s)) } catch { /* เก็บไม่ได้ก็เล่นต่อ */ }
    return s
  })
  const start = (id: string, title: string, words: Word[], no: number) =>
    setFlight({ id, title, words, no, n: Date.now(), state: 'brief', pct: 0, failed: false })

  if (flight?.state === 'play') {
    const stage = BASE.stages![0]
    const count = Math.max(4, Math.min(8, flight.words.length))
    const sector = {
      ...BASE, no: flight.no, title: flight.title, codex: undefined, maxActive: 2, speed: recall ? 0.55 : 0.7, pace: 1.3,
      intro: recall ? 'โหมดจำคำ: ดูคำแปลแล้วพิมพ์คำภาษาอังกฤษ พิมพ์ผิดจะมีตัวช่วย' : 'พิมพ์คำศัพท์บนหุ่นเพื่อยิง พร้อมจำคำแปล',
      stages: [1, 2].map((i) => ({ ...stage, count, title: `คลื่นที่ ${i}`, text: 'ยิงหุ่นด้วยคำศัพท์' })),
    }
    return (
      <CorridorGame key={flight.n} sector={sector} vocab={flight.words} recall={recall}
        practice={prefs.practice} guide={prefs.guide === 'auto' ? BASE.guide : prefs.guide} sound={prefs.sound} reduceMotion={prefs.reduceMotion}
        onMissed={(missed) => update((s) => ({
          ...s,
          /* คำที่พิมพ์ถูกในโหมดจำคำจะออกจากรายการทบทวน */
          weak: [...new Set([...(recall ? s.weak.filter((w) => !flight.words.some((x) => x.en === w)) : s.weak), ...missed])],
        }))}
        onFinish={(st, failed) => {
          const pct = Math.round((100 * st.hits) / Math.max(1, st.hits + st.typo + (st.miss || 0)))
          const stars = failed ? 0 : recall ? (pct >= 90 ? 3 : pct >= 75 ? 2 : 1) : pct >= 85 ? 2 : 1
          if (flight.id === 'endless' && !failed) return setFlight({ ...flight, no: flight.no + 1, n: Date.now(), title: `ตลุยศัพท์ รอบ ${flight.no - 398}`, words: shuffle(WORDS.filter((w) => !w.en.includes(' '))).slice(0, 8) })
          if (/^\d/.test(flight.id)) update((s) => ({ ...s, stars: { ...s.stars, [flight.id]: Math.max(stars, s.stars[flight.id] ?? 0) } }))
          setFlight({ ...flight, state: 'done', pct, failed })
        }}
        onExit={() => setFlight(null)} />
    )
  }

  const total = Object.values(save.stars).reduce((a, b) => a + b, 0)
  const rank = RANKS.find(([n]) => total >= n)![1]
  const btn = 'bl-cut px-4 py-3 text-sm font-black border-2 border-slate-600 bg-slate-800 text-white cursor-pointer hover:border-cyan-300 disabled:opacity-40 disabled:cursor-default'
  const main = 'bl-cut px-6 py-3 text-sm font-black bg-cyan-500 text-slate-900 cursor-pointer'

  if (flight) return (
    <div className="bl-frame max-w-lg mx-auto text-white"><div className="bl-body p-5 space-y-3 text-center">
      <p className="font-black text-cyan-300">{flight.title}</p>
      {flight.state === 'done' && <p className="text-xl font-black">{flight.failed ? 'ลองบินอีกรอบนะ' : 'ภารกิจสำเร็จ'} ความแม่น {flight.pct}%</p>}
      <div className="grid grid-cols-2 gap-x-3 text-sm text-left">
        {flight.words.map((w) => <p key={w.en}><b className="text-cyan-200">{w.en}</b> = {w.th}</p>)}
      </div>
      <label className="flex justify-center items-center gap-2 text-sm font-bold cursor-pointer">
        <input type="checkbox" checked={recall} onChange={(e) => setRecall(e.target.checked)} />โหมดจำคำ (ซ่อนตัวอักษร ได้สูงสุด 3 ดาว)
      </label>
      <div className="flex justify-center gap-2">
        <button type="button" className={btn} onClick={() => setFlight(null)}>กลับฐานบิน</button>
        <button type="button" className={main} onClick={(e) => { e.currentTarget.blur(); setFlight({ ...flight, n: Date.now(), state: 'play' }) }}>ขึ้นบิน</button>
      </div>
    </div></div>
  )

  const weakWords = WORDS.filter((w) => save.weak.includes(w.en))
  return (
    <div className="space-y-3 text-white">
      <p className="text-center text-sm font-black">ยศของคุณ: {rank} ({total}/90 ดาว)</p>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {CATS.map(([icon, name], i) => (
          <button key={name} type="button" onClick={() => setCat(i)} className={`${btn} !px-2 ${cat === i ? '!border-cyan-300 !bg-cyan-900' : ''}`}>
            <span className="block text-2xl">{icon}</span>{name}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((n) => {
          const id = `${cat}-${n}`
          const open = n === 0 || (save.stars[`${cat}-${n - 1}`] ?? 0) > 0
          return (
            <button key={id} type="button" disabled={!open} className={btn}
              onClick={() => start(id, `${CATS[cat][1]} เที่ยวบินที่ ${n + 1}`, WORDS.filter((w) => w.cat === cat && !w.en.includes(' ')).slice(n * 8, n * 8 + 8), 100 + cat * 3 + n)}>
              {open ? '✈️' : '🔒'} เที่ยวบิน {n + 1}
              <span className="block mt-1">{[1, 2, 3].map((k) => ((save.stars[id] ?? 0) >= k ? '⭐' : '☆')).join('')}</span>
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" className={btn} onClick={() => start('endless', 'ตลุยศัพท์ รอบ 1', shuffle(WORDS.filter((w) => !w.en.includes(' '))).slice(0, 8), 399)}>♾️ ตลุยไม่สิ้นสุด</button>
        <button type="button" disabled={!weakWords.length} className={btn} onClick={() => start('review', 'ทบทวนคำที่ผิด', shuffle(weakWords).slice(0, 8), 200)}>🔧 ทบทวนคำที่ผิด ({weakWords.length})</button>
        <button type="button" className={btn} onClick={() => { setRecall(true); start('exam', 'สอบใบอนุญาตนักบิน', shuffle(WORDS.filter((w) => !w.en.includes(' '))).slice(0, 20), 201) }}>🎓 สอบจำลอง 20 คำ</button>
      </div>
    </div>
  )
}
