/* คอมโบระเบิดพลัง: 10 กระสุนเปลี่ยนสี · 25 จอเรืองแสง · 50 คลื่นพลัง */
export const tierOf = (combo: number) => (combo >= 50 ? 3 : combo >= 25 ? 2 : combo >= 10 ? 1 : 0)
export const TIER_COLOR = [0, 0xff9f1c, 0xff3df2, 0xfff275]

export function createComboFx(canvas: HTMLElement, calm: () => boolean) {
  let now = 0
  const layer = () => {
    const el = document.createElement('div')
    el.style.cssText = 'position:absolute;inset:0;pointer-events:none;transition:box-shadow .3s'
    canvas.parentElement?.insertBefore(el, canvas.nextSibling) // อยู่ใต้ป้ายคำ
    return el
  }
  let glow: HTMLDivElement | null = null
  return {
    update(combo: number) {
      const t = tierOf(combo)
      if (t === now) return
      now = t
      glow ??= layer()
      glow.style.boxShadow = t < 2 ? 'none' : `inset 0 0 ${t * 45}px ${t * 8}px ${t === 3 ? 'rgba(255,242,117,.65)' : 'rgba(255,61,242,.55)'}`
    },
    wave() {
      const el = layer()
      const bg = 'radial-gradient(circle at 50% 70%, transparent 35%, rgba(255,242,117,.85) 50%, transparent 65%)'
      el.style.background = bg
      el.animate(
        calm() ? [{ opacity: 0.5 }, { opacity: 0 }] : [{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(2.6)', opacity: 0 }],
        { duration: 700, easing: 'ease-out' }
      ).onfinish = () => el.remove()
    },
  }
}
