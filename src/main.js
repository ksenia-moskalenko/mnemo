import { setSound, setPan } from './sound.js'
import './dialogs.js?v=5'
import './story.js?v=4'
import { decorate, measureLayout } from './effects.js?v=6'

const $ = (selector) => document.querySelector(selector)
const clamp = (n) => Math.max(0, Math.min(1, n))
const lerp = (a, b, t) => a + (b - a) * t
const smooth = (t) => t * t * (3 - 2 * t)
const range = (a, b, t) => smooth(clamp((t - a) / (b - a)))
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const narrow = matchMedia('(max-aspect-ratio: 11/10)')
const stackedFAQ = matchMedia('(max-width: 1000px), (max-aspect-ratio: 11/10)')
const intro = $('.first'),
  description = $('#about'),
  device = $('#device'),
  world = $('#world')
const features = [...document.querySelectorAll('.feature')]
const viewer = $('#viewer'),
  hinge = $('#hinge')
const point = $('#point'),
  order = $('#order'),
  sound = $('#sound')
const memory = $('#always')
const pages = [...memory.querySelectorAll('.details > div')]
const paging = [...memory.querySelectorAll('.paging button')]
const guide = $('.guide')
let chapter = -1, storyStart, storyStep
let W, H, topAbout, topProduct, roomsEnd, deviceWidth, compact
let scene,
  loading,
  playing = false,
  active = false,
  tiltOverride = null,
  tilted = false
let frame = 0,
  selected = 0,
  pointerX = 0,
  pointerY = 0
function visible(el, opacity, clickable = false) {
  el.style.opacity = opacity.toFixed(3)
  if (clickable) {
    const disabled = opacity < 0.55
    if (el.inert !== disabled) el.inert = disabled
    el.style.pointerEvents = disabled ? 'none' : 'auto'
  }
}
function measure() {
  W = intro.clientWidth
  H = intro.clientHeight
  compact = narrow.matches
  deviceWidth = device.offsetWidth
  topAbout = description.offsetTop
  topProduct = $('#product').offsetTop
  const extra = Math.max(0, $('.story').offsetHeight - H)
  memory.style.setProperty('--overhang', extra + 'px')
  storyStart = memory.offsetTop + extra
  storyStep = (memory.offsetHeight - H - extra) / (pages.length - 1)
  roomsEnd = $('#questions').offsetTop
  measureLayout(W, H)
  update()
}
const destinations = {
  start: () => 0,
  immersion: () => H,
  memory: () => H * 2.32,
  about: () => topAbout + H * 0.32,
  button: () => topProduct + H * 0.15,
  screen: () => topProduct + H * 1.12,
  back: () => topProduct + H * 2.2,
  delivery: () => stackedFAQ.matches
    ? $('#delivery summary').getBoundingClientRect().top + scrollY - Math.max($('header').offsetHeight, H * 0.18)
    : $('#questions').offsetTop,
}
let scrollFrame = 0
function stopScroll() {
  cancelAnimationFrame(scrollFrame)
}
function go(name, instant = false) {
  const target = document.getElementById(name)
  if (name === 'delivery') target.open = true
  if (['screen', 'button', 'back'].includes(name)) {
    manualAngle = 0
    tiltOverride = null
  }
  const y = Object.hasOwn(destinations, name) ? destinations[name]() : target?.offsetTop
  if (y != null) travelTo(y, instant)
}
function travelTo(y, instant = false) {
  stopScroll()
  const initial = scrollY
  const distance = Math.min(y, document.documentElement.scrollHeight - innerHeight) - initial
  if (instant || motion.matches) return scrollTo(0, y)
  const start = performance.now()
  const duration = Math.min(1500, 650 + (Math.abs(distance) / H) * 225)
  function move(now) {
    const f = clamp((now - start) / duration)
    scrollTo(0, initial + distance * smooth(f))
    if (f < 1) scrollFrame = requestAnimationFrame(move)
  }
  scrollFrame = requestAnimationFrame(move)
}

// The arrows and normal scrolling visit exactly the same four positions.
function showChapter(y) {
  const next = Math.max(0, Math.min(pages.length - 1, Math.round((y - storyStart) / storyStep)))
  if (next === chapter) return
  chapter = next
  pages.forEach((page, i) => (page.inert = i !== chapter))
  $('#current').textContent = String(chapter + 1).padStart(2, '0')
  paging[0].setAttribute('aria-disabled', chapter === 0)
  paging[1].setAttribute('aria-disabled', chapter === pages.length - 1)
}
paging.forEach((button, i) => {
  button.onclick = () => {
    if (button.getAttribute('aria-disabled') === 'true') return
    travelTo(storyStart + storyStep * (chapter + (i ? 1 : -1)))
  }
})

// The wide layout always has a selected answer; on phones each one folds away.
for (const item of document.querySelectorAll('.answers details')) {
  item.querySelector('summary').onclick = (event) => {
    if (!stackedFAQ.matches && item.open) event.preventDefault()
    if (!stackedFAQ.matches || item.open) return
    // Closing a longer answer above the new one can put the question behind the menu.
    requestAnimationFrame(() => {
      const box = item.getBoundingClientRect()
      const top = $('header').offsetHeight + 8
      if (box.top < top || box.bottom > H) travelTo(scrollY + box.top - top)
    })
  }
}
stackedFAQ.addEventListener('change', () => {
  if (!stackedFAQ.matches && !$('.answers [open]')) $('.answers details').open = true
})
document.addEventListener('click', (event) => {
  const a = event.target.closest('a[href^="#"]')
  if (!a || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  go(a.hash.slice(1))
})
for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
  addEventListener(event, stopScroll, { passive: true })
}
$('#display').onclick = () => go('memory')
point.onclick = () => (selected === 2 ? toggleHinge() : go(['screen', 'back'][selected]))
function toggleHinge() {
  tiltOverride = tilted ? 0 : 1
  schedule()
}
hinge.onclick = toggleHinge

// The scroll position and a horizontal drag both drive the same turntable.
// Vertical swipes stay with the browser. Moving on with the story gently
// brings a manually turned model back to its authored angle.
let manualAngle = 0,
  lastY = 0,
  drag = null,
  nudgeFrame = 0
function spin(delta) {
  const next = manualAngle + delta
  manualAngle = Math.atan2(Math.sin(next), Math.cos(next))
  schedule()
}
function nudge(direction) {
  cancelAnimationFrame(nudgeFrame)
  if (motion.matches) return spin(0.47 * direction)
  const start = performance.now()
  let previous = 0
  function step(time) {
    const t = clamp((time - start) / 440)
    const progress = 1 - (1 - t) ** 3
    spin((progress - previous) * 0.47 * direction)
    previous = progress
    if (t < 1) nudgeFrame = requestAnimationFrame(step)
  }
  nudgeFrame = requestAnimationFrame(step)
}
viewer.onpointerdown = (e) => {
  cancelAnimationFrame(nudgeFrame)
  if (!e.isPrimary || e.button !== 0) return
  viewer.setPointerCapture(e.pointerId)
  viewer.classList.add('dragging')
  drag = { id: e.pointerId, x: e.clientX, startX: e.clientX, moved: false }
}
viewer.onpointermove = (e) => {
  if (!drag || drag.id !== e.pointerId) return
  if (Math.abs(e.clientX - drag.startX) > 4) drag.moved = true
  if (!drag.moved) return
  spin(((e.clientX - drag.x) * Math.PI) / Math.min(W * 0.65, H * 0.93))
  drag.x = e.clientX
}
viewer.onpointerup = (e) => {
  if (!drag || drag.id !== e.pointerId) return
  if (!drag.moved) nudge(e.clientX < W / 2 ? -1 : 1)
}
viewer.onlostpointercapture = (e) => {
  if (drag?.id !== e.pointerId) return
  drag = null
  viewer.classList.remove('dragging')
}
viewer.onkeydown = (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    nudge(e.key === 'ArrowLeft' ? -1 : 1)
  }
}
function toggleAudio(on) {
  try {
    setSound(on)
    playing = on
    sound.setAttribute('aria-pressed', on)
    $('#sound span').textContent = on ? 'Выключить звук' : 'Включить звук'
  } catch {
    $('#sound span').textContent = 'Звук недоступен'
  }
}
sound.onclick = () => toggleAudio(!playing)
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && active && !$('dialog[open]')) go('about')
  if (!active || !e.key.startsWith('Arrow')) return
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft')
    aim(pointerX + (e.key === 'ArrowRight' ? 0.25 : -0.25), pointerY)
})
function aim(x, y) {
  pointerX = Math.max(-1, Math.min(x, 1))
  pointerY = Math.max(-1, Math.min(y, 1))
  guide.style.setProperty('--pan', 50 + pointerX * 42 + '%')
  scene?.look(pointerX, pointerY)
  if (!scene) {
    world.style.setProperty('--aim', 44 + pointerX * 14 + '%')
    world.style.setProperty('--tilt', 60 + pointerY * 26 + '%')
  }
  if (playing) setPan(pointerX)
}
world.onpointermove = (e) => {
  if (active) aim((e.clientX / W) * 2 - 1, (e.clientY / H) * 2 - 1)
}
world.onpointerleave = () => aim(0, 0)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && playing) toggleAudio(false)
})

function entrance(p) {
  const touch = range(0.01, 0.86, p)
  const enter = range(1.22, 2.12, p)
  const hand = range(0.46, 0.99, p) * (1 - range(1.23, 1.63, p))
  const heroTop = Math.max(0.389, 0.305 + (0.058 * W) / H)
  const hold = Math.min(W * (compact ? 0.9 : 0.53), H * 0.96)
  const initialWidth = compact ? Math.min(deviceWidth, H * (W / H >= 0.7 ? 0.63 : 0.48)) : deviceWidth
  const full = Math.max(W / 0.7323, H / 0.5085) * 1.1
  const w = lerp(lerp(initialWidth, hold, touch), full, enter)
  const x = W * 0.5 - w * lerp(0.5, compact ? 0.463 : 0.4185, enter)
  const heroY = compact ? (W / H >= 0.7 ? 0.594 * H : 0.635 * H) - initialWidth * 0.334 : heroTop * H
  const y = lerp(
    lerp(heroY, H * (compact ? 0.485 : 0.522) - hold * 0.334, touch),
    H * 0.5 - w * 0.345 - (w * 0.5085 - H) * 0.14,
    enter,
  )
  device.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) scale(' + w / deviceWidth + ')'
  visible($('#headline'), 1 - range(0, 0.46, p))
  $('#headline').style.transform = 'translateY(' + -touch * H * 0.17 + 'px)'
  visible($('.more'), 1 - range(0, 0.24, p), true)
  visible($('#tap'), range(0.66, 1, p) * (1 - range(1.23, 1.46, p)), true)
  visible($('#hand'), hand)
  $('#hand').style.transform =
    'translate(' + (1 - hand) * 38 + '%,' + (1 - hand) * 65 + '%) rotate(' + (1 - hand) * 13 + 'deg)'
  visible($('.touch'), range(0.78, 0.98, p) * (1 - range(1.24, 1.46, p)))
  visible(device, 1 - range(2.065, 2.16, p), true)
  device.style.visibility = p > 2.17 ? 'hidden' : ''
  const depth = range(1.96, 2.12, p) * (1 - range(3.02, 3.39, p))
  visible(world, depth)
  world.style.pointerEvents = depth > 0.85 ? 'auto' : 'none'
  world.style.transform = 'scale(' + (1 - 0.1 * (1 - enter) + 0.17 * range(3.03, 3.39, p)) + ')'
  const controls = range(2.02, 2.2, p) * (1 - range(3, 3.24, p))
  visible($('#controls'), controls)
  active = controls > 0.52
  $('#controls').inert = !active
  if (playing && !active) toggleAudio(false)
  if (!active && (pointerX || pointerY)) aim(0, 0)
  return depth > 0
}
function product(p) {
  // Slow down by the annotations, with no hard stops between views.
  const scrollAngle = 0.43 * range(-0.06, 1.27, p) + 2.14 * range(1.15, 2.04, p)
  const base = motion.matches ? (p < 0.67 ? 0 : p < 1.6 ? 0.43 : 2.57) : scrollAngle
  const travel = Math.abs(scrollY - lastY) / H
  if (!drag && travel > 0) {
    cancelAnimationFrame(nudgeFrame)
    manualAngle = Math.sign(manualAngle) * Math.max(0, Math.abs(manualAngle) - travel * 3.6)
  }
  lastY = scrollY
  if (p < -0.5 || p > 2.95) manualAngle = 0
  const yaw = base + manualAngle
  const angle = Math.acos(Math.cos(yaw))
  const a = range(0.09, 0.39, angle),
    b = range(0.91, 2.07, angle)
  const weight = [1 - a, a - b, b]
  const nextFeature = weight.indexOf(Math.max(...weight))
  if (selected !== nextFeature) {
    features[selected].inert = true
    selected = nextFeature
    features[selected].inert = false
  }
  if (selected !== 2) tiltOverride = null
  const autoTilt = manualAngle !== 0 ? range(2.05, 2.56, angle) : range(1.96, 2.19, p)
  const tilt = b * (tiltOverride ?? (motion.matches ? Math.round(autoTilt) : autoTilt))
  tilted = tilt >= 0.5
  const label = tilted ? 'Выпрямить экран' : 'Наклонить экран'
  if (hinge.firstChild.nodeValue !== label + ' ') {
    hinge.firstChild.nodeValue = label + ' '
  }
  hinge.setAttribute('aria-pressed', String(tilted))
  point.setAttribute('aria-label', ['Показать экран', 'Показать заднюю часть', label][selected])
  visible(point, range(0.76, 0.98, weight[selected]), true)
  visible(order, range(0.74, 1, b), true)
  if (!scene) {
    const backup = $('.backup')
    const idx = tilted ? 3 : selected
    const url = './assets/pose-' + idx + '.webp?v=2'
    if (backup.getAttribute('src') !== url) backup.src = url
    const width = compact ? Math.min(W * 0.98, H * 0.6) : Math.min(0.6 * W, 1.02 * H)
    const x = (compact ? 0.5 : [0.455, 0.547, 0.409][selected]) * W
    const y = (compact ? 0.393 : 0.525) * H
    backup.style.width = width + 'px'
    backup.style.left = x + 'px'
    backup.style.top = y + 'px'
    point.style.left = x + width * [0.34, -0.3, 0.232, 0.185][idx] + 'px'
    point.style.top = y + width * [-0.285, 0.025, -0.207, -0.137][idx] + 'px'
  }
  return { a, b, yaw, tilt, selected, W, H, compact }
}
function update() {
  frame = 0
  const y = scrollY,
    p = clamp(y / (3.5 * H)) * 3.5
  const part = (y - topProduct) / H
  const inWorld = entrance(p)
  // Start the title and both columns together during the last part of the
  // garden fade. Keep the text in place until the next scroll into the model.
  const pastGarden = y >= topAbout - 1
  description.classList.toggle('enter', pastGarden)
  const raised = range(-1, 0, part)
  const darken = range(0.03, 0.79, p) * (1 - range(3.12, 3.56, y / H))
  const glow = Math.max(0, 1 - darken - raised + range(-1, 0.05, (y - roomsEnd) / H))
  decorate(y, H, glow)
  showChapter(y)
  visible($('header'), 1 - range(1.43, 1.98, p) + range(3.16, 3.5, p))
  $('header').inert = p > 1.7 && p < 3.34
  const pose = product(part)
  if (!loading && (y > 0.12 * H || document.readyState === 'complete')) init3d()
  scene?.update(inWorld, part > -1 && part < 3.42, pose, motion.matches)
}
function init3d() {
  if (loading) return
  loading = true
  import('../assets/three.min.js?v=2')
    .then((module) => module.createScene(world, $('#viewer'), point))
    .then((app) => {
      scene = app
      scene.look(pointerX, pointerY)
      update()
    })
    .catch((error) => {
      console.warn('Сцена в режиме без WebGL', error)
      world.classList.add('fallback')
      import('./snow.js').then((m) => m.snow(world, motion))
    })
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(update)
}
addEventListener('scroll', schedule, { passive: true })
addEventListener('resize', measure)
addEventListener('hashchange', () => go(location.hash.slice(1)))
motion.addEventListener('change', measure)
const bounds = new ResizeObserver(measure)
for (const el of [$('main'), $('header'), description, $('.story'), $('#questions')]) bounds.observe(el)
measure()
addEventListener('load', () => {
  measure()
  if (location.hash) go(location.hash.slice(1), true)
  init3d()
})
