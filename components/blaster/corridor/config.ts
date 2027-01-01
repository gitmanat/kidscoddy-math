export const ROOMS = [
  { name: 'โถงเทียบยาน', color: 0x35d6ff },
  { name: 'ห้องเครื่องยนต์', color: 0xffa52e },
  { name: 'แกนปฏิกรณ์', color: 0x7dff9a },
]
/* สกินเลเซอร์ [ซ้าย, ขวา] ปลดล็อกด้วยผลงาน */
export const SKINS = [
  { name: 'มาตรฐาน', need: '', c: [0x35d6ff, 0xffb02e] },
  { name: 'พลาสมา', need: 'ได้แรงก์ A ขึ้นไป', c: [0xd08bff, 0xff5fa2] },
  { name: 'ทองคำ', need: 'ได้แรงก์ S', c: [0xffd54a, 0xfff1b0] },
  { name: 'มรกต', need: 'ผ่านภารกิจประจำวัน', c: [0x7dff9a, 0x2affd5] },
]
export const DAILY = [
  { text: 'ทำคอมโบให้ถึง 25', ok: (r: Run) => r.combo >= 25 },
  { text: 'ฆ่าต่อเนื่องให้ถึง 8', ok: (r: Run) => r.streak >= 8 },
  { text: 'จบด่านด้วยความแม่น 95% ขึ้นไป', ok: (r: Run) => r.acc >= 95 },
]
export type Run = { combo: number; streak: number; acc: number }
export type Save = { best: Record<string, { rank: string; score: number }>; unlocked: number[]; skin: number; reload: boolean; dailyDate: string; days: number }
export const SAVE_KEY = 'corridor-save-v1'
export const NEW_SAVE: Save = { best: {}, unlocked: [0], skin: 0, reload: false, dailyDate: '', days: 0 }
export const loadSave = (): Save => { try { return { ...NEW_SAVE, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') } } catch { return { ...NEW_SAVE } } }
export const storeSave = (v: Save) => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(v)) } catch { /* เก็บไม่ได้ก็เล่นต่อ */ } }
export const today = () => new Date().toLocaleDateString('en-CA')
export const daily = () => DAILY[[...today()].reduce((a, c) => a + c.charCodeAt(0), 0) % DAILY.length]
export const RANKS = 'CBAS'

export const HUD0 = { phase: 'ready', paused: false, stage: 0, done: 0, total: 0, hp: 15, combo: 0, score: 0, next: '', toast: '', hurt: 0, fatal: '', last: null as null | { k: string; ok: boolean; n: number }, words: [] as { en: string; th: string }[], boost: false, ammo: 30, reloading: false, streak: 0, fever: false, phase2: false, banner: '', save: NEW_SAVE, result: null as null | { rank: string; acc: number; score: number; daily: boolean; unlocked: string[]; wpm: number; weak: string[] } }
