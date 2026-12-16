// Fallback for browsers with WebGL switched off.
export function snow(world, motion) {
  const canvas = document.createElement('canvas')
  world.append(canvas)
  const context = canvas.getContext('2d')
  const flakes = Array.from({ length: 230 }, () => [Math.random(), Math.random(), 0.4 + 2 * Math.random()])
  let running = false
  function animate(time) {
    if (!running) return
    const w = (canvas.width = world.clientWidth),
      h = (canvas.height = world.clientHeight)
    const t = motion.matches ? 0 : time * 0.001
    for (const [x, y, z] of flakes) {
      context.fillStyle = 'rgba(228,236,255,' + (0.31 + 0.18 * z) + ')'
      context.beginPath()
      context.arc(x * w + 22 * Math.sin(t * 0.84 + y * 20), (y * h + t * z * 32) % h, z, 0, 2 * Math.PI)
      context.fill()
    }
    if (!motion.matches) requestAnimationFrame(animate)
  }
  new IntersectionObserver(([entry]) => {
    running = entry.isIntersecting
    if (running) requestAnimationFrame(animate)
  }).observe(world)
}
