# Coppel — Demo Multi-SDK con Yuno (Secure Fields + SDK Lite)

Demo presales del checkout de **Coppel** integrado con **Yuno**, que replica el _user journey_
completo y combina **dos SDK a la vez**:

- **Secure Fields** → tarjetas. El merchant construye y controla **todo el formulario, UI y mensajes**;
  los 3 campos sensibles (número, vencimiento, CVV) son **iframes seguros de Yuno**. Yuno valida
  (formato, Luhn, **marca**, **banco/emisor**) y se lo entrega al merchant **por eventos**
  (`onChange`/`onBlur`) — el merchant ya no detecta marca ni banco. **PCI DSS: SAQ A** (los datos de
  tarjeta nunca tocan el servidor del merchant).
- **SDK Lite** → APMs: **efectivo en establecimiento** (OXXO, 7-Eleven, farmacias) y **PayPal**.
  Se activan solos si la cuenta los expone en `GET /payment-methods`.

> Existe una variante equivalente con **Headless SDK** para tarjetas (control total del input, incl.
> el ojo del CVV, a cambio de PCI **SAQ A-EP**). Este repo es la versión **Secure Fields**.

---

## Correr

```bash
npm install
cp .env.example .env      # y completa tus credenciales de Yuno (sandbox)
npm start                 # abre http://localhost:3060 (sube si el puerto está ocupado)
```

Credenciales: **Dashboard de Yuno → Developers → API keys** (y el _account code_ por país/entorno).
La **private key vive solo en el servidor** (`.env`, gitignored) y **nunca** llega al browser.

### Tarjetas de prueba
`4111 1111 1111 1111` · venc `12/30` · CVV `123` → aprueba · Frictionless 3DS: `4556 5579 5572 6624`.
La tarjeta de aprobación depende del **provider** al que rutea CARD tu cuenta (con Stripe es
`4242 4242 4242 4242`). Si sale RECHAZADA, es la tarjeta equivocada para ese provider, no un bug.

---

## Qué muestra

Journey: **Carrito → Identificación (invitado/registrado) → Datos de entrega →
[Datos personales, invitado] → Elige cómo quieres pagar → Método → Resultado (TYP)**.

- **Tarjeta (Secure Fields)** con el skin de Coppel: la **marca** aparece al teclear el número
  (evento `cardIIN`), "Finalizar compra" se ilumina cuando los campos son válidos, y el **CVV se
  enmascara** (con ojo para mostrar/ocultar, resuelto vía CSS inyectado al iframe).
- **Registrado**: customer en Yuno, **tarjetas guardadas** (listar, pagar con CVV, **Eliminar** =
  _unenroll_), y **Guardar tarjeta** (`vault_on_success`). **Invitado**: sin customer; sus datos van
  inline en `customer_payer` al crear el pago.
- **3DS**: si el pago requiere acción, el SDK ejecuta el 3DS (frictionless o challenge) y se muestra
  **Aprobado / Pago en revisión / Rechazado** según la respuesta real.
- **Efectivo (SDK Lite)**: "Selecciona un establecimiento" en el orden Coppel (Tienda Coppel,
  BanCoppel, bancos, luego OXXO, 7-Eleven, farmacias); los Yuno muestran leyenda (fecha límite +
  comisión) e iluminan el botón. Al pagar → **página de gracias Coppel** con la **ficha REAL del
  proveedor embebida** (iframe). Si el método rechaza, muestra **TYP Rechazado** (sin ficha falsa).
- **PayPal (SDK Lite)**: botón real de PayPal (`mountExternalButtons`).
- **Inspector "Peticiones en vivo"** (barra inferior, alternable abajo/derecha): se llena con las
  **peticiones y respuestas reales** a Yuno **y los eventos de Secure Fields** (marca/banco/validación
  que Yuno pasa al merchant). PAN/CVV enmascarados; sin auth headers ni secretos.

---

## Arquitectura

- `server.js` — backend Express. Sostiene la private key; llama a la API de Yuno (customer, sesión,
  customer session, payment-methods, payment, unenroll, get payment) y adjunta un bloque `_debug`
  sanitizado por ruta para el inspector. **Un OTT es un OTT**: el backend es agnóstico al SDK.
- `public/index.html` — journey SPA con el skin de Coppel (los mounts `#sf-pan/#sf-exp/#sf-cvv`).
- `public/app.js` — máquina de estados; tarjeta con `yuno.secureFields()` →
  `create()/render()` → `generateToken()`; APMs con `yuno.startCheckout()` + mount; inspector.

### Notas
- Para tener **Efectivo/PayPal vivos** deben estar habilitados/ruteados en la cuenta sandbox; el hub
  los enciende solo al detectarlos en `payment-methods`.
- El `YUNO_DEMO_CUSTOMER_ID` (opcional) reusa un customer estable para que las tarjetas guardadas
  persistan entre corridas.

_Demo con fines de presentación; los datos de tarjeta se procesan en entorno **sandbox** de Yuno._
