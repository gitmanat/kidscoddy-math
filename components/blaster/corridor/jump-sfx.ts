/* เสียงประกอบการกระโดด สังเคราะห์ด้วย WebAudio ไม่ใช้ไฟล์เสียง */
let ctx: AudioContext | null = null
let buf: AudioBuffer | null = null

function audio() {
  if (!ctx) {
    ctx = new AudioContext()
    buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  if (ctx.state === 'suspended') ctx.resume()
  return ctx
}

function env(a: AudioContext, vol: number, at: number, dur: number, attack = 0.01) {
  const g = a.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  g.connect(a.destination)
  return g
}
/** เสียงซ่าผ่านฟิลเตอร์ ความถี่กวาดจาก f0 ไป f1 */
function noise(vol: number, dur: number, type: BiquadFilterType, f0: number, f1 = f0, delay = 0, attack = 0.01) {
  const a = audio(), at = a.currentTime + delay
  const s = a.createBufferSource(), f = a.createBiquadFilter()
  s.buffer = buf; f.type = type
  f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + dur)
  s.connect(f); f.connect(env(a, vol, at, dur, attack))
  s.start(at, Math.random()); s.stop(at + dur)
}
function tone(vol: number, dur: number, f0: number, f1 = f0, delay = 0, type: OscillatorType = 'sine') {
  const a = audio(), at = a.currentTime + delay, o = a.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + dur)
  o.connect(env(a, vol, at, dur)); o.start(at); o.stop(at + dur)
}
const breathe = (delay: number, vol = 0.12) => {
  noise(vol, 0.55, 'bandpass', 700, 1300, delay, 0.3) // หายใจเข้า
  noise(vol * 0.8, 0.7, 'bandpass', 900, 400, delay + 0.65, 0.15) // หายใจออก
}

export const sfx = {
  step(left: boolean) { // ฝีเท้าบนพื้นเหล็ก
    tone(0.25, 0.12, left ? 110 : 95, 50)
    noise(0.12, 0.07, 'bandpass', left ? 1800 : 1500)
  },
  key(n: number) { tone(0.12, 0.12, 500 + n * 160, 500 + n * 160, 0, 'square') },
  ready() { // หัวใจเต้นและหายใจหอบก่อนกระโดด
    for (let i = 0; i < 4; i++) { tone(0.4, 0.16, 70, 45, i * 0.9); tone(0.28, 0.14, 62, 40, i * 0.9 + 0.22) }
    breathe(0.1); breathe(1.7)
  },
  leap() { noise(0.35, 1.1, 'bandpass', 300, 2500, 0, 0.4); tone(0.2, 0.3, 180, 90) },
  glass() {
    noise(0.6, 0.35, 'highpass', 2500)
    tone(0.5, 0.3, 140, 40)
    for (let i = 0; i < 24; i++) { const f = 2200 + Math.random() * 5000; tone(0.05, 0.08 + Math.random() * 0.25, f, f * 0.93, Math.random() * 0.8, 'triangle') }
  },
  space() { // ลมดูดออก เสียงก้องต่ำ และหายใจในหมวก
    noise(0.3, 1.6, 'lowpass', 1800, 120)
    tone(0.18, 2.6, 55, 48, 0.2)
    breathe(0.7, 0.16)
  },
  slide() { // ฝาช่องเปิด แล้วไถลผ่านท่อ
    tone(0.4, 0.25, 300, 60, 0, 'square')
    noise(0.28, 3.3, 'bandpass', 250, 1800, 0.15, 0.5)
    tone(0.1, 3, 90, 320, 0.4, 'sawtooth')
    for (let i = 0; i < 12; i++) noise(0.15, 0.12, 'highpass', 1500, 3000, 0.6 + i * 0.2)
  },
  alarm() { tone(0.12, 0.35, 740, 740, 0, 'square'); tone(0.12, 0.35, 520, 520, 0.4, 'square') },
  boom() { tone(0.7, 0.8, 80, 25); noise(0.45, 0.9, 'lowpass', 700, 80) },
  heavy(t: number) { tone(0.12 + t * 0.06, 0.14 + t * 0.03, 160 - t * 20, 40); noise(0.06 * t, 0.1, 'lowpass', 1200, 200) },
  land() {
    tone(0.8, 0.45, 120, 30)
    noise(0.4, 0.3, 'lowpass', 900, 150)
    tone(0.12, 0.6, 420, 400, 0.02, 'triangle') // พื้นเหล็กสั่น
    breathe(0.45, 0.14)
  },
}
