// Datapath admin · AI Poster Studio (client)
const $ = (sel) => document.querySelector(sel)
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

const RATIOS = { portrait: [2, 3], flyer: [3, 4], square: [1, 1], story: [9, 16], landscape: [16, 9], wide: [21, 9] }
const STYLE_NAMES = {
  brand: 'Datapath house', editorial: 'Editorial', data: 'Data infographic', photo: 'Photographic',
  minimal: 'Swiss minimal', bold: 'Bold event', academic: 'Academic', illustrated: 'Illustrated',
}
const IDEAS = [
  ['Training bootcamp', 'A 3-day hands-on SPSS, Stata and R data analysis bootcamp for postgraduate students and researchers in Nairobi. Small classes, certificate on completion. Register via WhatsApp.'],
  ['Hiring enumerators', 'We are recruiting experienced field enumerators for a household survey across several Kenyan counties. Must be fluent in English and Kiswahili and comfortable with KoboToolbox.'],
  ['M&E services', 'Promote our monitoring and evaluation services to NGOs and development partners: baseline, midline and endline evaluations, impact assessments and results frameworks.'],
  ['Thesis support', 'Help for master\'s and PhD students: proposal writing, data analysis, results interpretation and publication support. Confidential and deadline-friendly.'],
  ['Webinar', 'Free one-hour webinar: "Turning survey data into decisions with Power BI", for programme managers. Online, live Q&A.'],
  ['Holiday greeting', 'A warm festive season greeting from the Datapath team to our clients and partners, thanking them for a great year.'],
]

let refs = []
let options = null
let current = null
let library = []

// ------------------------------------------------------------- api
async function api(path, init = {}) {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
    credentials: 'same-origin',
  })
  if (res.status === 401 && !path.includes('/login')) { showGate(); throw new Error('Please sign in.') }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}

// Reads the server's newline-delimited JSON progress stream
async function streamJob(path, body, onEvent) {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' })
  if (res.status === 401) { showGate(); throw new Error('Please sign in.') }
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || `Request failed (${res.status})`)
  }
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  let error = null
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let i
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim()
      buf = buf.slice(i + 1)
      if (!line) continue
      const ev = JSON.parse(line)
      if (ev.type === 'error') error = ev.message
      else onEvent(ev)
    }
  }
  if (error) throw new Error(error)
}

// ------------------------------------------------------------- auth
function showGate() { $('#app').hidden = true; $('#gate').hidden = false; $('#login input').focus() }
async function showApp() {
  $('#gate').hidden = true; $('#app').hidden = false
  if (!options) {
    options = await api('/api/posters/options')
    buildControls()
  }
  loadLibrary()
}

$('#login').addEventListener('submit', async (e) => {
  e.preventDefault()
  const btn = e.target.querySelector('button')
  btn.disabled = true; $('#loginError').textContent = ''
  try {
    await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: e.target.password.value }) })
    e.target.reset()
    await showApp()
  } catch (err) { $('#loginError').textContent = err.message } finally { btn.disabled = false }
})
$('#logout').addEventListener('click', async () => { await api('/api/admin/logout', { method: 'POST' }).catch(() => {}); showGate() })

// ------------------------------------------------------------- controls
function buildControls() {
  $('#models').innerHTML = `<span>Creative director <b>${esc(options.director)}</b></span><span>Renderer <b>${esc(options.qualities.find((q) => q.value === 'studio')?.model)}</b></span>`

  $('#formats').innerHTML = options.formats.map((f, i) => {
    const [w, h] = RATIOS[f.value] || [1, 1]
    const scale = 26 / Math.max(w, h)
    return `<label><input type="radio" name="format" value="${f.value}" ${i === 0 ? 'checked' : ''} /><span><i style="width:${Math.round(w * scale)}px;height:${Math.round(h * scale)}px"></i>${esc(f.label.replace(/ \(.+\)/, ''))}<small>${f.label.match(/\((.+)\)/)?.[1] ?? ''}</small></span></label>`
  }).join('')

  $('#styles').innerHTML = options.styles.map((s, i) =>
    `<label><input type="radio" name="style" value="${s.value}" ${i === 0 ? 'checked' : ''} /><span>${esc(STYLE_NAMES[s.value] || s.value)}<small>${esc(s.description.split(':').pop().trim())}</small></span></label>`,
  ).join('')

  $('#quality').innerHTML = options.qualities.map((q) =>
    `<option value="${q.value}" ${q.value === 'studio' ? 'selected' : ''}>${esc(q.label)} · ${esc(q.model)}</option>`,
  ).join('')

  $('#ideas').innerHTML = IDEAS.map(([label], i) => `<button type="button" data-i="${i}">${esc(label)}</button>`).join('')
  $('#ideas').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return
    $('#briefText').value = IDEAS[b.dataset.i][1]; $('#briefText').focus()
  })
}

// ------------------------------------------------------------- reference images
async function downscale(file, max = 1536) {
  const bmp = await createImageBitmap(file)
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s)
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
  const url = c.toDataURL('image/jpeg', 0.88)
  return { mimeType: 'image/jpeg', data: url.split(',')[1], preview: url }
}
async function addFiles(files) {
  for (const f of [...files].filter((f) => /^image\//.test(f.type))) {
    if (refs.length >= 3) break
    refs.push(await downscale(f))
  }
  renderRefs()
}
function renderRefs() {
  $('#refs').innerHTML = refs.map((r, i) => `<figure><img src="${r.preview}" alt="Reference ${i + 1}" /><button type="button" data-i="${i}" aria-label="Remove">×</button></figure>`).join('')
}
$('#refInput').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = '' })
$('#refs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { refs.splice(+b.dataset.i, 1); renderRefs() } })
const drop = $('#drop')
;['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('is-over') }))
;['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('is-over') }))
drop.addEventListener('drop', (e) => addFiles(e.dataTransfer.files))

// ------------------------------------------------------------- progress
function setStage(stage, msg) {
  $('#progress').hidden = false
  const order = ['directing', 'rendering', 'done']
  const idx = order.indexOf(stage)
  document.querySelectorAll('.steps li').forEach((li) => {
    const i = order.indexOf(li.dataset.step)
    li.classList.toggle('is-done', i < idx || stage === 'done')
    li.classList.toggle('is-active', i === idx && stage !== 'done')
  })
  $('#progressMsg').textContent = msg || ''
  $('.progress__bar').hidden = stage === 'done'
}
function showError(msg) { const a = $('#alert'); a.textContent = msg; a.hidden = !msg }

function showConcept(c) {
  $('#concept').hidden = false
  const rows = [
    ['Headline', c.headline], ['Supporting line', c.subheadline],
    ['Details', (c.details || []).join(' · ')], ['Call to action', c.call_to_action],
    ['Layout', c.layout], ['Visual concept', c.visual_concept],
  ].filter(([, v]) => v)
  $('#conceptBody').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')
  $('#conceptPrompt').textContent = c.image_prompt
}

function resultCard(p) {
  return `<figure class="result" data-id="${p.id}">
    <button class="result__img" type="button" data-open="${p.id}"><img src="${p.imageUrl}" alt="${esc(p.title)}" /></button>
    <figcaption>
      <a class="btn btn--accent" href="${p.imageUrl}?download=1">Download</a>
      <button class="btn btn--line" type="button" data-open="${p.id}">Refine</button>
    </figcaption>
  </figure>`
}

// ------------------------------------------------------------- generate
$('#brief').addEventListener('submit', async (e) => {
  e.preventDefault()
  const f = e.target
  const fd = new FormData(f)
  const body = {
    brief: fd.get('brief'), exactText: fd.get('exactText'), audience: fd.get('audience'),
    format: fd.get('format'), style: fd.get('style'), quality: fd.get('quality'),
    variations: Number(fd.get('variations')), useLogo: f.useLogo.checked,
    references: refs.map(({ mimeType, data }) => ({ mimeType, data })),
  }
  const go = $('#go'); go.disabled = true; go.textContent = 'Generating…'
  showError(''); $('#empty').hidden = true; $('#concept').hidden = true
  const [w, h] = RATIOS[body.format] || [2, 3]
  $('#results').innerHTML = Array.from({ length: body.variations }, () => `<div class="skeleton" style="--ar:${w}/${h}"></div>`).join('')
  let got = 0
  try {
    await streamJob('/api/posters/generate', body, (ev) => {
      if (ev.type === 'stage') setStage(ev.stage, ev.message)
      if (ev.type === 'concept') showConcept(ev.concept)
      if (ev.type === 'poster') {
        const sk = $('#results .skeleton'); const html = resultCard(ev.poster)
        if (sk) sk.outerHTML = html; else $('#results').insertAdjacentHTML('beforeend', html)
        library.unshift(ev.poster); got++
        renderLibrary()
      }
      if (ev.type === 'done') {
        document.querySelectorAll('#results .skeleton').forEach((s) => s.remove())
        setStage('done', ev.failed ? `${got} saved. ${ev.failed} variation(s) could not be rendered.` : 'Saved to the library. Click a poster to refine it.')
      }
    })
  } catch (err) {
    document.querySelectorAll('#results .skeleton').forEach((s) => s.remove())
    if (!got) $('#empty').hidden = false
    $('#progress').hidden = true
    showError(err.message)
  } finally { go.disabled = false; go.textContent = 'Generate poster' }
})

document.addEventListener('click', (e) => {
  const o = e.target.closest('[data-open]')
  if (o) openViewer(o.dataset.open)
})

// ------------------------------------------------------------- library
async function loadLibrary() {
  try { library = (await api('/api/posters')).posters; renderLibrary() } catch (err) { showError(err.message) }
}
function renderLibrary() {
  $('#libCount').textContent = library.length ? `${library.length} poster${library.length === 1 ? '' : 's'}` : ''
  $('#library').innerHTML = library.length
    ? library.map((p) => `<button class="tile" type="button" data-open="${p.id}">
        <span class="tile__img"><img src="${p.imageUrl}" alt="" loading="lazy" /></span>
        <strong>${esc(p.title)}</strong>
        <small>${esc(p.formatLabel)} · ${new Date(p.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}${p.parentId ? ' · revision' : ''}</small>
      </button>`).join('')
    : '<p class="grid__empty">No posters yet. Your first one will be saved here.</p>'
}

// ------------------------------------------------------------- viewer
const viewer = $('#viewer')
function openViewer(id) {
  const p = library.find((x) => x.id === id); if (!p) return
  current = p
  $('#viewerImg').src = p.imageUrl; $('#viewerImg').alt = p.title
  $('#viewerTitle').textContent = p.title
  $('#viewerMeta').textContent = `${p.formatLabel} · ${p.qualityLabel}`
  $('#viewerBrief').textContent = p.brief
  $('#viewerDownload').href = `${p.imageUrl}?download=1`
  $('#refine').reset()
  viewer.showModal()
}
$('#viewerClose').addEventListener('click', () => viewer.close())
viewer.addEventListener('click', (e) => { if (e.target === viewer) viewer.close() })

$('#refine').addEventListener('submit', async (e) => {
  e.preventDefault()
  const btn = e.target.querySelector('button'); const label = btn.textContent
  btn.disabled = true; btn.textContent = 'Applying changes…'
  try {
    let made = null
    await streamJob(`/api/posters/${current.id}/refine`, { instruction: e.target.instruction.value }, (ev) => {
      if (ev.type === 'poster') made = ev.poster
    })
    if (made) {
      library.unshift(made); renderLibrary()
      $('#results').insertAdjacentHTML('afterbegin', resultCard(made)); $('#empty').hidden = true
      openViewer(made.id)
    }
  } catch (err) { alert(err.message) } finally { btn.disabled = false; btn.textContent = label }
})

$('#viewerReuse').addEventListener('click', () => {
  $('#briefText').value = current.brief.split('\n\nRevision:')[0]
  const fmt = document.querySelector(`input[name="format"][value="${current.format}"]`); if (fmt) fmt.checked = true
  const st = document.querySelector(`input[name="style"][value="${current.style}"]`); if (st) st.checked = true
  viewer.close(); window.scrollTo({ top: 0, behavior: 'smooth' }); $('#briefText').focus()
})

$('#viewerDelete').addEventListener('click', async () => {
  if (!confirm('Delete this poster permanently?')) return
  try {
    await api(`/api/posters/${current.id}`, { method: 'DELETE' })
    library = library.filter((p) => p.id !== current.id); renderLibrary()
    document.querySelector(`.result[data-id="${current.id}"]`)?.remove()
    viewer.close()
  } catch (err) { alert(err.message) }
})

// ------------------------------------------------------------- boot
api('/api/admin/session')
  .then((s) => {
    if (s.signedIn) return showApp()
    showGate()
    if (!s.configured) $('#loginError').textContent = 'Admin access is not set up yet. Add the ADMIN_PASSWORD environment variable in Netlify, then redeploy.'
  })
  .catch(() => showGate())
