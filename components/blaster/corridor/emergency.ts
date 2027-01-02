/* เหตุฉุกเฉินสุ่มระหว่างต่อสู้: ไฟดับ (เหลือไฟฉาย) หรืออุกกาบาตชนยาน */
import { sfx } from './jump-sfx'

const DURATION = 8

export function createEmergency(canvas: HTMLElement, { sound, calm, shake, onSurvive, off }: any) {
  const host = canvas.parentElement
  let wave = -1, wait = 0, time = 0, beat = 0, kind: 'dark' | 'meteor' | null = null
  let shade: HTMLDivElement | null = null, sign: HTMLDivElement | null = null
  const clear = () => { shade?.remove(); sign?.remove(); shade = sign = null; kind = null }
  const start = () => {
    kind = Math.random() < 0.5 ? 'dark' : 'meteor'
    time = DURATION; beat = 0
    shade = document.createElement('div')
    shade.style.cssText = 'position:absolute;inset:0;pointer-events:none'
    host!.insertBefore(shade, canvas.nextSibling) // อยู่ใต้ป้ายคำ จึงยังอ่านคำได้
    sign = document.createElement('div')
    sign.textContent = kind === 'dark' ? '⚠️ ไฟดับ! ใช้ไฟฉาย' : '☄️ อุกกาบาตชนยาน!'
    sign.style.cssText = 'position:absolute;left:50%;top:9%;transform:translateX(-50%);z-index:12;padding:4px 16px;border-radius:10px;background:#7f1d1d;color:#fff;font-weight:900;font-size:18px;white-space:nowrap;pointer-events:none'
    host!.appendChild(sign)
  }
  return {
    update(dt: number, fighting: boolean, stage: number, label?: HTMLElement | null) {
      if (off || !host) return
      if (!fighting) { if (kind) clear(); return }
      if (stage !== wave) { // คลื่นใหม่: โอกาส 60% (ไม่เกิดในคลื่นแรก)
        wave = stage
        wait = stage > 0 && Math.random() < 0.6 ? 3 + Math.random() * 6 : 0
      }
      if (wait > 0) { wait -= dt; if (wait <= 0) start() }
      if (!kind || !shade) return
      time -= dt; beat -= dt
      if (kind === 'dark') {
        // ลำแสงไฟฉายส่องตามคำเป้าหมาย
        const box = host.getBoundingClientRect(), r = label?.getBoundingClientRect()
        const x = r ? r.left - box.left + r.width / 2 : box.width / 2
        const y = r ? r.top - box.top + r.height * 2 : box.height / 2
        const size = box.height * 0.28 * (time > DURATION - 0.8 && Math.random() < 0.5 ? 0.3 : 1)
        shade.style.background = `radial-gradient(circle at ${x}px ${y}px, transparent ${size}px, rgba(0,0,0,.93) ${size * 1.8}px)`
        if (beat <= 0) { beat = 1.6; if (sound()) sfx.alarm() }
      } else {
        if (beat <= 0) {
          beat = 0.9 + Math.random() * 0.9
          if (sound()) sfx.boom()
          if (!calm()) { shake(); shade.animate([{ background: 'rgba(251,146,60,.4)' }, { background: 'rgba(251,146,60,0)' }], { duration: 450 }) }
        }
      }
      if (time <= 0) { clear(); onSurvive() }
    },
  }
}
