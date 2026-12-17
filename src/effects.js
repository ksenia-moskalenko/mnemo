const aura = document.querySelector('#aura')
const header = document.querySelector('header')
const footer = document.querySelector('footer')
const basket = document.querySelector('#basket')
const contacts = document.querySelector('.actions a')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
let footerTop,
  angle = 0,
  lastX = 0,
  lastY = 0,
  idle,
  raf
let lightVisible = true

// The header joins the footer at its upper edge, even when the footer grows
// past one viewport (small phones, large text or an expanded email message).
export function measureLayout(w, h) {
  document.documentElement.style.setProperty('--header-height', header.offsetHeight + 'px')
  const side = Math.max(w, h)
  aura.style.setProperty('--fit-x', w / side)
  aura.style.setProperty('--fit-y', h / side)
  footerTop = footer.offsetTop
}

function shine() {
  raf = 0
  if (!lightVisible || motion.matches) return
  const x = lastX / innerWidth - 0.5
  const y = lastY / innerHeight - 0.5
  aura.style.setProperty('--light-x', lastX + 'px')
  aura.style.setProperty('--light-y', lastY + 'px')
  aura.style.setProperty('--dx', x * 12 + '%')
  aura.style.setProperty('--dy', y * 10 + '%')
  aura.style.setProperty('--angle', angle + x * 24 - y * 8 + 'deg')
  aura.classList.add('tracking')
  clearTimeout(idle)
  idle = setTimeout(() => {
    aura.classList.remove('tracking')
    aura.style.removeProperty('--dx')
    aura.style.removeProperty('--dy')
    aura.style.setProperty('--angle', angle + 'deg')
  }, 1450)
}
function pointer(event) {
  if (!lightVisible || motion.matches || !event.isPrimary) return
  lastX = event.clientX
  lastY = event.clientY
  if (!raf) raf = requestAnimationFrame(shine)
}
addEventListener('pointermove', pointer, { passive: true })
addEventListener('pointerdown', pointer, { passive: true })

export function decorate(y, height, glow, showBasket) {
  lightVisible = glow > 0
  aura.style.opacity = glow.toFixed(3)
  aura.style.setProperty('--running', lightVisible ? 'running' : 'paused')
  angle = motion.matches ? 0 : (y / height) * 11
  if (!aura.classList.contains('tracking')) aura.style.setProperty('--angle', angle + 'deg')
  header.style.transform = 'translateY(' + Math.min(0, footerTop - y) + 'px)'
  header.classList.toggle('docked', footerTop - y < header.offsetHeight)
  const useBasket = showBasket || !!basket.querySelector('span').textContent
  basket.hidden = !useBasket
  contacts.hidden = useBasket
}

// Allow a little of the text to enter the viewport before it settles.
// On the way back up the page, keep previously read sections visible.
const entrances = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      const node = entry.target
      if (entry.isIntersecting) node.classList.add('enter')
      else if (entry.boundingClientRect.top > 0) node.classList.remove('enter')
    }
  },
  { rootMargin: '0px 0px -36px 0px' },
)
document.querySelectorAll('[data-reveal]').forEach((node) => {
  node.classList.add('prepared')
  entrances.observe(node)
})
