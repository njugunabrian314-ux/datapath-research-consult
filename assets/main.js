// Mobile navigation
const toggle = document.querySelector('[data-nav-toggle]')
const nav = document.querySelector('[data-nav]')
toggle?.addEventListener('click', () => {
  const open = nav.classList.toggle('is-open')
  toggle.setAttribute('aria-expanded', String(open))
  document.body.classList.toggle('nav-open', open)
})

// Sticky header shadow
const header = document.querySelector('[data-header]')
const onScroll = () => header?.classList.toggle('is-scrolled', window.scrollY > 40)
onScroll()
window.addEventListener('scroll', onScroll, { passive: true })

// Portfolio filters
const filters = document.querySelector('[data-filters]')
filters?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-filter]')
  if (!btn) return
  const cat = btn.dataset.filter
  filters.querySelectorAll('[data-filter]').forEach((b) => {
    b.classList.toggle('is-active', b === btn)
    b.setAttribute('aria-pressed', String(b === btn))
  })
  document.querySelectorAll('[data-filter-grid] [data-cat]').forEach((card) => {
    card.hidden = cat !== 'All' && card.dataset.cat !== cat
  })
})

// Prefill forms from links like /contact?subject=… or /courses?course=…
const params = new URLSearchParams(location.search)
const prefill = (selector, value) => {
  const el = document.querySelector(selector)
  if (el && value) el.value = value
}
prefill('form[name="contact"] [name="subject"]', params.get('subject') && `Enquiry: ${params.get('subject')}`)
prefill('form[name="course-registration"] [name="course"]', params.get('course'))
prefill('form[name="contact"] [name="interest"]', params.get('interest'))
document.querySelectorAll('[data-course]').forEach((a) =>
  a.addEventListener('click', (e) => {
    const select = document.querySelector('form[name="course-registration"] [name="course"]')
    if (!select) return
    e.preventDefault()
    select.value = a.dataset.course
    document.getElementById('register').scrollIntoView({ behavior: 'smooth' })
    history.replaceState(null, '', `?course=${encodeURIComponent(a.dataset.course)}#register`)
  }),
)

// Tailored thank-you copy
const thanks = {
  contact: ['Thank you. Your brief is on its way.', 'We’ll reply within 1–2 business days to arrange a short scoping call.'],
  newsletter: ['You’re subscribed.', 'Look out for our next evidence brief in your inbox.'],
  course: ['Registration received.', 'We’ll send intake dates, fees and the course outline within 1–2 business days.'],
  careers: ['Thank you for your interest.', 'Your profile has joined our pool. We’ll reach out when an assignment matches your expertise.'],
}
const t = thanks[params.get('form')]
if (t && document.querySelector('[data-thanks-title]')) {
  document.querySelector('[data-thanks-title]').textContent = t[0]
  document.querySelector('[data-thanks-text]').textContent = t[1]
}

// Reveal on scroll, staggered within each group
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target) } })
  }, { rootMargin: '0px 0px -8% 0px' })
  const groups = '.head, .needs__intro, .needs__list li, .area, .timeline__step, .assure__media, .assure__grid article, .work__feature, .work__list article, .split__media, .split__copy, .faq, .package, .service__copy, .service__media, .values article, .person, .vm article, .formats article, .course, .project, .form, .form-layout__intro, .contact__info > *, .cta__inner'
  document.querySelectorAll(groups).forEach((el) => {
    const sibs = [...el.parentElement.children].filter((c) => c.matches(groups))
    el.style.setProperty('--rd', `${Math.min(sibs.indexOf(el), 5) * 0.08}s`)
    el.classList.add('reveal'); io.observe(el)
  })
}
