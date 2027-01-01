/* คำแปลสำหรับคู่หู */
export const DICT: Record<string, string> = Object.fromEntries(
  "all:ทั้งหมด, ทุกคน|add:เพิ่ม, บวก|ad:โฆษณา|ask:ถาม, ขอร้อง|dad:พ่อ|fad:ของฮิตชั่วคราว|fall:ตก, ล้ม, ฤดูใบไม้ร่วง|flag:ธง, ทำเครื่องหมายไว้|flask:กระติก, ขวดทดลอง|gas:แก๊ส, น้ำมันรถ (อเมริกัน)|gash:แผลลึก, รอยบาด|gal:หญิงสาว (ภาษาพูด)|glad:ดีใจ, ยินดี|glass:แก้ว, กระจก|had:เคยมี, ได้ (อดีตของ have)|hag:หญิงชราหน้าตาน่ากลัว|hall:ห้องโถง, ทางเดินในอาคาร|half:ครึ่ง|has:มี (ใช้กับ he, she, it)|hash:สับละเอียด, เครื่องหมาย #|lad:เด็กหนุ่ม|lag:ล่าช้า, ตามไม่ทัน|lass:เด็กสาว|sad:เศร้า, เสียใจ|sag:หย่อน, ยุบตัว|salad:สลัด|sash:ผ้าคาดเอว, สายสะพาย|shall:จะ|slash:ฟัน, เฉือน, เครื่องหมาย /|flash:แสงวาบ, กะพริบ|dash:พุ่งไป, เครื่องหมายขีด|jag:ปลายแหลมหยัก|haha:ฮ่าๆ (เสียงหัวเราะ)|alfalfa:หญ้าอัลฟัลฟา|sass:พูดย้อน, ปากกล้า|lash:ขนตา, เฆี่ยน|as:เหมือนกับ, ในฐานะ, ขณะที่".split('|').map((x) => x.split(':') as [string, string]),
)
export const meaning = (w: string) => DICT[w] ?? (w.endsWith('s') && DICT[w.slice(0, -1)] ? `${DICT[w.slice(0, -1)]} (เติม s)` : '')
/* คำบอสเป็นสองคำต่อกัน จึงลองแยกก่อนแปล */
export const translate = (text: string, split: boolean): { en: string; th: string }[] => {
  if (meaning(text)) return [{ en: text, th: meaning(text) }]
  if (split) for (let i = 2; i < text.length - 1; i++) {
    const a = text.slice(0, i), b = text.slice(i)
    if (meaning(a) && meaning(b)) return [{ en: a, th: meaning(a) }, { en: b, th: meaning(b) }]
  }
  return []
}
