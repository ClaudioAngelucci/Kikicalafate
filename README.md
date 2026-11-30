# Kiki Calafate — tienda + panel de administración

La tienda (`/`) y el panel (`/admin`) corren en el mismo servidor Node, sin dependencias externas.
Todo lo que se ve en la tienda (productos, fotos, precios, talles, categorías, banners, portada,
textos, menú, pie, colores y tipografías) se edita desde el panel.

## Estructura

```
server.js        servidor: tienda, panel, login y API
seed.js          datos iniciales (solo se usan la primera vez)
public/          la tienda (index.html, store.js, store.css, img/)
admin/           el panel (index.html, admin.js, admin.css)
data/            base de datos y fotos subidas (se crea sola; NO se sube a GitHub)
```

## Probar en la computadora

```
node server.js
```
Tienda: http://localhost:3000 · Panel: http://localhost:3000/admin

## Publicar en Railway

1. **Subir el código** al repositorio `ClaudioAngelucci/Kikicalafate` (reemplaza al `index.html` anterior;
   las fotos viejas de la raíz ya están copiadas y optimizadas en `public/img/`).
2. **Volumen (obligatorio):** en Railway, en el servicio `kiki-calafate-web`, agregar un *Volume* montado en `/data`.
   Ahí se guardan los productos, pedidos y fotos. Sin volumen, cada deploy borra lo cargado.
3. **Variables** del servicio:
   - `ADMIN_EMAIL` → el email para entrar al panel (ej. `ventas@kikicalafate.com`)
   - `ADMIN_PASSWORD` → la contraseña inicial
   Si no se ponen, el servidor crea `admin@kikicalafate.com` con una contraseña al azar que aparece en los *logs* del deploy.
4. Railway detecta `package.json` y arranca con `npm start`.

El panel queda en `https://<tu-dominio>/admin`. Si querés usar un subdominio tipo `admin.kikicalafate.com`
(como en Kiki Estampado), apuntalo al mismo servicio: cualquier dirección que empiece con `admin.` abre el panel.

## ¿Te olvidaste la contraseña?

Poné en Railway `ADMIN_EMAIL`, `ADMIN_PASSWORD` (la nueva) y `ADMIN_RESET=1`, redeployá, entrá, y después borrá `ADMIN_RESET`.

## Cómo funcionan los pedidos

1. El cliente arma el carrito, elige talles y toca «Enviar pedido por WhatsApp».
2. El pedido se guarda en el panel como **Pendiente** con un número (KC-AAAAMMDD-0001) y se abre WhatsApp con el detalle.
3. Desde **Pedidos** cambiás el estado. Al pasar a Pagado / Preparando / Despachado / Entregado se cuenta como venta
   (Dashboard y Calendario) y se descuenta el stock de los productos que tengan «Controlar stock». Si se cancela, el stock vuelve.
4. Las ventas del local se cargan con **Registrar venta presencial**.

## Copia de seguridad

Configuración → «Descargar copia de seguridad» baja un JSON con todo el contenido.
