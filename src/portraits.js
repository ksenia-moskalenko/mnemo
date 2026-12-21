// The viewfinder and each cutout use the same face coordinates, even on resize.
const group = document.querySelector('.portraits')
const faces = [...group.querySelectorAll('.portrait')]
const finder = group.querySelector('.viewfinder')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
let current = 0
let visible = false
let timer

function schedule() {
  clearTimeout(timer)
  if (!visible || motion.matches || document.hidden) return
  timer = setTimeout(() => focusFace((current + 1) % faces.length), 3100)
}

function focusFace(index) {
  faces[current].classList.remove('focused')
  current = index
  const face = faces[current]
  face.classList.add('focused')
  const position = getComputedStyle(face)
  for (const name of ['--x', '--y', '--size']) {
    finder.style.setProperty(name, position.getPropertyValue(name))
  }
  schedule()
}

faces.forEach((face, index) => {
  face.addEventListener('pointerenter', () => focusFace(index))
  face.addEventListener('pointerdown', () => focusFace(index))
})

new IntersectionObserver(([entry]) => {
  visible = entry.intersectionRatio >= 0.45
  schedule()
}, { threshold: 0.45 }).observe(group)
motion.addEventListener('change', schedule)
document.addEventListener('visibilitychange', schedule)
focusFace(0)
