const motion = matchMedia('(prefers-reduced-motion: reduce)')

// Move the boundary of a transparent highlight instead of editing the text.
// This preserves line breaks, selection and the complete accessible paragraphs.
function typeIntroduction() {
  if (!CSS.highlights || !window.Highlight) return
  const block = document.querySelector('#about .columns')
  const paragraphs = [...block.querySelectorAll('[data-type]')]
  const pending = new Highlight()
  const cursor = new Highlight()
  CSS.highlights.set('untyped', pending)
  CSS.highlights.set('typing', cursor)
  let frame

  function finish() {
    cancelAnimationFrame(frame)
    pending.clear()
    cursor.clear()
  }
  function type() {
    const started = performance.now()
    const pace = 11
    let next = 70
    const lines = paragraphs.map((p) => {
      const text = p.firstChild
      const rest = new Range()
      rest.selectNodeContents(text)
      pending.add(rest)
      const head = new Range()
      const delay = next
      next += text.length * pace + 95
      return { text, rest, head, delay }
    })
    function tick(now) {
      for (const { text, rest, head, delay } of lines) {
        const elapsed = now - started - delay
        if (elapsed < 0 || !pending.has(rest)) continue
        const n = Math.floor(elapsed / pace)
        if (n >= text.length) {
          pending.delete(rest)
          cursor.delete(head)
          continue
        }
        rest.setStart(text, n + 1)
        head.setStart(text, n)
        head.setEnd(text, n + 1)
        cursor.add(head)
      }
      if (pending.size) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }
  const observer = new IntersectionObserver(([entry]) => {
    finish()
    if (entry.isIntersecting && !motion.matches) type()
  })
  observer.observe(block)
  block.addEventListener('pointerdown', finish)
  motion.addEventListener('change', finish)
}
typeIntroduction()

// Each point of the photograph has its own time of disappearance. Layering
// noise at different scales makes the large gaps break up into grains.
function exposure(width, height) {
  const field = new Float32Array(width * height)
  let seed = 64
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0
    return seed / 4294967296
  }
  const smooth = (t) => t * t * (3 - 2 * t)
  const mix = (a, b, t) => a + (b - a) * t
  for (let step = 128, weight = 0.53; step >= 2; step /= 2, weight *= 0.68) {
    const stride = Math.ceil(width / step) + 1
    const grid = Float32Array.from({ length: stride * (Math.ceil(height / step) + 1) }, random)
    for (let y = 0; y < height; y++) {
      const row = Math.floor(y / step) * stride
      const v = smooth((y % step) / step)
      for (let x = 0; x < width; x++) {
        const p = row + Math.floor(x / step)
        const u = smooth((x % step) / step)
        const upper = mix(grid[p], grid[p + 1], u)
        const lower = mix(grid[p + stride], grid[p + stride + 1], u)
        field[y * width + x] += (mix(upper, lower, v) - 0.5) * weight
      }
    }
  }
  // Keep the face in the garden longer than the branches around it.
  const delays = new Uint8ClampedArray(field.length)
  for (let i = 0; i < field.length; i++) {
    const dx = ((i % width) / width - 0.425) / 0.102
    const dy = (Math.floor(i / width) / height - 0.65) / 0.19
    const portrait = Math.exp(-dx * dx - dy * dy)
    delays[i] = 255 * (0.46 + field[i] + (random() - 0.5) * 0.18 + 0.42 * portrait)
  }
  return delays
}

function developPhoto() {
  const scene = document.querySelector('.memory-scene')
  const chapter = document.querySelector('#always')
  const canvas = scene.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = (canvas.width = 768)
  const h = (canvas.height = 512)
  const frame = ctx.createImageData(w, h)
  const ink = new Uint8ClampedArray(256)
  let delays, timer, start, last
  let onScreen = false
  const duration = 18000

  function paint(level) {
    if (level === last) return
    last = level
    for (let i = 0; i < ink.length; i++) {
      const t = Math.min(1, Math.max(0, (level - i) / 54))
      ink[i] = 241 * t * t * (3 - 2 * t)
    }
    for (let i = 0; i < delays.length; i++) frame.data[i * 4 + 3] = ink[delays[i]]
    ctx.putImageData(frame, 0, 0)
  }
  function tick() {
    clearTimeout(timer)
    if (!onScreen || motion.matches || document.hidden) return
    const elapsed = Math.min(1, (performance.now() - start) / duration)
    const travel = Math.max(1, chapter.offsetHeight - scene.offsetHeight)
    const scroll = Math.min(1, Math.max(0, (scrollY - chapter.offsetTop) / travel))
    paint(Math.round(28 + 146 * (1 - (1 - elapsed) ** 2.7) + 36 * scroll))
    if (elapsed < 1) timer = setTimeout(tick, 55)
  }
  function reset() {
    clearTimeout(timer)
    last = null
    ctx.clearRect(0, 0, w, h)
    if (!onScreen || motion.matches) return
    if (!delays) {
      delays = exposure(w, h)
      for (let i = 0; i < frame.data.length; i += 4) {
        frame.data[i] = 10
        frame.data[i + 1] = 11
        frame.data[i + 2] = 14
      }
    }
    start = performance.now()
    tick()
  }
  const observer = new IntersectionObserver(
    ([entry]) => {
      onScreen = entry.intersectionRatio >= 0.1
      reset()
    },
    { threshold: 0.1 },
  )
  observer.observe(scene)
  motion.addEventListener('change', reset)
  document.addEventListener('visibilitychange', tick)
  addEventListener('scroll', () => {
    if (onScreen && performance.now() - start >= duration) tick()
  }, { passive: true })
}
developPhoto()
