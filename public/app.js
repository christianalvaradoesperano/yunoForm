/* ══════════════════════════════════════════════════════════════════════════
   Coppel — Multi-SDK demo
   Headless Web SDK (tarjetas) + SDK Lite (APMs) · journey completo · invitado/registrado
   ══════════════════════════════════════════════════════════════════════════ */
'use strict'

const CFG = { country: 'MX', currency: 'MXN', language: 'es', amount: 960 }   // $960 MXN — Yuno usa unidades mayores (decimal), no centavos
const state = {
  mode: null, session: null, methods: [], storedCards: [],
  selectedVaulted: null, yuno: null, api: null, liteStarted: false,
}

/* ── tiny helpers ─────────────────────────────────────────────────────────── */
const $  = (s, r = document) => r.querySelector(s)
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s))
async function apiCall(path, body) {
  const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}
  const r = await fetch(path, opt)
  return r.json()
}
function maskNum(n) { const s = String(n || '').replace(/\s+/g, ''); return s.length < 8 ? '••••' : s.slice(0, 6) + '••••••' + s.slice(-4) }

/* ── Live inspector ───────────────────────────────────────────────────────── */
const inspBody = $('#insp-body')
let inspCount = 0
function fmt(v) {
  if (v == null) return '—'
  if (typeof v === 'string') return v
  try { return JSON.stringify(v, null, 2) } catch { return String(v) }
}
function statusClass(s) {
  if (typeof s === 'number') return s < 300 ? 's2' : 's4'
  return 'sc'
}
function addEntry(e) {
  if (inspCount === 0) { inspBody.innerHTML = ''; $('#insp').classList.add('open') }  // reveal drawer on first activity
  inspCount++
  $('#insp-count').textContent = inspCount
  $$('.entry.open', inspBody).forEach(n => n.classList.remove('open'))  // keep only the newest expanded
  const node = document.createElement('div')
  node.className = 'entry'
  node.innerHTML = `
    <div class="ehead">
      <span class="layer ${e.layer || 'api'}">${e.layer || 'api'}</span>
      <span class="elabel">${e.label || ''}</span>
      <span class="ep">${e.endpoint || ''}</span>
      <span class="st ${statusClass(e.status)}">${e.status ?? ''}</span>
    </div>
    <div class="ebody">
      <div class="col"><h6>Request</h6><pre class="req">${fmt(e.request)}</pre></div>
      <div class="col"><h6>Response</h6><pre class="res">${fmt(e.response)}</pre></div>
    </div>`
  node.querySelector('.ehead').onclick = () => { node.classList.toggle('open'); syncInspPad() }
  inspBody.appendChild(node)
  inspBody.scrollTop = inspBody.scrollHeight
  node.classList.add('open')   // keep the newest expanded
  syncInspPad()
  return node
}
// Reserve page space so the fixed inspector never covers content (bottom OR right dock).
function syncInspPad() {
  const insp = $('#insp'); const open = insp.classList.contains('open'); const right = insp.classList.contains('dock-right')
  if (right) {
    document.body.style.paddingBottom = '0'
    document.body.style.paddingRight = (open ? insp.offsetWidth : 0) + 'px'
  } else {
    document.body.style.paddingRight = '0'
    document.body.style.paddingBottom = (open ? insp.offsetHeight : 48) + 'px'
  }
}
// Toggle the inspector between bottom (horizontal) and right (vertical) docking.
$('#insp-dock').onclick = (e) => {
  e.stopPropagation()
  const insp = $('#insp'); const right = insp.classList.toggle('dock-right')
  insp.classList.add('open')
  $('#insp-dock-label').textContent = right ? 'Ver abajo' : 'Ver a la derecha'
  syncInspPad()
}
function updateEntry(node, patch) {
  if (!node) return
  if ('status' in patch) { const st = node.querySelector('.st'); st.textContent = patch.status; st.className = 'st ' + statusClass(patch.status) }
  if ('response' in patch) node.querySelector('.res').textContent = fmt(patch.response)
  if ('request' in patch) node.querySelector('.req').textContent = fmt(patch.request)
}
function pushDebug(arr) { (arr || []).forEach(d => addEntry({ layer: d.layer || 'api', label: d.label, endpoint: `${d.method || ''} ${d.endpoint || ''}`.trim(), status: d.status, request: d.request, response: d.response })) }
$('#insp-bar').onclick = () => { $('#insp').classList.toggle('open'); syncInspPad() }

/* ── Right rail ───────────────────────────────────────────────────────────── */
function railHTML() {
  const hola = state.mode === 'registered'
    ? `<div class="hola"><b>¡Hola, ${state.session?.customer?.firstName || 'Carlos'}!</b><a>Ver más</a></div>` : ''
  return `${hola}
  <div class="card summary">
    <h3>Resumen de tu compra</h3>
    <div class="sum-box">
      <div class="sum-row"><span>Subtotal (1 producto)</span><span>$1,599</span></div>
      <div class="sum-row"><span>Descuento</span><span>-$639</span></div>
      <div class="sum-row"><span>Envío</span><span class="green">Gratis</span></div>
      <div class="sum-row total"><span>Total de contado (IVA incluido)</span><span>$960</span></div>
    </div>
    <div class="envinfo"><span class="i">i</span> Tu envío es gratis a partir de $499</div>
  </div>
  <div class="card">
    <h3 style="font-size:19px;font-weight:700;margin-bottom:6px">Tus productos</h3>
    <div class="muted" style="font-size:14px;margin-bottom:10px">🚚 Para recibir a domicilio (1)</div>
    ${state.mode === 'registered' ? `<b>Carlos Medina</b> <a style="float:right">Cambiar domicilio</a>
      <p class="muted" style="font-size:13px;margin:6px 0 14px">Av. Insurgentes Centro 37, 06470, CIUDAD DE MEXICO</p>` : ''}
    <div class="prod"><div class="thumb">👟</div>
      <div class="pmeta"><b>Tenis para Correr Adidas Galaxy 7 para Hombre</b><br>
        Total de contado: $960<br><span class="green">Llega el 03 de agosto</span><br>
        <span class="muted">Vendido por <b>Coppel</b> · Talla: 30 · Cantidad: 1</span></div>
    </div>
  </div>`
}
function renderRails() { $$('[data-rail]').forEach(el => { if (!el.closest('.screen').classList.contains('hidden')) el.innerHTML = railHTML() }) }

/* ── Stepper ──────────────────────────────────────────────────────────────── */
const CHECK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6L9 17l-5-5"/></svg>`
const TRUCK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="15" height="13" rx="2"/><path d="M16 8h4l3 3v5h-7"/><circle cx="5.5" cy="18.5" r="2"/><circle cx="18.5" cy="18.5" r="2"/></svg>`
const CARDI = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>`
function updateStepper(screen) {
  const show = ['delivery', 'personal', 'hub', 'card', 'apm'].includes(screen)
  $('#stepper').classList.toggle('hidden', !show)
  if (!show) return
  const n1 = $('#stp-1'), n2 = $('#stp-2'), line = $('#stp-line')
  const inPay = ['hub', 'card', 'apm'].includes(screen)
  n1.className = 'node ' + (inPay ? 'done' : 'active')
  n1.querySelector('.bubble').innerHTML = inPay ? CHECK : TRUCK
  n2.className = 'node ' + (inPay ? 'active' : '')
  n2.querySelector('.bubble').innerHTML = CARDI
  line.className = 'line ' + (inPay ? 'fill' : '')
}

/* ── Navigation ───────────────────────────────────────────────────────────── */
function go(screen) {
  $$('.screen').forEach(s => s.classList.toggle('hidden', s.dataset.screen !== screen))
  updateStepper(screen)
  renderRails()
  window.scrollTo({ top: 0, behavior: 'smooth' })
  if (screen === 'hub') loadMethods()
  if (screen === 'card') enterCard()
}
document.addEventListener('click', e => { const t = e.target.closest('[data-go]'); if (t) go(t.dataset.go) })

/* ── Session creation (identify) ──────────────────────────────────────────── */
async function startSession(mode) {
  state.mode = mode
  const r = await apiCall('/api/session', { mode, amount: CFG.amount })
  pushDebug(r._debug)
  if (r.error) { alert('No se pudo crear la sesión: ' + r.error); return }
  state.session = r
  go('delivery')
}
$('#id-registered').onclick = () => startSession('registered')
$('#id-guest').onclick = () => startSession('guest')
$('#delivery-next').onclick = () => go(state.mode === 'guest' ? 'personal' : 'hub')
$('#personal-next').onclick = () => {
  // Capture guest personal data → goes inline into customer_payer at Create Payment.
  state.guest = {
    firstName: $('#g-first').value.trim(), lastName: $('#g-last').value.trim(),
    phone: $('#g-phone').value.trim(), email: $('#g-email').value.trim(), phoneCountryCode: '52',
  }
  go('hub')
}

/* toggle guest/registered address blocks */
function applyModeUI() {
  const reg = state.mode === 'registered'
  $('#addr-registered').classList.toggle('hidden', !reg)
  $('#addr-guest').classList.toggle('hidden', reg)
  $('#f-alias-wrap').classList.toggle('hidden', !reg)
  $('#save-wrap').classList.toggle('hidden', !reg)
}

/* ── Payment hub (live methods) ───────────────────────────────────────────── */
async function loadMethods() {
  applyModeUI()
  const box = $('#hub-methods')
  box.innerHTML = '<div class="spinner"></div>'
  const r = await apiCall('/api/payment-methods?session=' + encodeURIComponent(state.session.checkoutSession))
  pushDebug(r._debug)
  const raw = r.methods
  const list = Array.isArray(raw) ? raw : (raw?.data || [])
  state.methods = list
  const has = t => list.some(m => (m.type || '').toUpperCase() === t)
  const cat = c => list.some(m => (m.category || '').toUpperCase() === c)
  // Cash / establecimiento = category TICKET (OXXO, 7ELEVEN, farmacias…)
  state.cashMethods = list.filter(m => (m.category || '').toUpperCase() === 'TICKET')
  const off = '<span class="pill-off">No habilitado en esta cuenta</span>'
  const chev = '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18l6-6-6-6"/></svg>'
  const rows = [
    { key: 'CREDITO', name: 'Crédito Coppel', sub: 'Paga a plazos con tu línea de crédito', icon: coppelDots(), enabled: false, note: '<span class="pill-off">Flujo propio de Coppel</span>' },
    { key: 'CARD', name: 'Tarjeta de crédito/débito', sub: 'Visa, Mastercard, American Express', icon: iconCard(), enabled: has('CARD'), act: () => go('card') },
    { key: 'EFECTIVO', name: 'Efectivo en establecimiento', sub: 'OXXO, 7-Eleven, farmacias y más', icon: iconCash(), enabled: state.cashMethods.length > 0, act: () => enterApm('cash') },
    { key: 'PAYPAL', name: 'PayPal', sub: 'Paga con tu cuenta PayPal', icon: iconPaypal(), enabled: has('PAYPAL'), act: () => enterApm('paypal') },
  ]
  box.innerHTML = rows.map((row, i) => `
    <div class="mrow ${row.enabled ? 'clickable' : 'disabled'}" data-row="${row.key}" data-i="${i}">
      <div class="micon">${row.icon}</div>
      <div class="mtxt"><b>${row.name}</b><small>${row.sub}</small></div>
      ${row.enabled ? chev : (row.note || off)}
    </div>`).join('')
  $$('#hub-methods .mrow.clickable').forEach(el => { const row = rows[+el.dataset.i]; el.onclick = row.act })
}
function coppelDots() { return `<span style="display:flex;gap:3px"><i style="width:9px;height:9px;border-radius:50%;background:#FFD400"></i><i style="width:9px;height:9px;border-radius:50%;background:#2540D4"></i><i style="width:9px;height:9px;border-radius:50%;background:#2540D4"></i></span>` }
function iconCard() { return `<svg viewBox="0 0 24 24" width="34" fill="none" stroke="#2540D4" stroke-width="1.8"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></svg>` }
function iconCash() { return `<svg viewBox="0 0 24 24" width="34" fill="none" stroke="#2540D4" stroke-width="1.8"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>` }
function iconPaypal() { return `<span style="color:#003087;font-weight:800;font-style:italic;font-size:20px">P</span>` }

/* ── APMs (SDK Lite): efectivo/establecimiento + PayPal ───────────────────── */
async function startLite() {
  if (state.liteStarted) return
  if (!state.yuno) state.yuno = await Yuno.initialize(state.session.publicApiKey)
  const liteNode = addEntry({ layer: 'sdk', label: 'startCheckout (SDK Lite)', endpoint: 'yuno.startCheckout', status: '…', request: { checkoutSession: state.session.checkoutSession, countryCode: CFG.country }, response: '(inicializando)' })
  await state.yuno.startCheckout({
    checkoutSession: state.session.checkoutSession,
    elementSelector: '#yuno-payment-form',
    countryCode: CFG.country, language: CFG.language,
    showPaymentStatus: false, showPayButton: false, showLoading: false,
    renderMode: { type: 'element', elementSelector: { apmForm: '#yuno-payment-form', actionForm: '#yuno-action-form' } },
    async yunoCreatePayment(oneTimeToken) {
      addEntry({ layer: 'sdk', label: `Token OTT (${state.currentApm})`, endpoint: 'yunoCreatePayment', status: 'OTT', request: { paymentMethodType: state.currentApm }, response: { one_time_token: oneTimeToken } })
      const pay = await apiCall('/api/pay', {
        oneTimeToken, checkoutSession: state.session.checkoutSession,
        merchantOrderId: state.session.merchantOrderId, amount: state.session.amount,
        customerId: state.session.customerId, paymentMethodType: state.currentApm,
        guest: state.mode === 'guest' ? state.guest : undefined,
      })
      pushDebug(pay._debug)
      state.lastPay = pay
      if (pay.error) { closeOverlay(); showResult('ERROR', pay); return }
      const ticket = pay.payment_method?.payment_method_detail?.ticket
      const isCash = state.cashMethods.some(m => (m.type || '').toUpperCase() === state.currentApm) || !!ticket
      closeOverlay()
      if (isCash) {
        // Solo mostrar la ficha si el pago realmente la generó; si fue rechazado → TYP rechazado.
        const st = String(pay.status || '').toUpperCase()
        const declined = ['DECLINED', 'REJECTED', 'ERROR', 'FAILED', 'CANCELLED', 'EXPIRED'].includes(st)
          || String(pay.sub_status || '').toUpperCase() === 'DECLINED'
        const hasFicha = ticket && (ticket.redirect_url || ticket.provider_number || ticket.provider_barcode)
        if (declined || !hasFicha) showResult(st || 'ERROR', pay)
        else renderVoucher(pay)
      }
      else if (pay.checkout?.sdk_action_required) { state.yuno.continuePayment({ showPaymentStatus: false }) } // PayPal redirect
      else { showResult(pay.status, pay) }
    },
    yunoPaymentResult(status) {
      if (state.cardResultResolver) { const r = state.cardResultResolver; state.cardResultResolver = null; r(status) }
      else showResult(status, state.lastPay)
    },
    yunoError(err) {
      if (state.cardResultResolver) { const r = state.cardResultResolver; state.cardResultResolver = null; r(null) }
      else { closeOverlay(); showResult('ERROR', { error: (err && (err.message || err.type)) || 'Error del SDK Lite' }) }
    },
  })
  updateEntry(liteNode, { status: 'OK', response: '(SDK Lite listo)' })
  state.liteStarted = true
}
async function enterApm(kind) {
  go('apm')
  state.apmKind = kind
  // Clear any leftover SDK mount (e.g. the PayPal external button) so it doesn't linger
  // in the cash/establishment view (they share #yuno-payment-form).
  try { state.yuno && typeof state.yuno.unmountAllExternalButtons === 'function' && state.yuno.unmountAllExternalButtons() } catch (e) { /* noop */ }
  const pf = $('#yuno-payment-form'); if (pf) pf.innerHTML = ''
  const loading = $('#apm-loading')
  $('#apm-cash-list').innerHTML = ''; $('#apm-pay-card').classList.add('hidden'); loading.classList.remove('hidden')
  try { await startLite() }
  catch (e) { loading.classList.add('hidden'); showResult('ERROR', { error: 'No se pudo iniciar SDK Lite: ' + (e.message || e) }); return }
  loading.classList.add('hidden')
  if (kind === 'cash') {
    $('#apm-title').textContent = 'Selecciona un establecimiento para pagar'
    $('#apm-subtitle').classList.remove('hidden')
    $('#apm-pay-card').classList.remove('hidden'); $('#apm-pay').disabled = true   // gris hasta seleccionar
    renderCashList()
  } else {
    $('#apm-title').textContent = 'Paga con PayPal'
    $('#apm-subtitle').classList.add('hidden')
    state.currentApm = 'PAYPAL'
    $('#apm-cash-list').innerHTML = '<p class="pay-subnote" style="margin-bottom:14px">Continúa con el botón de PayPal. Se abrirá PayPal para completar tu pago de forma segura.</p>'
    $('#apm-pay-card').classList.add('hidden')   // PayPal es botón externo que renderiza Yuno
    await mountApm('PAYPAL')
  }
}
/* Fixed Coppel establishment order: Tienda Coppel + BanCoppel first, then Yuno cash methods. */
function renderCashList() {
  const up = t => (t || '').toUpperCase()
  const oxxo = state.cashMethods.find(m => up(m.type) === 'OXXO')
  const seven = state.cashMethods.find(m => ['7ELEVEN', 'SEVEN_ELEVEN'].includes(up(m.type)))
  const farma = state.cashMethods.find(m => /FARMAC|BENAVID|AHORRO/.test(up(m.type)))
  const estab = logo => `<div class="mrow mrow-col" data-yuno="0">
      <div class="micon">${logo}</div><div class="mrow-body"></div>
      <div class="mrow-legend"><span class="pill-off">Flujo propio de Coppel — fuera del demo Yuno</span></div></div>`
  const yunoRow = (m, label, type, fallbackLogo) => {
    const on = !!m
    const icon = m && m.icon ? `<img src="${m.icon}" alt="${label}">` : fallbackLogo
    return `<div class="mrow mrow-col ${on ? 'yuno-on' : ''}" data-yuno="${on ? 1 : 0}" data-type="${on ? up(m.type) : type}">
      <div class="micon">${icon}</div><div class="mrow-body"></div>
      ${on ? '<span class="radio" style="border:2px solid #B9BBC7;width:20px;height:20px;border-radius:50%"></span>' : ''}
      <div class="mrow-legend">${on ? '' : '<span class="pill-off">No habilitado en esta cuenta</span>'}</div></div>`
  }
  $('#apm-cash-list').innerHTML = [
    estab(`<span class="logo-badge logo-tienda">🏪&nbsp;Tienda Coppel</span>`),
    estab(`<span class="logo-badge logo-bancoppel">BanCoppel</span>`),
    estab(`<span class="logo-banks">citibanamex&nbsp;·&nbsp;HSBC&nbsp;·&nbsp;BBVA</span>`),
    yunoRow(oxxo, 'OXXO', 'OXXO', `<span class="logo-badge logo-oxxo">OXXO</span>`),
    yunoRow(seven, '7-Eleven', '7ELEVEN', `<span class="logo-7e"><span class="g">7</span>-<span class="o">Ele</span><span class="r">ven</span></span>`),
    yunoRow(farma, 'Farmacias del Ahorro · Benavides', 'FARMACIA', `<span class="logo-farmacia">Farmacias del Ahorro · Benavides</span>`),
  ].join('')
  $$('#apm-cash-list .mrow').forEach(el => {
    el.onclick = () => (el.dataset.yuno === '1' ? selectCash(el) : showEstabNote(el))
  })
}
async function selectCash(el) {
  const type = el.dataset.type
  state.currentApm = type
  $$('#apm-cash-list .mrow').forEach(x => { x.classList.remove('sel', 'shownote'); const r = x.querySelector('.radio'); if (r) r.style.background = '' })
  el.classList.add('sel'); const r = el.querySelector('.radio'); if (r) r.style.background = 'var(--brand)'
  const fee = commissionFor(type)
  el.querySelector('.mrow-legend').innerHTML =
    `Fecha límite de pago: <b>${dueDateStr()}</b>. Te cobrarán una <b>comisión de $${fee} pesos</b> y tu pago se reflejará en máximo 48 horas`
  await mountApm(type)
  $('#apm-pay').disabled = false   // se ilumina
}
function showEstabNote(el) {
  state.currentApm = null
  $$('#apm-cash-list .mrow').forEach(x => { x.classList.remove('sel', 'shownote'); const r = x.querySelector('.radio'); if (r) r.style.background = '' })
  el.classList.add('shownote')
  $('#apm-pay').disabled = true
}
const COMMISSION = { OXXO: 17, '7ELEVEN': 10, SEVEN_ELEVEN: 10, FARMACIA: 12 }
function commissionFor(t) { return COMMISSION[t] || 12 }
function dueDateStr() {
  const d = new Date(); d.setDate(d.getDate() + 5)
  const m = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
  return `${String(d.getDate()).padStart(2, '0')}/${m[d.getMonth()]}/${d.getFullYear()}`
}
async function mountApm(type) {
  try {
    if (type === 'PAYPAL') {
      // PayPal is an EXTERNAL button (not compatible with checkout-lite mounting).
      await state.yuno.mountExternalButtons([
        { paymentMethodType: 'PAYPAL', elementSelector: '#yuno-payment-form', checkoutSession: state.session.checkoutSession },
      ])
    } else {
      await state.yuno.mountCheckoutLite({ paymentMethodType: type })
    }
  } catch (e) { console.warn('mount', type, e.message || e) }
}
$('#apm-pay').onclick = () => {
  if ($('#apm-pay').disabled) return
  showOverlay('', `<div style="text-align:center;padding:4px 0"><div class="spinner"></div>
    <h3 style="margin-top:14px;font-size:20px;font-weight:700">Estamos realizando tu pedido</h3>
    <p style="color:var(--muted);margin-top:6px">Por favor, no cierres esta pantalla</p></div>`)
  try { state.yuno.submitOneTimeTokenForm() }
  catch (e) { closeOverlay(); showResult('ERROR', { error: String(e.message || e) }) }
}

/* ── Card tab (Headless) ──────────────────────────────────────────────────── */
async function enterCard() {
  applyModeUI()
  state.selectedVaulted = null
  $('#addform').classList.remove('hidden')
  $('#stored-wrap').classList.add('hidden')
  $('#stored-cvv-field').classList.add('hidden')
  try { await initSecureFields() } catch (e) { console.warn('secureFields', e.message || e) }
  if (state.mode === 'registered' && state.session?.customerId) {
    const r = await apiCall('/api/stored-cards?customerId=' + encodeURIComponent(state.session.customerId))
    pushDebug(r._debug)
    state.storedCards = r.payment_methods || []
    if (state.storedCards.length) renderStored()
  }
  validateCard()
}
function renderStored() {
  $('#stored-wrap').classList.remove('hidden')
  const list = $('#stored-list')
  list.innerHTML = state.storedCards.map((c, i) => {
    const d = c.card_data || {}
    const last = d.lfd || '····'
    const brand = (d.brand || c.type || 'CARD').toUpperCase()
    // Yuno's auto name is "VISA ****1234" — show a friendly "Tarjeta Visa" instead of duplicating the number.
    const isAuto = new RegExp(`^${brand}\\s*\\*`, 'i').test(c.name || '')
    const alias = (c.name && !isAuto) ? c.name : `Tarjeta ${brand.charAt(0) + brand.slice(1).toLowerCase()}`
    const exp = d.expiration_month ? `${String(d.expiration_month).padStart(2, '0')}/${d.expiration_year}` : ''
    const badge = brandImg(brand.toLowerCase()) ? `<img src="${brandImg(brand.toLowerCase())}" alt="${brand}">` : brand
    return `<div class="scard" data-i="${i}" data-token="${c.vaulted_token || ''}">
      <span class="salias">${alias}</span>
      <span class="sbadge">${badge} ****${last}</span>
      <span class="svence">Vence: ${exp}</span>
      <a class="sdelete" data-token="${c.vaulted_token || ''}">Eliminar</a></div>`
  }).join('')
  $$('#stored-list .scard').forEach(el => el.onclick = e => { if (e.target.closest('.sdelete')) return; selectStored(Number(el.dataset.i)) })
  $$('#stored-list .sdelete').forEach(el => el.onclick = e => { e.stopPropagation(); confirmDeleteCard(el.dataset.token) })
}
function selectStored(i) {
  const c = state.storedCards[i]
  state.selectedVaulted = c.vaulted_token || c.token || c.id
  $$('#stored-list .scard').forEach((el, j) => el.classList.toggle('sel', j === i))
  $('#stored-cvv-field').classList.remove('hidden')
  $('#addform').classList.add('hidden')
  validateCard()
}
$('#stored-cvv')?.addEventListener('input', validateCard)
function confirmDeleteCard(token) {
  if (!token) return
  showOverlay('Eliminar tarjeta', `<p style="line-height:1.6">¿Seguro que deseas eliminar esta tarjeta guardada? Se quitará de tus tarjetas (unenroll en Yuno).</p>
    <div style="display:flex;gap:12px;margin-top:22px">
      <button class="btn-ghost" id="del-cancel">Cancelar</button>
      <button class="btn" id="del-ok">Eliminar</button></div>`)
  $('#del-cancel').onclick = closeOverlay
  $('#del-ok').onclick = () => deleteCard(token)
}
async function deleteCard(token) {
  const okBtn = $('#del-ok'); if (okBtn) { okBtn.disabled = true; okBtn.textContent = 'Eliminando…' }
  const r = await apiCall('/api/unenroll', { customerId: state.session.customerId, vaultedToken: token })
  pushDebug(r._debug)
  closeOverlay()
  if (r.error) { showResult('ERROR', r); return }
  state.storedCards = state.storedCards.filter(c => (c.vaulted_token || '') !== token)
  if (state.selectedVaulted === token) { state.selectedVaulted = null; $('#stored-cvv-field').classList.add('hidden') }
  if (state.storedCards.length) { renderStored() }
  else { $('#stored-wrap').classList.add('hidden'); $('#addform').classList.remove('hidden') }
  validateCard()
}
$('#add-new-toggle').onclick = () => {
  state.selectedVaulted = null
  $$('#stored-list .scard').forEach(el => el.classList.remove('sel'))
  $('#stored-cvv-field').classList.add('hidden')
  $('#addform').classList.remove('hidden')
  validateCard()
}

/* ── Secure Fields card layer ─────────────────────────────────────────────────
   Merchant keeps 100% of the UI/copies. The 3 sensitive inputs are Yuno iframes;
   Yuno validates (format, Luhn, BRAND, ISSUER) and hands that to the merchant via
   onChange/onBlur EVENTS — which we surface in the live inspector. */
function brandImg(b) {
  const map = {
    visa: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 16'><rect width='48' height='16' rx='2' fill='%231A1F71'/><text x='24' y='12' font-family='Arial' font-size='11' font-weight='bold' fill='white' text-anchor='middle'>VISA</text></svg>",
    mastercard: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 30'><circle cx='19' cy='15' r='11' fill='%23EB001B'/><circle cx='29' cy='15' r='11' fill='%23F79E1B' fill-opacity='0.9'/></svg>",
    amex: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 16'><rect width='48' height='16' rx='2' fill='%23006FCF'/><text x='24' y='12' font-family='Arial' font-size='8' font-weight='bold' fill='white' text-anchor='middle'>AMEX</text></svg>",
    master: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 30'><circle cx='19' cy='15' r='11' fill='%23EB001B'/><circle cx='29' cy='15' r='11' fill='%23F79E1B' fill-opacity='0.9'/></svg>",
  }
  return map[b]
}
let sf = null                     // secureFields instance
const SF_FIELDS = {}              // field handles (pan/expiration/cvv)
let cvvShown = false
let sfStoredCvv = null            // secure CVV field for vaulted payments
let nameTouched = false
const SF_ERR = { pan: true, expiration: true, cvv: true, storedCvv: true }
const SF_TOUCHED = { pan: false, expiration: false, cvv: false }
const SF_LAST = {}
const SF_STYLES = [
  ".Yuno-text-field,.Yuno-text-field__container{border:none!important;background:transparent!important;box-shadow:none!important;padding:0!important;margin:0!important;}",
  ".Yuno-text-field__content{border:1.5px solid #7B8194;border-radius:8px;background:#fff;box-shadow:none;padding:0 14px;min-height:50px;display:flex;align-items:center;}",
  ".Yuno-text-field__content.focus{border-color:#2540D4;box-shadow:0 0 0 1px #2540D4;}",
  ".Yuno-text-field__input{font-family:'Poppins',sans-serif;color:#1B1B3A;font-size:15px;border:none!important;background:transparent!important;box-shadow:none!important;padding:0;}",
  ".Yuno-text-field__label{display:none!important;}.Yuno-text-field__error,.Yuno-text-field__message,.Yuno-text-field__helper{display:none!important;}",
].join('')
// Secure Fields has no CVV mask prop — inject CSS text-security to mask the value (toggled via updateProps).
const SF_MASK = "input,.Yuno-text-field__input,.Yuno-text-field input{-webkit-text-security:disc !important;text-security:disc !important;-webkit-text-stroke:0;}"

function setInvalid(id, bad) { $(id).classList.toggle('invalid', bad) }

// Log a Secure Fields event to the live inspector (throttled to state changes).
function sfEvent(field, type, a) {
  const data = a && a.data
  const iin = data && data.cardIIN
  const valid = a ? !a.error : null
  const sig = type + '|' + valid + '|' + (iin && iin.brand || '')
  if (type === 'onChange' && SF_LAST[field] === sig) return
  SF_LAST[field] = sig
  const resp = { valid, error: a ? !!a.error : undefined }
  if (iin) resp.cardIIN = { brand: iin.brand, scheme: iin.scheme, issuer_name: iin.issuer_name, type: iin.type }
  if (data && Array.isArray(data.installments) && data.installments.length) resp.installments = data.installments.length + ' opciones'
  addEntry({ layer: 'event', label: `Secure Fields · ${field}.${type}`, endpoint: 'evento del iframe (Yuno → merchant)', status: a && a.error ? 'INVÁLIDO' : 'OK', request: null, response: resp })
}

async function initSecureFields() {
  if (sf) return
  if (!state.yuno) state.yuno = await Yuno.initialize(state.session.publicApiKey)
  const node = addEntry({ layer: 'sdk', label: 'Secure Fields init', endpoint: 'yuno.secureFields', status: '…', request: { countryCode: CFG.country, checkoutSession: state.session.checkoutSession, customerSession: state.session.customerSession ? '(registrado)' : null }, response: '(montando iframes)' })
  sf = await state.yuno.secureFields({ countryCode: CFG.country, checkoutSession: state.session.checkoutSession, installmentEnable: true, language: CFG.language, customerSession: state.session.customerSession || undefined })
  const mk = (name, mount) => { const f = sf.create({ name, options: {
    showError: false, validationType: name === 'pan' ? 'on_blur_full' : undefined, styles: name === 'cvv' ? SF_STYLES + SF_MASK : SF_STYLES,
    onChange: a => { SF_ERR[name] = !!(a && a.error); sfEvent(name, 'onChange', a); if (name === 'pan') onPanChange(a); refreshSfErrors(); validateCard() },
    onBlur: () => { SF_TOUCHED[name] = true; sfEvent(name, 'onBlur'); refreshSfErrors() },
  } }); f.render(mount); SF_FIELDS[name] = f; return f }
  mk('pan', '#sf-pan'); mk('expiration', '#sf-exp'); mk('cvv', '#sf-cvv')
  $('#sf-name').addEventListener('input', validateCard)
  $('#sf-name').addEventListener('blur', () => { nameTouched = true; refreshSfErrors() })
  updateEntry(node, { status: 'OK', response: '(Secure Fields listo — 3 iframes)' })
}
// Mount the secure CVV field used to pay with a saved (vaulted) card.
async function mountStoredCvv() {
  if (sfStoredCvv || !sf) return
  sfStoredCvv = sf.create({ name: 'cvv', options: {
    showError: false, styles: SF_STYLES,
    onChange: a => { SF_ERR.storedCvv = !!(a && a.error); sfEvent('cvv (guardada)', 'onChange', a); validateCard() },
  } })
  sfStoredCvv.render('#sf-stored-cvv')
}
function onPanChange(a) {
  const iin = a && a.data && a.data.cardIIN
  const brand = iin && (iin.brand || iin.scheme)
  const el = $('#sf-brand')
  const img = brand && brandImg(String(brand).toLowerCase())
  if (img) { el.className = 'brand-badge sf-brand-right show'; el.innerHTML = `<img src="${img}">${iin.issuer_name ? `<span class="sf-issuer">${iin.issuer_name}</span>` : ''}` }
  else { el.className = 'brand-badge sf-brand-right'; el.innerHTML = '' }
  const inst = a && a.data && a.data.installments
  const wrap = $('#sf-installments-wrap'), sel = $('#sf-installments')
  if (wrap && sel && Array.isArray(inst) && inst.length) {
    sel.innerHTML = inst.map((o, i) => `<option value="${i}">${o.installment}x${o.amount ? ' — ' + o.amount.currency + ' ' + o.amount.value : ''}</option>`).join('')
    sel._opts = inst; wrap.style.display = ''
  }
}
function refreshSfErrors() {
  setInvalid('#f-number-wrap', SF_TOUCHED.pan && SF_ERR.pan)
  setInvalid('#f-exp-wrap', SF_TOUCHED.expiration && SF_ERR.expiration)
  setInvalid('#f-cvv-wrap', SF_TOUCHED.cvv && SF_ERR.cvv)
  setInvalid('#f-name-wrap', nameTouched && !$('#sf-name').value.trim())
}
function validateCard() {
  const payBtn = $('#card-pay')
  let ok
  if (state.selectedVaulted) ok = $('#stored-cvv').value.trim().length >= 3
  else ok = !SF_ERR.pan && !SF_ERR.expiration && !SF_ERR.cvv && $('#sf-name').value.trim().length >= 2
  payBtn.disabled = !ok
  return ok
}
/* CVV show/hide — the CVV lives in Yuno's secure iframe; try the field's own toggle. */
$('#cvv-eye').onclick = () => {
  cvvShown = !cvvShown
  $('#cvv-eye').style.color = cvvShown ? '#1B31A6' : 'var(--brand)'
  const f = SF_FIELDS.cvv; if (!f || typeof f.updateProps !== 'function') return
  // Re-inject the field CSS with/without text-security to mask/reveal the CVV.
  try { f.updateProps({ styles: SF_STYLES + (cvvShown ? '' : SF_MASK) }) } catch (e) { console.warn('cvv toggle', e.message || e) }
}
/* CVV help modal */
$('#cvv-help').onclick = () => showOverlay('¿Dónde encuentro el CVV?',
  `<p style="line-height:1.6">En <b>Visa</b> y <b>Mastercard</b> es el número de <b>3 dígitos</b> al reverso de la tarjeta.
   En <b>American Express</b> son <b>4 dígitos</b> al frente, arriba a la derecha.</p>
   <button class="btn" style="margin-top:20px" onclick="closeOverlay()">Entendido</button>`)

/* ── Overlay ──────────────────────────────────────────────────────────────── */
function showOverlay(title, bodyHTML, issuer) {
  closeOverlay()
  const o = document.createElement('div'); o.className = 'overlay'; o.id = 'ov'
  o.innerHTML = `<div class="obox">${issuer ? `<div class="ohead">${title}</div>` : `<div style="padding:20px 24px 0;font-weight:700;font-size:18px">${title}</div>`}<div class="obody">${bodyHTML}</div></div>`
  document.body.appendChild(o)
}
function closeOverlay() { const o = $('#ov'); if (o) o.remove() }
window.closeOverlay = closeOverlay
// Poll a payment until it reaches a terminal status (frictionless 3DS resolves here).
const PENDING_STATES = ['PENDING', 'CREATED', 'IN_PROGRESS', 'READY_TO_PAY']
async function pollPaymentStatus(id, tries, delayMs) {
  if (!id) return null
  for (let i = 0; i < tries; i++) {
    await new Promise(r => setTimeout(r, delayMs))
    try {
      const r = await apiCall('/api/payment/' + id)
      const st = r.payment?.status || r.status
      if (st && !PENDING_STATES.includes(String(st).toUpperCase())) return st
    } catch { /* keep polling */ }
  }
  return null
}

/* ── Pay with Secure Fields ───────────────────────────────────────────────── */
$('#card-pay').onclick = payWithCard
async function payWithCard() {
  SF_TOUCHED.pan = SF_TOUCHED.expiration = SF_TOUCHED.cvv = true; nameTouched = true; refreshSfErrors()
  if (!validateCard()) return
  const btn = $('#card-pay'); btn.disabled = true; const label = btn.textContent; btn.textContent = 'Procesando…'
  showOverlay('Procesando pago', '<div class="spinner"></div><p style="text-align:center;margin-top:10px">Tokenizando de forma segura con Yuno…</p>')
  try {
    const cardHolderName = $('#sf-name').value.trim() || `${state.session?.customer?.firstName || 'Carlos'} ${state.session?.customer?.lastName || 'Medina'}`
    let oneTimeToken
    if (state.selectedVaulted) {
      // Pay with a saved card: tokenize vaulted_token + CVV via the headless client (Secure Fields
      // generateVaultedToken is for ENROLLMENT, not paying an existing saved card).
      if (!state.api) state.api = await state.yuno.apiClientPayment({ country_code: CFG.country, checkout_session: state.session.checkoutSession })
      const node = addEntry({ layer: 'sdk', label: 'Generate Token · tarjeta guardada', endpoint: 'apiClientPayment.generateToken', status: '…', request: { payment_method: { type: 'CARD', vaulted_token: state.selectedVaulted, card: { detail: { security_code: '•••' } } } }, response: '(tokenizando)' })
      const res = await state.api.generateToken({ checkout_session: state.session.checkoutSession, payment_method: { type: 'CARD', vaulted_token: state.selectedVaulted, card: { detail: { security_code: $('#stored-cvv').value.trim() } } } })
      oneTimeToken = typeof res === 'string' ? res : (res?.token || res?.id)
      updateEntry(node, { status: 'OTT', response: { one_time_token: oneTimeToken } })
    } else {
      const args = { cardHolderName, checkoutSession: state.session.checkoutSession, saveCard: state.mode === 'registered' && $('#f-save').checked }
      const sel = $('#sf-installments')
      if (sel && sel._opts && sel.offsetParent !== null) { const o = sel._opts[parseInt(sel.value, 10) || 0]; if (o) args.installment = { id: o.installmentId, value: o.installment, amount: o.amount } }
      const node = addEntry({ layer: 'sdk', label: 'Generate Token (Secure Fields)', endpoint: 'secureFields.generateToken', status: '…', request: { cardHolderName, saveCard: args.saveCard }, response: '(tokenizando desde los iframes)' })
      const res = await sf.generateToken(args)
      oneTimeToken = typeof res === 'string' ? res : (res?.token || res?.id)
      updateEntry(node, { status: 'OTT', response: { one_time_token: oneTimeToken } })
    }
    if (!oneTimeToken) throw new Error('No se recibió el token de la tarjeta.')

    const pay = await apiCall('/api/pay', {
      oneTimeToken, checkoutSession: state.session.checkoutSession,
      merchantOrderId: state.session.merchantOrderId, amount: state.session.amount,
      customerId: state.session.customerId, paymentMethodType: 'CARD',
      guest: state.mode === 'guest' ? state.guest : undefined,
    })
    pushDebug(pay._debug)
    if (pay.error) { closeOverlay(); showResult('ERROR', pay); return }

    // 3DS with Secure Fields is simpler than Headless: secureFields already gives the SDK
    // context, so continuePayment() runs the full 3DS (renders into #yuno-action-form).
    let finalStatus = pay.status
    if (pay.checkout && pay.checkout.sdk_action_required) {
      $('#ov .obody') && ($('#ov .obody').innerHTML = `<div style="text-align:center;padding:4px 0"><div class="spinner"></div><p style="margin-top:12px">Verificando con tu banco (3D Secure)…</p></div>`)
      const node = addEntry({ layer: 'sdk', label: 'Continue Payment (3DS)', endpoint: 'yuno.continuePayment', status: '…', request: { checkoutSession: state.session.checkoutSession }, response: '(ejecutando 3DS)' })
      try { await state.yuno.continuePayment({ showPaymentStatus: false }) } catch (e) { console.warn('continuePayment', e.message || e) }
      const polled = await pollPaymentStatus(pay.id, 10, 2000)
      if (polled) finalStatus = polled
      updateEntry(node, { status: 'OK', response: { status: finalStatus } })
    }
    closeOverlay()
    showResult(finalStatus || 'SUCCEEDED', pay)
    if (state.mode === 'registered' && !state.selectedVaulted && $('#f-save').checked) {
      apiCall('/api/stored-cards?customerId=' + encodeURIComponent(state.session.customerId)).then(r => { state.storedCards = r.payment_methods || [] })
    }
  } catch (err) {
    closeOverlay()
    showResult('ERROR', { error: String(err.message || err) })
  } finally { btn.textContent = label; btn.disabled = false }
}

/* ── Cash voucher / thank-you (Coppel look, ficha REAL del proveedor) ───────── */
function renderVoucher(pay) {
  const names = { OXXO: 'OXXO', '7ELEVEN': '7-Eleven', SEVEN_ELEVEN: '7-Eleven', FARMACIA: 'la farmacia' }
  const name = names[state.currentApm] || 'el establecimiento'
  const ticket = pay.payment_method?.payment_method_detail?.ticket || {}
  const order = pay.merchant_order_id || pay.id || ''
  $('#v-hero-title').textContent = `Paga en ${name} con este código de barras o este número de referencia`
  $('#v-order').textContent = order
  $('#v-forma').textContent = `Compra de contado en ${name}`

  if (ticket.provider_number || ticket.provider_barcode) {
    // Provider returned the reference/barcode in the payload → render it Coppel-styled.
    $('#v-ficha').innerHTML = fichaDataHTML(pay, ticket, name)
  } else if (ticket.redirect_url) {
    // dLocal (this sandbox) only returns a URL → embed the REAL provider ficha in an iframe.
    $('#v-ficha').innerHTML = `<iframe src="${ticket.redirect_url}" title="Ficha de pago ${name}"></iframe>`
  } else {
    $('#v-ficha').innerHTML = `<div class="ficha-data">Estamos generando tu ficha. Recibirás la referencia por correo/SMS.</div>`
  }
  go('voucher')
  window.scrollTo({ top: 0 })
}
function fichaDataHTML(pay, t, name) {
  const amt = pay.amount?.value != null ? Number(pay.amount.value).toFixed(2) : '960.00'
  const rows = [
    ['Monto a pagar', `$${amt}`],
    t.provider_number ? ['Número de referencia', t.provider_number] : null,
    t.date_of_expiration ? ['Fecha límite de pago', t.date_of_expiration] : null,
    ['Nombre del servicio para pagar', 'Yuno'],
  ].filter(Boolean)
  const barcode = t.provider_barcode
    ? `<div style="text-align:center;margin-top:16px;font-family:monospace;letter-spacing:2px;font-size:12px">${t.provider_barcode}</div>` : ''
  return `<div class="ficha-data"><div style="text-align:center;font-weight:800;font-size:18px;margin-bottom:14px">${name}</div>
    ${rows.map(([k, v]) => `<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)"><span class="muted">${k}</span><b>${v}</b></div>`).join('')}
    ${barcode}</div>`
}
$('#v-save').onclick = () => window.print()

/* ── Result screen ────────────────────────────────────────────────────────── */
function showResult(status, pay) {
  const s = String(status || '').toUpperCase()
  const ok = ['SUCCEEDED', 'APPROVED', 'PROCESSED'].includes(s)
  const pend = ['PENDING', 'CREATED', 'IN_PROGRESS', 'READY_TO_PAY'].includes(s)
  const icon = $('#res-icon'), title = $('#res-title'), msg = $('#res-msg'), badge = $('#res-status'), detail = $('#res-detail')
  const kind = ok ? 'ok' : pend ? 'pend' : 'err'
  icon.className = 'result-icon ' + kind; icon.textContent = ok ? '✓' : pend ? '⏳' : '✕'
  badge.className = 'result-status ' + kind
  if (ok) { title.textContent = '¡Pago aprobado!'; msg.textContent = 'Tu compra se procesó correctamente.'; badge.textContent = 'APROBADO' }
  else if (pend) { title.textContent = 'Pago en revisión'; msg.textContent = 'Tu pago está siendo verificado.'; badge.textContent = 'PENDIENTE' }
  else { title.textContent = 'No pudimos procesar tu pago'; msg.textContent = 'Intenta con otro método o revisa los datos.'; badge.textContent = 'RECHAZADO' }
  detail.innerHTML = pay?.id ? `ID de pago: <code>${pay.id}</code>` : (pay?.error ? `Detalle: ${pay.error}` : '')
  go('result')
}

/* ── boot ─────────────────────────────────────────────────────────────────── */
go('cart')
