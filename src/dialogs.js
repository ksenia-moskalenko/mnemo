const $ = (selector) => document.querySelector(selector)
const cart = $('#cart'),
  zoom = $('#zoom')
const mail = (subject, body) =>
  'mailto:mnemo@bk.ru?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body)
const photos = [...document.querySelectorAll('.gallery img')]
const image = zoom.querySelector('img')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let current, fade
function showPhoto(n) {
  current = (n + photos.length) % photos.length
  const photo = photos[current]
  fade?.cancel()
  if (zoom.open && image.currentSrc && !reduced.matches) {
    zoom.style.backgroundImage = 'url("' + image.currentSrc + '")'
    fade = image.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 480,
      easing: 'cubic-bezier(0.3, 0.5, 0.2, 1)',
    })
  }
  image.src = photo.src
  image.alt = photo.alt
}
zoom.onclose = () => {
  fade?.cancel()
  zoom.style.removeProperty('background-image')
}
for (const modal of [cart, zoom]) {
  modal.querySelector('.close').onclick = () => modal.close()
  modal.onclick = (e) => {
    const box = modal.getBoundingClientRect()
    if (
      e.target === modal &&
      (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
    )
      modal.close()
  }
}
photos.forEach((img, n) => {
  img.parentNode.onclick = () => {
    showPhoto(n)
    zoom.showModal()
  }
})
$('#zoom .prev').onclick = () => showPhoto(current - 1)
$('#zoom .next').onclick = () => showPhoto(current + 1)
zoom.onkeydown = (e) => {
  if (e.key === 'ArrowLeft') showPhoto(current - 1)
  if (e.key === 'ArrowRight') showPhoto(current + 1)
}
let touch
zoom.ontouchstart = (e) => {
  touch = e.touches.length === 1 ? e.touches[0] : null
}
zoom.ontouchend = (e) => {
  if (!touch) return
  const end = e.changedTouches[0]
  const dx = touch.clientX - end.clientX
  const dy = touch.clientY - end.clientY
  touch = null
  const control = e.target.closest('button')
  if (control && Math.hypot(dx, dy) < 12 && e.cancelable) {
    // A browser can suppress the next synthetic click after a swipe.
    // Handle a tap once, leaving mouse and keyboard activation native.
    e.preventDefault()
    control.click()
  } else if (!control && Math.abs(dx) > Math.max(46, Math.abs(dy))) {
    showPhoto(current + Math.sign(dx))
  }
}

const unitPrice = 5300
const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 0,
})
for (const price of document.querySelectorAll('[data-price]')) {
  price.textContent = rubles.format(unitPrice)
}

let count = 0
try {
  count = Number(localStorage.getItem('mnemo-count')) || 0
} catch {}
const status = $('#availability').textContent
function render(quantity) {
  count = Math.min(Math.max(0, Math.round(quantity)), 99)
  try {
    localStorage.setItem('mnemo-count', count)
  } catch {}
  $('#basket span').textContent = count ? ' (' + count + ')' : ''
  $('.qty output').value = count
  $('.qty button:last-child').disabled = count >= 99
  $('#total output').value = rubles.format(count * unitPrice)
  $('#cart .item').hidden = $('#total').hidden = $('#request').hidden = !count
  $('#add').hidden = !!count
  $('#availability').textContent = count ? status : 'Корзина пуста'
  $('#request').href = mail(
    'Запрос о заказе Мнемо',
    'Здравствуйте! Подскажите, пожалуйста, когда можно будет заказать рамку Мнемо. Количество — ' +
      count +
      ' шт.',
  )
  $('#cart .mail-note').textContent = ''
}
render(count)
$('#basket').onclick = () => cart.showModal()
$('.qty button:first-child').onclick = () => render(count - 1)
$('.qty button:last-child').onclick = () => render(count + 1)
$('#add').onclick = () => render(1)
$('#order').onclick = () => {
  render(count || 1)
  cart.showModal()
}
const help = 'Если почта не открылась, напишите на mnemo@bk.ru.'
$('#request').onclick = () => ($('#cart .mail-note').textContent = help)
$('#subscribe').onsubmit = (e) => {
  e.preventDefault()
  const address = e.currentTarget.elements.email.value.trim()
  location.href = mail(
    'Новости Мнемо',
    'Здравствуйте! Сообщите мне, пожалуйста, о выходе Мнемо по адресу ' + address + '.',
  )
  $('footer .mail-note').textContent = help
}
