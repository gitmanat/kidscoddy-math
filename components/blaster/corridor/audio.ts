export function createAudio(isOn: () => boolean) {
      let ac: AudioContext | null = null
      let bus: AudioNode | null = null
      let noise: AudioBuffer | null = null
      let mus: GainNode[] = []
      const setupAudio = (a: AudioContext) => {
        const make = (sec: number, decay: number) => {
          const buf = a.createBuffer(2, Math.floor(a.sampleRate * sec), a.sampleRate)
          for (let ch = 0; ch < 2; ch++) {
            const d = buf.getChannelData(ch)
            for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, decay)
          }
          return buf
        }
        noise = make(1, 0)
        const input = a.createGain(), verb = a.createConvolver(), wet = a.createGain(), comp = a.createDynamicsCompressor()
        verb.buffer = make(1.3, 3.2)
        wet.gain.value = 0.28
        input.connect(comp)
        input.connect(verb); verb.connect(wet); wet.connect(comp)
        comp.connect(a.destination)
        bus = input
        mus = [1, 0, 0].map((v) => { const g = a.createGain(); g.gain.value = v; g.connect(input); return g })
      }
      const blast = (dur: number, from: number, to: number, vol: number, x = 0) => {
        if (!isOn() || !ac || !bus || !noise) return
        const t = ac.currentTime
        const src = ac.createBufferSource(), lp = ac.createBiquadFilter(), g = ac.createGain(), pan = ac.createStereoPanner()
        src.buffer = noise
        lp.type = 'lowpass'
        lp.frequency.setValueAtTime(from, t)
        lp.frequency.exponentialRampToValueAtTime(to, t + dur)
        g.gain.setValueAtTime(vol, t)
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
        pan.pan.value = x
        src.connect(lp); lp.connect(g); g.connect(pan); pan.connect(bus)
        src.start(t); src.stop(t + dur)
      }
      const beep = (f: number, d = 0.1, type: OscillatorType = 'square', vol = 0.04) => {
        if (!isOn() || !ac) return
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime
        o.type = type
        o.frequency.setValueAtTime(f, t)
        o.frequency.exponentialRampToValueAtTime(f * 0.4, t + d)
        g.gain.setValueAtTime(vol, t)
        g.gain.exponentialRampToValueAtTime(0.0001, t + d)
        o.connect(g); g.connect(bus ?? ac.destination)
        o.start(); o.stop(t + d)
      }
      const note = (layer: number, f: number, d: number, type: OscillatorType, vol: number, slide = 1) => {
        if (!isOn() || !ac || !mus[layer]) return
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime
        o.type = type
        o.frequency.setValueAtTime(f, t)
        o.frequency.exponentialRampToValueAtTime(f * slide, t + d)
        g.gain.setValueAtTime(vol, t)
        g.gain.exponentialRampToValueAtTime(0.0001, t + d)
        o.connect(g); g.connect(mus[layer])
        o.start(t); o.stop(t + d)
      }
      const voice = (type: number, variant: number) => {
        if (!isOn() || !ac) return null
        const a = ac, t = a.currentTime
        const [f, wave, cut, rate, depth, peak] = ([
          [[55, 68, 82, 98][variant % 4], 'sawtooth', 420, 3, 0.7, 0.11],
          [150, 'square', 900, 7, 0.8, 0.05],
          [210, 'sawtooth', 2400, 38, 0.45, 0.06],
          [55, 'sawtooth', 520, 3, 0.7, 0.22],
          [70, 'triangle', 600, 13, 0.9, 0.11],
          [320, 'square', 1800, 14, 1, 0.035],
          [180, 'triangle', 1200, 9, 0.7, 0.07],
        ] as [number, OscillatorType, number, number, number, number][])[type]
        const detune = 0.92 + Math.random() * 0.16
        const filter = a.createBiquadFilter(), trem = a.createGain(), out = a.createGain(), pan = a.createStereoPanner()
        filter.type = 'lowpass'; filter.frequency.value = cut
        trem.gain.value = 1 - depth / 2; out.gain.value = 0
        const oscs = [1, 1.013].map((m) => {
          const o = a.createOscillator()
          o.type = wave; o.frequency.value = f * m * detune
          o.connect(filter); o.start(t)
          return o
        })
        const lfo = a.createOscillator(), amt = a.createGain()
        lfo.type = type === 5 ? 'square' : 'sine'; lfo.frequency.value = rate * detune; amt.gain.value = depth / 2
        lfo.connect(amt); amt.connect(trem.gain); lfo.start(t)
        filter.connect(trem); trem.connect(out); out.connect(pan); pan.connect(bus ?? a.destination)
        return {
          set(x: number, z: number) {
            const near = Math.max(0, Math.min(1, (18 - Math.hypot(x, z)) / 16))
            out.gain.setTargetAtTime(peak * (type === 3 ? 0.45 + 0.55 * near : 0.08 + 0.92 * near * near), a.currentTime, 0.08)
            pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, x / 2.5)), a.currentTime, 0.08)
          },
          stop() {
            out.gain.setTargetAtTime(0, a.currentTime, 0.05)
            for (const o of [...oscs, lfo]) o.stop(a.currentTime + 0.3)
          },
        }
      }
      return {
        blast, beep, note, voice,
        start() { try { ac = new AudioContext(); setupAudio(ac) } catch { /* ไม่มีเสียงก็เล่นได้ */ } },
        music(on: number[]) { if (ac) mus.forEach((g, i) => g.gain.setTargetAtTime(on[i], ac!.currentTime, 0.4)) },
        sync(paused: boolean) { if (ac && (ac.state === 'running') === paused) void (paused ? ac.suspend() : ac.resume()) },
        close() { void ac?.close() },
      }
}
