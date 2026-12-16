const $ = (selector) => document.querySelector(selector)
const cart = $('#cart'),
  zoom = $('#zoom')
const mail = (subject, body) =>
  'mailto:mnemo@bk.ru?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body)
const photos = [...document.querySelectorAll('.gallery img')]
let current
function showPhoto(n) {
  current = (n + photos.length) % photos.length
  const photo = photos[current]
  $('#zoom img').src = photo.src
  $('#zoom img').alt = photo.alt
  $('#zoom span').textContent = photo.alt + ' · ' + (current + 1) + ' / ' + photos.length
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
zoom.ontouchstart = (e) => (touch = e.touches[0].clientX)
zoom.ontouchend = (e) => {
  const dx = touch - e.changedTouches[0].clientX
  if (Math.abs(dx) > 46) showPhoto(current - Math.sign(dx))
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
  $('#cart .item').hidden = $('#request').hidden = !count
  $('#add').hidden = !!count
  $('#availability').textContent = count ? status : 'Корзина пуста'
  $('#request').href = mail(
    'Запрос о заказе Мнемо',
    'Здравствуйте! Подскажите, пожалуйста, когда можно будет заказать рамку Мнемо. Количество — ' +
      count +
      ' шт.',
  )
  $('#cart .mail-note').textContent = ''
  window.dispatchEvent(new Event('cartchange'))
}
render(count)
$('#basket').onclick = () => cart.showModal()
$('.qty button:first-child').onclick = () => render(count - 1)
$('.qty button:last-child').onclick = () => render(count + 1)
$('#add').onclick = () => render(1)
for (const trigger of [$('#order'), $('[data-cart]')]) {
  trigger.onclick = () => {
    render(count || 1)
    cart.showModal()
  }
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
