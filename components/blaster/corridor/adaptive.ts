type Keys = Record<string, { h: number; m: number }>
const KEY = 'corridor-keys-v1'

/** ปรับคำและความเร็วตามผู้เล่น */
export function createAdaptive() {
  let history: Keys = {}
  try { history = JSON.parse(localStorage.getItem(KEY) || '{}') } catch { /* เริ่มใหม่ */ }
  /* ปุ่มอ่อน: เคยเจออย่างน้อย 8 ครั้ง และพลาดเกิน 5% */
  const weakKeys = (keys: Keys) => Object.entries(keys)
    .map(([k, v]) => ({ k, n: v.h + v.m, rate: v.m / Math.max(1, v.h + v.m) }))
    .filter((x) => x.n >= 8 && x.rate > 0.05)
    .sort((a, b) => b.rate - a.rate)
    .slice(0, 3)
    .map((x) => x.k)
  const focus = weakKeys(history)
  let pace = 1, last = 0, active = 0, count = 0, good = 0, time = 0

  return {
    speed: () => pace,
    /** สุ่มคำมา 6 คำ คำที่มีปุ่มอ่อนมีโอกาสถูกเลือกมากกว่า */
    pick(make: () => string) {
      if (!focus.length) return make()
      const list = Array.from({ length: 6 }, make)
      const weight = list.map((w) => 1 + 3 * [...w].filter((c) => focus.includes(c)).length)
      let r = Math.random() * weight.reduce((a, b) => a + b, 0)
      return list.find((_, i) => (r -= weight[i]) <= 0) ?? list[0]
    },
    /** ทุก 20 ปุ่ม ประเมินความแม่นและความไวแล้วเร่งหรือผ่อน */
    record(ok: boolean, now: number) {
      const gap = Math.min(4, now - last)
      last = now; active += gap; time += gap; count++
      if (ok) good++
      if (count < 20) return
      const acc = good / count, avg = time / count
      if (acc >= 0.95 && avg < 0.9) pace = Math.min(1.35, pace + 0.07)
      else if (acc < 0.85 || avg > 1.8) pace = Math.max(0.7, pace - 0.1)
      count = 0; good = 0; time = 0
    },
    /** เก็บสถิติสะสม (ของเก่าลดน้ำหนักลง) และสรุปผลรอบนี้ */
    finish(run: Keys, hits: number) {
      for (const v of Object.values(history)) { v.h *= 0.7; v.m *= 0.7 }
      for (const [k, v] of Object.entries(run)) {
        const old = history[k] ?? { h: 0, m: 0 }
        history[k] = { h: old.h + v.h, m: old.m + v.m }
      }
      try { localStorage.setItem(KEY, JSON.stringify(history)) } catch { /* เก็บไม่ได้ก็ข้าม */ }
      return { wpm: active > 0 ? Math.round(hits / 5 / (active / 60)) : 0, weak: weakKeys(history) }
    },
  }
}
