/**
 * Coppel — Multi-SDK demo backend (Yuno Headless for cards + SDK Lite for APMs).
 *
 * Holds the PRIVATE key server-side (never sent to the browser) and exposes the
 * routes the journey frontend calls. Country / currency / keys / account all come
 * from .env — nothing is hardcoded here.
 *
 *   npm install && npm start   →   http://localhost:<auto>
 *
 * Every /api/* route echoes a `_debug` array describing the REAL Yuno calls it made
 * (endpoint, request, status, response) so the frontend can render a live
 * request/response inspector. Auth headers and secrets are NEVER included in _debug,
 * and any card number / security_code is masked defensively.
 *
 * .env (gitignored):
 *   YUNO_ENVIRONMENT, YUNO_PUBLIC_API_KEY, YUNO_PRIVATE_SECRET_KEY, YUNO_ACCOUNT_CODE,
 *   YUNO_COUNTRY_CODE, YUNO_CURRENCY, PORT,
 *   YUNO_DEMO_CUSTOMER_ID, YUNO_DEMO_MERCHANT_CUSTOMER_ID  (stable registered persona)
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '.env') })
const express = require('express')
const path = require('path')
const crypto = require('crypto')

const app = express()
app.use(express.json())
// Silence the SDK iframes' benign "unload is not allowed" console violations.
app.use((req, res, next) => { res.setHeader('Permissions-Policy', 'unload=*'); next() })
app.use(express.static(path.join(__dirname, 'public')))

const BASE_PORT = parseInt(process.env.PORT, 10) || 3033
const ENV      = process.env.YUNO_ENVIRONMENT || 'sandbox'
const ACCOUNT  = process.env.YUNO_ACCOUNT_CODE?.trim()
const PUB_KEY  = process.env.YUNO_PUBLIC_API_KEY?.trim()
const SEC_KEY  = process.env.YUNO_PRIVATE_SECRET_KEY?.trim()
const COUNTRY  = process.env.YUNO_COUNTRY_CODE || 'MX'
const CURRENCY = process.env.YUNO_CURRENCY || 'MXN'
const DEMO_CUSTOMER_ID = process.env.YUNO_DEMO_CUSTOMER_ID?.trim()
const DEMO_MERCHANT_CUSTOMER_ID = process.env.YUNO_DEMO_MERCHANT_CUSTOMER_ID?.trim() || 'coppel-demo-carlos'

const API_BASE = ENV === 'production' ? 'https://api.y.uno'
               : ENV === 'staging'    ? 'https://api-staging.y.uno'
               :                        'https://api-sandbox.y.uno'

const HEADERS = () => ({
  'Content-Type': 'application/json',
  'public-api-key': PUB_KEY,
  'private-secret-key': SEC_KEY,
})

// ── sanitisation for the inspector ────────────────────────────────────────────
// Never leak a full PAN or CVV, even though the backend normally never sees them
// (tokenisation is client-side). Deep-clone + mask defensively.
function maskPan(n) {
  const s = String(n || '').replace(/\s+/g, '')
  if (s.length < 8) return '••••'
  return s.slice(0, 6) + '••••••' + s.slice(-4)
}
function sanitize(obj) {
  if (obj == null || typeof obj !== 'object') return obj
  const out = Array.isArray(obj) ? [] : {}
  for (const [k, v] of Object.entries(obj)) {
    const key = k.toLowerCase()
    if ((key === 'number' || key === 'card_number') && (typeof v === 'string' || typeof v === 'number')) {
      out[k] = maskPan(v)
    } else if (key === 'security_code' || key === 'cvv' || key === 'cvc') {
      out[k] = '•••'
    } else if (v && typeof v === 'object') {
      out[k] = sanitize(v)
    } else {
      out[k] = v
    }
  }
  return out
}

function pickErr(d, status) {
  return (d && (d.message || d.error_description || d.error || d.title
    || d.messages?.[0] || d.errors?.[0]?.message)) || `API ${status}`
}

/**
 * Call the Yuno API and return { data, debug }. `debug` is a sanitized record of the
 * request/response for the live inspector. Throws on non-2xx (error carries .debug too).
 */
async function yuno(method, endpoint, body, { idem, label } = {}) {
  const headers = HEADERS()
  if (idem) headers['X-Idempotency-Key'] = idem
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method, headers, body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  const debug = {
    layer: 'api',
    label: label || `${method} ${endpoint}`,
    method,
    endpoint,
    request: body ? sanitize(body) : null,
    status: res.status,
    ok: res.ok,
    response: sanitize(data),
  }
  if (!res.ok) {
    const e = new Error(pickErr(data, res.status))
    e.status = res.status; e.body = data; e.debug = debug
    throw e
  }
  return { data, debug }
}

// ── 1) create checkout session (+ customer + customer_session when registered) ─
app.post('/api/session', async (req, res) => {
  const debug = []
  try {
    const { mode = 'guest', amount, customer } = req.body
    const orderId = `coppel-order-${Date.now()}`
    let customerId = null
    let customerSession = null
    let customerData = null

    if (mode === 'registered') {
      // Reuse the STABLE demo customer so vaulted/saved cards persist across runs.
      // If YUNO_DEMO_CUSTOMER_ID doesn't exist in this account (e.g. you switched to
      // your own account/keys), fall back to creating one by merchant_customer_id so
      // the registered flow keeps working without editing .env.
      let gotCustomer = false
      if (DEMO_CUSTOMER_ID) {
        try {
          const r = await yuno('GET', `/v1/customers/${DEMO_CUSTOMER_ID}`, null, { label: 'Get Customer (registrado)' })
          debug.push(r.debug); customerData = r.data; customerId = r.data.id; gotCustomer = true
        } catch (e) {
          if (e.debug) debug.push(e.debug)
          console.warn(`[/api/session] YUNO_DEMO_CUSTOMER_ID not found in this account — creating one instead`)
        }
      }
      if (!gotCustomer) {
        const payload = {
          merchant_customer_id: DEMO_MERCHANT_CUSTOMER_ID,
          first_name: customer?.firstName || 'Carlos', last_name: customer?.lastName || 'Medina',
          email: customer?.email || 'carlos.medina@example.mx', country: COUNTRY,
        }
        if (customer?.documentType && customer?.documentNumber) {
          payload.document = { document_type: customer.documentType, document_number: customer.documentNumber }
        }
        const r = await yuno('POST', '/v1/customers', payload, { label: 'Create Customer' })
        debug.push(r.debug); customerData = r.data; customerId = r.data.id
      }
      const cs = await yuno('POST', '/v1/customers/sessions',
        { customer_id: customerId, country: COUNTRY, account_id: ACCOUNT },
        { label: 'Create Customer Session' })
      debug.push(cs.debug); customerSession = cs.data.customer_session
    }

    const sessionBody = {
      merchant_order_id: orderId,
      payment_description: 'Compra Coppel — Yuno demo',
      country: COUNTRY,
      amount: { currency: CURRENCY, value: amount || 960 },
      account_id: ACCOUNT,
    }
    if (customerId) sessionBody.customer_id = customerId
    const s = await yuno('POST', '/v1/checkout/sessions', sessionBody, { label: 'Create Checkout Session' })
    debug.push(s.debug)

    res.json({
      publicApiKey: PUB_KEY,                       // only the PUBLIC key reaches the browser
      checkoutSession: s.data.checkout_session,
      merchantOrderId: orderId,
      customerId,
      customerSession,
      customer: customerData ? {
        firstName: customerData.first_name, lastName: customerData.last_name, email: customerData.email,
      } : null,
      amount: s.data.amount || { currency: CURRENCY, value: amount || 960 },
      country: COUNTRY,
      mode,
      _debug: debug,
    })
  } catch (err) {
    console.error('[/api/session]', err.message)
    if (err.debug) debug.push(err.debug)
    res.status(502).json({ error: err.message, detail: err.body, _debug: debug })
  }
})

// ── 2) list vaulted/stored cards for a registered customer ────────────────────
app.get('/api/stored-cards', async (req, res) => {
  const debug = []
  try {
    const { customerId } = req.query
    if (!customerId) return res.status(400).json({ error: 'customerId query param required' })
    const r = await yuno('GET', `/v1/customers/${customerId}/payment-methods`, null, { label: 'List Stored Cards' })
    debug.push(r.debug)
    const list = Array.isArray(r.data?.payment_methods) ? r.data.payment_methods : []
    res.json({ payment_methods: list, _debug: debug })
  } catch (err) {
    console.error('[/api/stored-cards]', err.message)
    if (err.debug) debug.push(err.debug)
    res.status(502).json({ error: err.message, _debug: debug })
  }
})

// ── 2a) delete (unenroll) a stored/vaulted card
app.post('/api/unenroll', async (req, res) => {
  const debug = []
  try {
    const { customerId, vaultedToken } = req.body
    if (!customerId || !vaultedToken) return res.status(400).json({ error: 'customerId and vaultedToken required' })
    const r = await yuno('POST', `/v1/customers/${customerId}/payment-methods/${vaultedToken}/unenroll`, null, { label: 'Unenroll Card' })
    debug.push(r.debug)
    res.json({ ok: true, _debug: debug })
  } catch (err) {
    console.error('[/api/unenroll]', err.message)
    if (err.debug) debug.push(err.debug)
    res.status(502).json({ error: err.message, _debug: debug })
  }
})

// ── 2b) get a payment by id (re-read the real ticket/voucher for the thank-you page)
app.get('/api/payment/:id', async (req, res) => {
  const debug = []
  try {
    const r = await yuno('GET', `/v1/payments/${req.params.id}`, null, { label: 'Get Payment' })
    debug.push(r.debug)
    res.json({ ...r.data, _debug: debug })
  } catch (err) {
    console.error('[/api/payment]', err.message)
    if (err.debug) debug.push(err.debug)
    res.status(502).json({ error: err.message, _debug: debug })
  }
})

// ── 3) list payment methods for the session (feeds the payment hub) ───────────
app.get('/api/payment-methods', async (req, res) => {
  const debug = []
  try {
    const { session } = req.query
    if (!session) return res.status(400).json({ error: 'session query param required' })
    const r = await yuno('GET', `/v1/checkout/sessions/${session}/payment-methods`, null, { label: 'List Payment Methods' })
    debug.push(r.debug)
    res.json({ methods: r.data, _debug: debug })
  } catch (err) {
    console.error('[/api/payment-methods]', err.message)
    if (err.debug) debug.push(err.debug)
    res.status(502).json({ error: err.message, _debug: debug })
  }
})

// ── 4) create payment with the One-Time Token (headless CARD or Lite APM) ─────
app.post('/api/pay', async (req, res) => {
  const debug = []
  try {
    const { oneTimeToken, checkoutSession, merchantOrderId, amount, customerId, paymentMethodType, guest } = req.body
    // The OTT already encodes the (vaulted or new) card — never also send vaulted_token here.
    const paymentMethod = { type: paymentMethodType || 'CARD', token: oneTimeToken }
    const body = {
      account_id: ACCOUNT,
      merchant_order_id: merchantOrderId,
      country: COUNTRY,
      description: 'Compra Coppel — Yuno demo',
      amount: amount || { currency: CURRENCY, value: 960 },
      checkout: { session: checkoutSession },
      payment_method: paymentMethod,
      workflow: 'SDK_CHECKOUT',
    }
    // Registered → reference the customer by id. Guest → populate customer_payer INLINE
    // from the "Agrega tus datos personales" step (no customer created).
    if (customerId) {
      body.customer_payer = { id: customerId }
    } else if (guest && (guest.email || guest.firstName)) {
      body.customer_payer = {
        first_name: guest.firstName || 'Invitado',
        last_name: guest.lastName || 'Coppel',
        ...(guest.email ? { email: guest.email } : {}),
        ...(guest.phone ? { phone: { country_code: guest.phoneCountryCode || '52', number: guest.phone } } : {}),
      }
    }
   // const r = await yuno('POST', '/v1/payments', body, { idem: crypto.randomUUID(), label: 'Create Payment' })
   // debug.push(r.debug)
   // res.json({ ...r.data, _debug: debug })
    res.status(502).json({ error: err.message, detail: err.body, _debug: debug })
  } catch (err) {
    console.error('[/api/pay]', err.message)
    if (err.debug) debug.push(err.debug)
    res.status(502).json({ error: err.message, detail: err.body, _debug: debug })
  }
})

// ── boot: bind first free port, climbing on EADDRINUSE ────────────────────────
function listenOnFreePort(port, attemptsLeft = 50) {
  const server = app.listen(port)
  server.on('listening', () => {
    if (!PUB_KEY || !SEC_KEY || !ACCOUNT) console.warn('⚠  Missing credentials in .env')
    console.log(`Coppel Multi-SDK demo · ${ENV} · ${COUNTRY}/${CURRENCY} · http://localhost:${port}`)
  })
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && attemptsLeft > 0) {
      console.warn(`⚠  Port ${port} busy — trying ${port + 1}…`)
      server.close(); server.removeAllListeners()
      listenOnFreePort(port + 1, attemptsLeft - 1)
    } else { console.error('Failed to start server:', err.message); process.exit(1) }
  })
}
const startPort = Number.isInteger(BASE_PORT) && BASE_PORT > 0 ? BASE_PORT : 3033
listenOnFreePort(startPort)
