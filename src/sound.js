// A continuous winter ambience. The audio graph is only created by a user gesture.
let context, master, pan, suspend
function makeScene() {
  context = new AudioContext()
  master = context.createGain()
  master.gain.value = 0
  master.connect(context.destination)
  const noise = context.createBuffer(1, context.sampleRate * 13, context.sampleRate)
  const channel = noise.getChannelData(0)
  for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1

  function layer(type, hz, volume, position, rate) {
    const source = context.createBufferSource()
    source.buffer = noise
    source.loop = true
    source.playbackRate.value = rate
    const filter = context.createBiquadFilter()
    filter.type = type
    filter.frequency.value = hz
    filter.Q.value = 0.55
    const gain = context.createGain()
    gain.gain.value = volume
    const stereo = context.createStereoPanner()
    stereo.pan.value = position
    source.connect(filter).connect(gain).connect(stereo).connect(master)
    source.start(0, Math.random() * 4)
    return { gain, filter, stereo }
  }
  function wave(param, frequency, amount) {
    const osc = context.createOscillator()
    const intensity = context.createGain()
    intensity.gain.value = amount
    osc.frequency.value = frequency
    osc.connect(intensity).connect(param)
    osc.start()
  }
  const wind = layer('lowpass', 340, 0.72, -0.3, 0.74)
  wave(wind.filter.frequency, 0.084, 116)
  wave(wind.gain.gain, 0.18, 0.15)
  const trees = layer('bandpass', 965, 0.11, 0.36, 0.89)
  wave(trees.gain.gain, 0.116, 0.052)
  wave(trees.filter.frequency, 0.24, 185)
  const air = layer('bandpass', 3300, 0.019, 0, 1.19)
  pan = air.stereo.pan
  wave(air.gain.gain, 0.18, 0.008)
  // A short pattern of muffled footsteps with a softer, granular snow crunch.
  const step = layer('lowpass', 205, 0, -0.18, 0.95)
  const crunch = layer('bandpass', 1530, 0, -0.12, 0.62)
  function walk() {
    const now = context.currentTime
    for (const offset of [1.1, 2.04, 3.03, 4.17, 5.19, 9.7, 10.81, 12.1]) {
      const time = now + offset
      const volume = 0.66 + 0.4 * Math.random()
      for (const [track, amp, delay] of [
        [step, 1.36, 0],
        [crunch, 0.15, 0.025],
      ]) {
        track.gain.gain.setValueCurveAtTime(
          Float32Array.from([0, 0.87, 1, 0.45, 0.3, 0.39, 0.21, 0.15, 0.08, 0.027, 0], (n) => n * volume * amp),
          time + delay,
          delay ? 0.42 : 0.29,
        )
      }
    }
    const next = context.createConstantSource()
    next.onended = walk
    next.start()
    next.stop(now + 17)
  }
  walk()
}
export function setSound(enabled) {
  if (!context && !enabled) return
  if (!context) makeScene()
  clearTimeout(suspend)
  if (enabled) context.resume()
  master.gain.setTargetAtTime(enabled ? 0.68 : 0, context.currentTime, enabled ? 0.38 : 0.085)
  if (!enabled) suspend = setTimeout(() => context.suspend(), 460)
}
export function setPan(x) {
  if (pan) pan.setTargetAtTime(x * 0.7, context.currentTime, 0.18)
}
