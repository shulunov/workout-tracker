let ctx: AudioContext | null = null
type Session = { type: string }
const session = () => (navigator as unknown as { audioSession?: Session }).audioSession

/** iPhone разрешает звук только после касания, поэтому вызывается при каждом нажатии */
export function unlockSound() {
  if (!ctx) {
    const s = session()
    if (s) s.type = 'ambient' // не останавливать музыку
    ctx = new AudioContext()
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => {})
}

export async function beep(evenInSilentMode: boolean) {
  if (!ctx) return
  const s = session()
  if (s && evenInSilentMode) s.type = 'playback'
  try { await ctx.resume() } catch { return }
  const t = ctx.currentTime + 0.05
  for (const [i, f] of [880, 880, 1320].entries()) {
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.value = f
    const at = t + i * 0.28
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(0.6, at + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.24)
    o.connect(g).connect(ctx.destination)
    o.start(at)
    o.stop(at + 0.25)
  }
  if (s && evenInSilentMode) setTimeout(() => { s.type = 'ambient' }, 1500)
}
