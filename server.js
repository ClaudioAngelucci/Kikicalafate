// Kiki Calafate — tienda + panel de administración.
// Servidor Node sin dependencias externas. Guarda todo en un archivo JSON
// (DATA_DIR/db.json) y las fotos subidas en DATA_DIR/uploads.

"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { seed, slugify } = require("./seed");
const avisos = require("./avisos");

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const PUBLIC_DIR = path.join(__dirname, "public");
const ADMIN_DIR = path.join(__dirname, "admin");
const SESSION_COOKIE = "kc_admin";
const SESSION_DAYS = 30;
const MAX_BODY = 15 * 1024 * 1024;
const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_VIDEO = 15 * 1024 * 1024;

const SALE_STATES = ["Pagado", "Preparando", "Despachado", "Entregado"];
const ORDER_STATES = ["Pendiente", "Confirmado", "Pagado", "Preparando", "Despachado", "Entregado", "Cancelado", "Devuelto"];
const RELEASE_STATES = ["Cancelado", "Devuelto"];

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---------------------------------------------------------------- utilidades
const newId = () => crypto.randomBytes(8).toString("hex");
const nowIso = () => new Date().toISOString();
const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(String(pw), salt, 64).toString("hex");
  return salt + ":" + hash;
}
function checkPassword(pw, stored) {
  if (!stored || stored.indexOf(":") < 0) return false;
  const [salt, hash] = stored.split(":");
  const test = crypto.scryptSync(String(pw), salt, 64);
  const real = Buffer.from(hash, "hex");
  return real.length === test.length && crypto.timingSafeEqual(real, test);
}
function randomPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  let s = "";
  const b = crypto.randomBytes(14);
  for (let i = 0; i < 14; i++) s += chars[b[i] % chars.length];
  return s;
}
// Fecha (YYYY-MM-DD) en hora de Argentina.
function arDate(d) {
  const t = new Date((d ? new Date(d) : new Date()).getTime() - 3 * 3600 * 1000);
  return t.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- base de datos
let db;
function loadDb() {
  if (fs.existsSync(DB_FILE)) {
    db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  } else {
    db = seed(newId);
    console.log("[kiki] Base de datos nueva creada con los datos iniciales en " + DB_FILE);
  }
  if (!Array.isArray(db.fotos)) db.fotos = []; // biblioteca de fotos del panel (Catálogo → Fotos)
  if (!db.fotosImportadas) { importarFotosABiblioteca(); db.fotosImportadas = true; }
  if (!Array.isArray(db.colors)) db.colors = seed(newId).colors; // colores para las variantes (agregado después)
  const base = seed(() => "x");
  for (const k of Object.keys(base)) if (db[k] === undefined) db[k] = base[k];
  db.settings = Object.assign({}, base.settings, db.settings);
  db.design = Object.assign({}, base.design, db.design);
  db.sessions = (db.sessions || []).filter((s) => s.expira > Date.now());
  // Beneficios creados antes de que fueran botones: por defecto abren WhatsApp.
  db.benefits.forEach((b) => {
    if (b.accion === undefined) { b.accion = "whatsapp"; b.mensaje = "Hola! Quiero consultar por: " + b.titulo; b.link = ""; }
  });
  bootstrapAdmin();
  saveDb();
}
let saveTimer = null;
function saveDb() {
  const tmp = DB_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}
function bootstrapAdmin() {
  const envEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const envPass = process.env.ADMIN_PASSWORD || "";
  if (!db.users.length) {
    const email = envEmail || "admin@kikicalafate.com";
    const pass = envPass || randomPassword();
    db.users.push({ id: newId(), nombre: "Kiki Admin", email, rol: "admin", activo: true, hash: hashPassword(pass), debeCambiar: !envPass, creado: nowIso() });
    console.log("==============================================================");
    console.log("[kiki] Usuario administrador creado: " + email);
    if (!envPass) console.log("[kiki] Contraseña inicial (cambiala al entrar): " + pass);
    else console.log("[kiki] Contraseña: la de la variable ADMIN_PASSWORD");
    console.log("==============================================================");
  } else if (envEmail && envPass && process.env.ADMIN_RESET === "1") {
    // Recuperación: con ADMIN_RESET=1 se restablece (o crea) ese usuario.
    let u = db.users.find((x) => x.email === envEmail);
    if (!u) { u = { id: newId(), nombre: "Kiki Admin", email: envEmail, rol: "admin", creado: nowIso() }; db.users.push(u); }
    u.hash = hashPassword(envPass); u.activo = true; u.rol = "admin";
    db.sessions = db.sessions.filter((s) => s.userId !== u.id);
    console.log("[kiki] ADMIN_RESET: contraseña restablecida para " + envEmail + ". Sacá la variable ADMIN_RESET.");
  }
}
function audit(user, accion, detalle) {
  db.audit.unshift({ id: newId(), fecha: nowIso(), usuario: user ? user.email : "tienda", accion, detalle: String(detalle || "").slice(0, 300) });
  if (db.audit.length > 3000) db.audit.length = 3000;
}

// ---------------------------------------------------------------- esquemas
// Tipos: s=texto, t=texto largo, n=número, nn=número o vacío, b=sí/no,
// d=fecha AAAA-MM-DD, e:[...]=opción fija, list=lista de textos, talles
const SCHEMAS = {
  products: {
    codigo: "s", nombre: "s", descripcion: "t", categoriaId: "s", precio: "n", precioAnterior: "nn",
    talles: "talles", controlStock: "b", stock: "n", fotos: "list", fotosColor: "fotosColor", videos: "videos", publicado: "b", destacado: "b", nuevo: "b", orden: "n"
  },
  categories: { nombre: "s", slug: "s", parentId: "s", imagen: "s", visible: "b", destacada: "b", orden: "n" },
  sizes: { nombre: "s", orden: "n" },
  colors: { nombre: "s", hex: "s", orden: "n" },
  banners: { titulo: "s", subtitulo: "s", imagen: "s", link: "s", desde: "d", hasta: "d", activo: "b", orden: "n" },
  benefits: { icono: "s", titulo: "s", texto: "s", accion: ["whatsapp", "link", "ninguna"], mensaje: "t", link: "s", activo: "b", orden: "n" },
  homeSections: {
    tipo: ["beneficios", "banner", "categorias", "catalogo", "nuevos", "destacados", "ofertas", "texto", "faq", "video"],
    titulo: "s", bannerId: "s", ancho: ["completo", "mitad"], texto: "t", limite: "n", activo: "b", orden: "n",
    video: "s", videoCelular: "s", poster: "s", subtitulo: "s", botonTexto: "s", botonLink: "s", alto: "n", oscurecer: "n"
  },
  navLinks: { zona: ["menu", "footer", "legales"], etiqueta: "s", url: "s", activo: "b", orden: "n" },
  about: { titulo: "s", texto: "t", imagen: "s", activo: "b", orden: "n" },
  faqs: { pregunta: "s", respuesta: "t", activo: "b", orden: "n" },
  pages: { titulo: "s", slug: "s", contenido: "t", activo: "b" },
  coupons: {
    codigo: "s", tipo: ["porcentaje", "monto"], valor: "n", minimo: "nn", usosMax: "nn", usos: "n",
    desde: "d", hasta: "d", activo: "b"
  }
};
const LABELS = {
  products: "producto", categories: "categoría", sizes: "talle", colors: "color", banners: "banner", benefits: "beneficio",
  homeSections: "bloque de portada", navLinks: "enlace", about: "bloque de Nosotros", faqs: "pregunta frecuente",
  pages: "página", coupons: "cupón"
};
const SETTINGS_SCHEMA = {
  nombreTienda: "s", whatsapp: "s", email: "s", instagram: "s", facebook: "s", tiktok: "s", direccion: "s",
  horarios: "s", lema: "s", copyright: "s", notaPie: "t", logo: "s", logoPie: "s", favicon: "s", seoTitulo: "s",
  seoDescripcion: "t", placeholderBuscador: "s", mostrarBuscador: "b", textoAgregar: "s", textoBotonPedido: "s",
  mensajePedido: "t", cierrePedido: "t", pedirNombre: "b", pedirTelefono: "b", permitirCupones: "b",
  textoSinStock: "s", ocultarSinStock: "b", textoArrepentimiento: "t"
};
const DESIGN_SCHEMA = {
  fondo: "c", superficie: "c", texto: "c", textoSecundario: "c", principal: "c", textoBoton: "c", crema: "c",
  borde: "c", acento: "c", ofertas: "c", nuevo: "c", whatsapp: "c", fuenteTitulos: "s", fuenteTexto: "s",
  degradado: "b", fondoImagen: "s", fondoAnimado: ["ninguno", "patagonia", "patagonia-hora", "fitness", "probador", "glaciar", "logo"],
  videoFondo: "s", videoFondoCelular: "s", videoFondoPoster: "s", videoFondoOscurecer: "n", radio: "n", anchoMaximo: "n", columnas: "n"
};

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function cleanValue(type, v) {
  if (Array.isArray(type)) {
    if (!type.includes(v)) throw new HttpError(400, "Valor no válido: " + v);
    return v;
  }
  switch (type) {
    case "s": return v == null ? "" : String(v).trim().slice(0, 500);
    case "t": return v == null ? "" : String(v).slice(0, 20000);
    case "c": {
      const s = String(v || "").trim();
      if (!/^#[0-9a-fA-F]{3,8}$/.test(s)) throw new HttpError(400, "Color no válido: " + s);
      return s;
    }
    case "n": { const n = Number(v); return Number.isFinite(n) ? n : 0; }
    case "nn": { if (v === "" || v == null) return null; const n = Number(v); return Number.isFinite(n) ? n : null; }
    case "b": return v === true || v === "true" || v === 1 || v === "1" || v === "on";
    case "d": { const s = String(v || "").trim(); if (!s) return ""; if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new HttpError(400, "Fecha no válida"); return s; }
    case "list": return Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).slice(0, 30) : [];
    case "talles": {
      // Cada fila es una variante: talle y/o color, con su stock y (opcional) su propio precio.
      if (!Array.isArray(v)) return [];
      const seen = new Set();
      return v.map((t) => {
        const pr = t && t.precio !== "" && t.precio != null && Number.isFinite(Number(t.precio)) ? Math.max(0, Number(t.precio)) : null;
        return { nombre: String((t && t.nombre) || "").trim().slice(0, 40), color: String((t && t.color) || "").trim().slice(0, 40),
          stock: Math.max(0, Math.floor(Number(t && t.stock) || 0)), precio: pr };
      }).filter((t) => (t.nombre || t.color) && !seen.has(t.nombre + "|" + t.color) && seen.add(t.nombre + "|" + t.color)).slice(0, 300);
    }
    case "videos": {
      // [{ url: "/uploads/x.mp4", poster: "/uploads/x.jpg", color: "Negro" }]: videos del producto (color opcional).
      if (!Array.isArray(v)) return [];
      return v.map((x) => ({
        url: String((x && x.url) || "").trim().slice(0, 300),
        poster: String((x && x.poster) || "").trim().slice(0, 300),
        color: String((x && x.color) || "").trim().slice(0, 40)
      })).filter((x) => /^\/uploads\/[A-Za-z0-9._-]+\.mp4$/.test(x.url)).slice(0, 12);
    }
    case "fotosColor": {
      // { "Negro": "/uploads/...jpg", "Gris": "..." }: la foto que se muestra al elegir cada color.
      const o = {};
      if (v && typeof v === "object" && !Array.isArray(v)) for (const [k, u] of Object.entries(v).slice(0, 60)) {
        const key = String(k).trim().slice(0, 40), url = String(u || "").trim().slice(0, 500);
        if (key && url) o[key] = url;
      }
      return o;
    }
    default: throw new Error("tipo desconocido " + type);
  }
}
function applySchema(schema, input, target) {
  for (const k of Object.keys(schema)) {
    if (input[k] !== undefined) target[k] = cleanValue(schema[k], input[k]);
  }
  return target;
}
function defaultsFor(schema) {
  const o = {};
  for (const [k, t] of Object.entries(schema)) {
    if (Array.isArray(t)) o[k] = t[0];
    else o[k] = { s: "", t: "", n: 0, nn: null, b: false, d: "", list: [], talles: [], fotosColor: {}, videos: [], c: "#000000" }[t];
  }
  return o;
}
function uniqueSlug(list, base, selfId) {
  let s = slugify(base) || "item", n = 2, cand = s;
  while (list.some((x) => x.slug === cand && x.id !== selfId)) cand = s + "-" + n++;
  return cand;
}
function finalize(col, item, isNew) {
  const list = db[col];
  if (col === "categories") {
    if (!item.nombre) throw new HttpError(400, "La categoría necesita un nombre");
    item.slug = uniqueSlug(list, item.slug || item.nombre, item.id);
    if (item.parentId === item.id) throw new HttpError(400, "Una categoría no puede ser su propia madre");
    // evitar ciclos
    let p = item.parentId, guard = 0;
    while (p && guard++ < 50) {
      if (p === item.id) throw new HttpError(400, "Esa categoría madre crearía un ciclo");
      const pc = list.find((c) => c.id === p); p = pc ? pc.parentId : "";
    }
    if (isNew) item.visible = item.visible !== false;
  }
  if (col === "pages") {
    if (!item.titulo) throw new HttpError(400, "La página necesita un título");
    item.slug = uniqueSlug(list, item.slug || item.titulo, item.id);
  }
  if (col === "products") {
    if (!item.nombre) throw new HttpError(400, "El producto necesita un nombre");
    if (item.precio < 0) throw new HttpError(400, "El precio no puede ser negativo");
    if (item.categoriaId && !db.categories.some((c) => c.id === item.categoriaId)) throw new HttpError(400, "Categoría inexistente");
    if (item.codigo && list.some((p) => p.id !== item.id && p.codigo && p.codigo.toLowerCase() === item.codigo.toLowerCase()))
      throw new HttpError(400, "Ya existe otro producto con el código " + item.codigo);
    item.stock = Math.max(0, Math.floor(item.stock || 0));
  }
  if (col === "coupons") {
    item.codigo = String(item.codigo || "").toUpperCase().replace(/\s+/g, "");
    if (!item.codigo) throw new HttpError(400, "El cupón necesita un código");
    if (list.some((c) => c.id !== item.id && c.codigo === item.codigo)) throw new HttpError(400, "Ya existe ese código");
    if (item.valor <= 0) throw new HttpError(400, "El valor tiene que ser mayor a 0");
    if (item.tipo === "porcentaje" && item.valor > 100) throw new HttpError(400, "El porcentaje no puede superar 100");
  }
  if (col === "sizes" && !item.nombre) throw new HttpError(400, "El talle necesita un nombre");
  if (col === "colors") {
    if (!item.nombre) throw new HttpError(400, "El color necesita un nombre");
    if (item.hex && !/^#[0-9a-fA-F]{6}$/.test(item.hex)) throw new HttpError(400, "El color tiene que tener el formato #RRGGBB");
    if (list.some((x) => x.id !== item.id && x.nombre.toLowerCase() === item.nombre.toLowerCase())) throw new HttpError(400, "Ese color ya existe");
  }
  if (col === "faqs" && !item.pregunta) throw new HttpError(400, "Escribí la pregunta");
  if (col === "navLinks" && (!item.etiqueta || !item.url)) throw new HttpError(400, "El enlace necesita etiqueta y URL");
  if (col === "about" && !item.titulo && !item.texto && !item.imagen) throw new HttpError(400, "Cargá un título, un texto o una imagen");
  if (col === "banners" && !item.imagen && !item.titulo) throw new HttpError(400, "El banner necesita imagen o título");
  if (col === "homeSections" && item.tipo === "banner" && item.bannerId && !db.banners.some((b) => b.id === item.bannerId))
    throw new HttpError(400, "Ese banner no existe");
}
function itemLabel(col, it) {
  return it.nombre || it.titulo || it.pregunta || it.etiqueta || it.codigo || it.tipo || it.id;
}
function nextOrden(list) { return list.reduce((m, x) => Math.max(m, x.orden || 0), 0) + 1; }

// ---------------------------------------------------------------- stock y pedidos
function findStockSlot(p, talle, color) {
  if (p.talles && p.talles.length) return p.talles.find((t) => t.nombre === (talle || "") && (t.color || "") === (color || "")) || null;
  return p; // sin variantes: stock general del producto
}
const variantLabel = (talle, color) => [talle, color].filter(Boolean).join(" / ");
function applyStock(order, sign) {
  for (const it of order.items) {
    const p = db.products.find((x) => x.id === it.productId);
    if (!p || !p.controlStock) continue;
    const slot = findStockSlot(p, it.talle, it.color);
    if (slot) slot.stock = Math.max(0, (slot.stock || 0) + sign * it.cantidad);
  }
}
function setOrderState(order, estado) {
  const wasSale = SALE_STATES.includes(order.estado);
  const isSale = SALE_STATES.includes(estado);
  if (isSale && !order.stockDescontado) { applyStock(order, -1); order.stockDescontado = true; }
  if (RELEASE_STATES.includes(estado) && order.stockDescontado) { applyStock(order, +1); order.stockDescontado = false; }
  if (isSale && !wasSale && !order.fechaVenta) order.fechaVenta = nowIso();
  order.estado = estado;
  order.historial = order.historial || [];
  order.historial.push({ fecha: nowIso(), estado });
}
function couponCheck(codigo, subtotal) {
  const c = db.coupons.find((x) => x.codigo === String(codigo || "").toUpperCase().replace(/\s+/g, ""));
  if (!c || !c.activo) return { ok: false, error: "El cupón no existe o no está activo" };
  const hoy = arDate();
  if (c.desde && hoy < c.desde) return { ok: false, error: "El cupón todavía no está vigente" };
  if (c.hasta && hoy > c.hasta) return { ok: false, error: "El cupón está vencido" };
  if (c.usosMax != null && c.usosMax > 0 && (c.usos || 0) >= c.usosMax) return { ok: false, error: "El cupón ya alcanzó su límite de usos" };
  if (c.minimo != null && subtotal < c.minimo) return { ok: false, error: "El cupón requiere una compra mínima de $" + c.minimo.toLocaleString("es-AR") };
  const descuento = c.tipo === "porcentaje" ? Math.round(subtotal * c.valor / 100) : Math.min(subtotal, c.valor);
  return { ok: true, coupon: c, descuento, codigo: c.codigo, tipo: c.tipo, valor: c.valor };
}
function buildItems(rawItems, checkStock) {
  if (!Array.isArray(rawItems) || !rawItems.length) throw new HttpError(400, "El pedido está vacío");
  if (rawItems.length > 50) throw new HttpError(400, "Demasiados productos en un pedido");
  const items = [];
  for (const r of rawItems) {
    const p = db.products.find((x) => x.id === (r && r.productId));
    if (!p) throw new HttpError(400, "Un producto del pedido ya no existe");
    const cantidad = Math.floor(Number(r.cantidad) || 0);
    if (cantidad < 1 || cantidad > 99) throw new HttpError(400, "Cantidad no válida");
    let talle = String(r.talle || ""), color = String(r.color || "");
    let slot = null;
    if (p.talles && p.talles.length) {
      slot = findStockSlot(p, talle, color);
      if (!slot) {
        const pide = [p.talles.some((t) => t.nombre) ? "talle" : "", p.talles.some((t) => t.color) ? "color" : ""].filter(Boolean).join(" y ");
        throw new HttpError(400, "Elegí " + pide + " para " + p.nombre);
      }
    } else { talle = ""; color = ""; }
    if (checkStock && p.controlStock) {
      const s2 = slot || p;
      const yaPedido = items.filter((i) => i.productId === p.id && i.talle === talle && i.color === color).reduce((s, i) => s + i.cantidad, 0);
      if (s2.stock < cantidad + yaPedido) throw new HttpError(400, "No hay stock suficiente de " + p.nombre + (talle || color ? " (" + variantLabel(talle, color) + ")" : ""));
    }
    const base = slot && slot.precio != null ? slot.precio : p.precio;
    const precio = r.precio != null && !checkStock ? Math.max(0, Number(r.precio) || 0) : base;
    items.push({ productId: p.id, codigo: p.codigo, nombre: p.nombre, talle, color, cantidad, precio });
  }
  return items;
}
function nextOrderNumber() {
  db.counters.order = (db.counters.order || 0) + 1;
  return "KC-" + arDate().replace(/-/g, "") + "-" + String(db.counters.order).padStart(4, "0");
}

// ---------------------------------------------------------------- datos públicos
function activeByDate(b) {
  const hoy = arDate();
  return b.activo && (!b.desde || hoy >= b.desde) && (!b.hasta || hoy <= b.hasta);
}
const byOrden = (a, b) => (a.orden || 0) - (b.orden || 0);
// Si está activado "Ocultar productos sin stock", los agotados no se muestran en la tienda.
// Una sola vez: pasa a la biblioteca todas las fotos que ya usa la tienda (productos, categorías, banners, etc.).
function importarFotosABiblioteca() {
  const ya = new Set(db.fotos.map((x) => x.url));
  const nombres = {};
  (db.products || []).forEach((p) => {
    (p.fotos || []).forEach((u) => { nombres[u] = nombres[u] || p.nombre; });
    Object.entries(p.fotosColor || {}).forEach(([c, u]) => { nombres[u] = p.nombre + " " + c.toLowerCase(); });
  });
  (db.categories || []).forEach((c) => { if (c.imagen) nombres[c.imagen] = nombres[c.imagen] || "Categoría " + c.nombre; });
  const todo = JSON.stringify(Object.assign({}, db, { fotos: [], sessions: [], audit: [] }));
  const vistas = new Set(todo.match(/\/uploads\/[A-Za-z0-9._-]+\.(?:jpe?g|png|webp|gif)/g) || []);
  vistas.forEach((u) => {
    if (ya.has(u) || !fs.existsSync(path.join(UPLOAD_DIR, path.basename(u)))) return;
    db.fotos.push({ id: newId(), url: u, nombre: nombres[u] || "", fecha: new Date().toISOString() });
  });
}

function publicSite() {
  const site = publicSiteCompleto();
  if (db.settings.ocultarSinStock) site.products = site.products.filter((p) => !p.sinStock);
  // Las categorías sin productos a la vista (ni en sus subcategorías) no se muestran en la tienda.
  const conProductos = new Set(site.products.map((p) => p.categoriaId));
  let cambio = true;
  while (cambio) { cambio = false; site.categories.forEach((c) => { if (c.parentId && conProductos.has(c.id) && !conProductos.has(c.parentId)) { conProductos.add(c.parentId); cambio = true; } }); }
  site.categories = site.categories.filter((c) => conProductos.has(c.id));
  return site;
}
function publicSiteCompleto() {
  const hidden = new Set();
  const cats = db.categories.slice().sort(byOrden);
  const isHidden = (c, g = 0) => !c.visible || (c.parentId && g < 50 && (() => { const p = cats.find((x) => x.id === c.parentId); return p ? isHidden(p, g + 1) : false; })());
  cats.forEach((c) => { if (isHidden(c)) hidden.add(c.id); });
  return {
    settings: db.settings,
    design: db.design,
    categories: cats.filter((c) => !hidden.has(c.id)).map(({ id, nombre, slug, parentId, imagen, destacada }) => ({ id, nombre, slug, parentId, imagen, destacada })),
    products: db.products.filter((p) => p.publicado).sort(byOrden).map((p) => {
      const talles = (p.talles || []).map((t) => ({ nombre: t.nombre, color: t.color || "", precio: t.precio != null ? t.precio : p.precio,
        disponible: !p.controlStock || t.stock > 0, stock: p.controlStock ? t.stock : null }));
      const sinStock = p.controlStock && (talles.length ? !talles.some((t) => t.disponible) : !(p.stock > 0));
      return {
        id: p.id, codigo: p.codigo, nombre: p.nombre, descripcion: p.descripcion, categoriaId: p.categoriaId,
        precio: p.precio, precioAnterior: p.precioAnterior, talles, sinStock, fotos: p.fotos || [], fotosColor: p.fotosColor || {}, videos: p.videos || [],
        destacado: p.destacado, nuevo: p.nuevo
      };
    }),
    banners: db.banners.filter(activeByDate).sort(byOrden),
    homeSections: db.homeSections.filter((s) => s.activo).sort(byOrden),
    benefits: db.benefits.filter((b) => b.activo).sort(byOrden),
    navLinks: db.navLinks.filter((l) => l.activo).sort(byOrden),
    about: db.about.filter((a) => a.activo).sort(byOrden),
    faqs: db.faqs.filter((f) => f.activo).sort(byOrden),
    pages: db.pages.filter((p) => p.activo).map(({ titulo, slug, contenido }) => ({ titulo, slug, contenido })),
    hayCupones: db.settings.permitirCupones && db.coupons.some((c) => c.activo),
    sizes: db.sizes.slice().sort(byOrden).map((x) => x.nombre),
    colors: db.colors.slice().sort(byOrden).map(({ nombre, hex }) => ({ nombre, hex }))
  };
}
function escHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
// Cambia con cada publicación: obliga al navegador a bajar la versión nueva del panel y de la tienda.
const VERSION_ARCHIVOS = Date.now().toString(36);
function renderStore() {
  const tpl = fs.readFileSync(path.join(PUBLIC_DIR, "index.html"), "utf8");
  const site = publicSite();
  const json = JSON.stringify(site).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return tpl
    .replace("<!--TITLE-->", escHtml(site.settings.seoTitulo || site.settings.nombreTienda))
    .replace("<!--DESCRIPTION-->", escHtml(site.settings.seoDescripcion))
    .replace("<!--FAVICON-->", escHtml(site.settings.favicon || site.settings.logo))
    .replace("<!--SITE_DATA-->", "<script>window.__SITE__=" + json + ";</script>")
    .replace('href="/store.css"', 'href="/store.css?v=' + VERSION_ARCHIVOS + '"')
    .replace('src="/store.js"', 'src="/store.js?v=' + VERSION_ARCHIVOS + '"');
}

// ---------------------------------------------------------------- CSV
function csvParse(text) {
  text = text.replace(/^﻿/, "");
  const firstLine = text.split(/\r?\n/)[0] || "";
  const sep = (firstLine.match(/;/g) || []).length >= (firstLine.match(/,/g) || []).length ? ";" : ",";
  const rows = []; let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"' && field === "") q = true;
    else if (c === sep) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim()));
}
const csvCell = (v) => { const s = v == null ? "" : String(v); return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const CSV_COLS = ["codigo", "nombre", "categoria", "precio", "precioAnterior", "talles", "controlStock", "stock", "publicado", "destacado", "nuevo", "descripcion"];
function productsCsv() {
  const lines = [CSV_COLS.join(";")];
  for (const p of db.products.slice().sort(byOrden)) {
    const cat = db.categories.find((c) => c.id === p.categoriaId);
    lines.push([
      p.codigo, p.nombre, cat ? cat.nombre : "", p.precio, p.precioAnterior == null ? "" : p.precioAnterior,
      (p.talles || []).map((t) => (t.color ? t.nombre + "/" + t.color : t.nombre) + ":" + t.stock + (t.precio != null ? ":" + t.precio : "")).join(" | "), p.controlStock ? "si" : "no", p.stock || 0,
      p.publicado ? "si" : "no", p.destacado ? "si" : "no", p.nuevo ? "si" : "no", p.descripcion
    ].map(csvCell).join(";"));
  }
  return "﻿" + lines.join("\r\n");
}
function importCsv(text, user) {
  const rows = csvParse(String(text || ""));
  if (rows.length < 2) throw new HttpError(400, "El archivo no tiene filas de productos");
  const head = rows[0].map((h) => slugify(h).replace(/-/g, ""));
  const idx = (name) => head.indexOf(name.toLowerCase());
  if (idx("nombre") < 0) throw new HttpError(400, "Falta la columna \"nombre\"");
  const yes = (v) => /^(si|sí|s|yes|true|1|x)$/i.test(String(v || "").trim());
  let creados = 0, actualizados = 0; const errores = [];
  rows.slice(1).forEach((r, n) => {
    const get = (k) => { const i = idx(k); return i >= 0 ? (r[i] || "").trim() : undefined; };
    try {
      const nombre = get("nombre"); if (!nombre) throw new Error("sin nombre");
      const codigo = get("codigo") || "";
      let p = codigo ? db.products.find((x) => (x.codigo || "").toLowerCase() === codigo.toLowerCase()) : null;
      const isNew = !p;
      if (isNew) p = Object.assign(defaultsFor(SCHEMAS.products), { id: newId(), publicado: true, orden: nextOrden(db.products), creado: nowIso() });
      p.codigo = codigo; p.nombre = nombre;
      const num = (v) => Number(String(v).replace(/\$|\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
      if (get("precio") !== undefined && get("precio") !== "") { const v = num(get("precio")); if (!Number.isFinite(v)) throw new Error("precio no válido"); p.precio = v; }
      if (get("precioanterior") !== undefined) { const v = get("precioanterior"); p.precioAnterior = v === "" ? null : num(v); }
      const catName = get("categoria");
      if (catName) {
        let c = db.categories.find((x) => x.nombre.toLowerCase() === catName.toLowerCase());
        if (!c) { c = { id: newId(), nombre: catName, slug: uniqueSlug(db.categories, catName), parentId: "", imagen: "", visible: true, destacada: false, orden: nextOrden(db.categories) }; db.categories.push(c); }
        p.categoriaId = c.id;
      }
      const tl = get("talles");
      if (tl !== undefined) p.talles = tl ? cleanValue("talles", tl.split(/[|,]/).map((s) => {
        const [a, b, c] = s.split(":"); const [talle, color] = (a || "").split("/");
        return { nombre: (talle || "").trim(), color: (color || "").trim(), stock: Math.max(0, parseInt(b, 10) || 0), precio: c && c.trim() !== "" ? num(c) : null };
      })) : [];
      if (get("controlstock") !== undefined) p.controlStock = yes(get("controlstock"));
      if (get("stock") !== undefined) p.stock = Math.max(0, parseInt(get("stock"), 10) || 0);
      if (get("publicado") !== undefined) p.publicado = yes(get("publicado"));
      if (get("destacado") !== undefined) p.destacado = yes(get("destacado"));
      if (get("nuevo") !== undefined) p.nuevo = yes(get("nuevo"));
      if (get("descripcion") !== undefined) p.descripcion = get("descripcion");
      if (isNew) { db.products.push(p); creados++; } else actualizados++;
    } catch (e) { errores.push("Fila " + (n + 2) + ": " + e.message); }
  });
  audit(user, "Importó productos", creados + " nuevos, " + actualizados + " actualizados");
  saveDb();
  return { creados, actualizados, errores };
}

// ---------------------------------------------------------------- HTTP helpers
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp",
  ".gif": "image/gif", ".mp4": "video/mp4", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8"
};
function send(res, status, body, headers) {
  res.writeHead(status, Object.assign({ "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin" }, headers || {}));
  res.end(body);
}
function json(res, status, obj) { send(res, status, JSON.stringify(obj), { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); }
function serveFile(res, file, cache, req) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, "No encontrado", { "Content-Type": "text/plain; charset=utf-8" });
    const ext = path.extname(file).toLowerCase();
    const h = { "Content-Type": MIME[ext] || "application/octet-stream", "Content-Length": st.size, "Cache-Control": cache || "public, max-age=300", "Accept-Ranges": "bytes" };
    if (ext === ".svg") h["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'";
    // Pedidos por partes (los celulares, sobre todo iPhone, los usan para reproducir videos)
    const m = req && /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ""));
    if (m && (m[1] || m[2])) {
      let start = m[1] ? parseInt(m[1], 10) : st.size - parseInt(m[2], 10);
      let end = m[1] && m[2] ? parseInt(m[2], 10) : st.size - 1;
      if (start < 0) start = 0;
      if (start >= st.size || end < start) {
        res.writeHead(416, { "Content-Range": "bytes */" + st.size }); return res.end();
      }
      end = Math.min(end, st.size - 1);
      h["Content-Length"] = end - start + 1; h["Content-Range"] = `bytes ${start}-${end}/${st.size}`;
      res.writeHead(206, Object.assign({ "X-Content-Type-Options": "nosniff" }, h));
      if (req.method === "HEAD") return res.end();
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, Object.assign({ "X-Content-Type-Options": "nosniff" }, h));
    if (req && req.method === "HEAD") return res.end();
    fs.createReadStream(file).pipe(res);
  });
}
function safeJoin(base, rel) {
  const p = path.normalize(path.join(base, decodeURIComponent(rel)));
  return p.startsWith(base + path.sep) ? p : null;
}
function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > limit) { reject(new HttpError(413, "El video supera los " + Math.round(limit / 1048576) + " MB")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", (c) => { size += c.length; if (size > MAX_BODY) { reject(new HttpError(413, "El archivo es demasiado grande")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch (e) { reject(new HttpError(400, "Datos no válidos")); }
    });
    req.on("error", reject);
  });
}
function parseCookies(req) {
  const out = {};
  (req.headers.cookie || "").split(";").forEach((p) => { const i = p.indexOf("="); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return out;
}
function clientIp(req) { return String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim(); }
const buckets = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now(); let b = buckets.get(key);
  if (!b || b.reset < now) { b = { count: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.count++;
  return b.count <= max;
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k); }, 60000).unref();

function getSession(req) {
  const tok = parseCookies(req)[SESSION_COOKIE];
  if (!tok) return null;
  const h = sha256(tok);
  const s = db.sessions.find((x) => x.hash === h && x.expira > Date.now());
  if (!s) return null;
  const u = db.users.find((x) => x.id === s.userId && x.activo);
  return u ? { user: u, session: s } : null;
}
function isHttps(req) { return req.headers["x-forwarded-proto"] === "https" || !!req.socket.encrypted; }
function publicUser(u) { return { id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, activo: u.activo, debeCambiar: !!u.debeCambiar, creado: u.creado, ultimoIngreso: u.ultimoIngreso }; }

// ---------------------------------------------------------------- API pública
async function publicApi(req, res, pathname) {
  if (pathname === "/api/site" && req.method === "GET") return json(res, 200, publicSite());

  if (pathname === "/api/coupon" && req.method === "POST") {
    if (!rateLimit("coupon:" + clientIp(req), 30, 600000)) throw new HttpError(429, "Demasiados intentos. Probá en unos minutos.");
    const b = await readBody(req);
    if (!db.settings.permitirCupones) throw new HttpError(400, "Los cupones no están habilitados");
    const r = couponCheck(b.codigo, Number(b.subtotal) || 0);
    if (!r.ok) throw new HttpError(400, r.error);
    return json(res, 200, { codigo: r.codigo, tipo: r.tipo, valor: r.valor, descuento: r.descuento });
  }

  if (pathname === "/api/orders" && req.method === "POST") {
    if (!rateLimit("order:" + clientIp(req), 20, 3600000)) throw new HttpError(429, "Demasiados pedidos seguidos. Escribinos por WhatsApp.");
    const b = await readBody(req);
    const items = buildItems(b.items, true);
    const nombre = String((b.cliente && b.cliente.nombre) || "").trim().slice(0, 120);
    const telefono = String((b.cliente && b.cliente.telefono) || "").trim().slice(0, 40);
    if (db.settings.pedirNombre && !nombre) throw new HttpError(400, "Escribí tu nombre");
    if (db.settings.pedirTelefono && !telefono) throw new HttpError(400, "Escribí tu teléfono");
    const subtotal = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
    let descuento = 0, cupon = "";
    if (b.cupon && db.settings.permitirCupones) {
      const r = couponCheck(b.cupon, subtotal);
      if (!r.ok) throw new HttpError(400, r.error);
      descuento = r.descuento; cupon = r.codigo; r.coupon.usos = (r.coupon.usos || 0) + 1;
    }
    const order = {
      id: newId(), numero: nextOrderNumber(), fecha: nowIso(), origen: "web",
      cliente: { nombre, telefono }, items, subtotal, descuento, cupon, total: subtotal - descuento,
      estado: "Pendiente", notas: "", stockDescontado: false, historial: [{ fecha: nowIso(), estado: "Pendiente" }]
    };
    db.orders.unshift(order);
    audit(null, "Pedido nuevo desde la tienda", order.numero + " · $" + order.total);
    saveDb();
    avisos.pedidoNuevo(order);
    return json(res, 201, { numero: order.numero, items, subtotal, descuento, cupon, total: order.total });
  }

  if (pathname === "/api/retractions" && req.method === "POST") {
    if (!rateLimit("retr:" + clientIp(req), 5, 3600000)) throw new HttpError(429, "Demasiados envíos. Escribinos por WhatsApp.");
    const b = await readBody(req);
    const f = (k, n) => String(b[k] || "").trim().slice(0, n);
    const r = {
      id: newId(), fecha: nowIso(), nombre: f("nombre", 120), email: f("email", 160), telefono: f("telefono", 40),
      pedido: f("pedido", 60), motivo: f("motivo", 2000), estado: "Pendiente", notas: ""
    };
    if (!r.nombre || (!r.email && !r.telefono)) throw new HttpError(400, "Completá tu nombre y un email o teléfono");
    db.counters.retraction = (db.counters.retraction || 0) + 1;
    r.codigo = "ARR-" + arDate().replace(/-/g, "") + "-" + String(db.counters.retraction).padStart(3, "0");
    db.retractions.unshift(r);
    audit(null, "Solicitud de arrepentimiento", r.codigo + " · " + r.nombre);
    saveDb();
    return json(res, 201, { codigo: r.codigo });
  }
  throw new HttpError(404, "No encontrado");
}

// ---------------------------------------------------------------- API admin
const ADMIN_ONLY = new Set(["settings", "design", "users", "audit", "backup"]);

async function adminApi(req, res, pathname) {
  // --- sesión
  if (pathname === "/api/auth/login" && req.method === "POST") {
    const ip = clientIp(req);
    const b = await readBody(req);
    const key = "login:" + ip;
    const bk = buckets.get(key);
    if (bk && bk.reset > Date.now() && bk.count >= 8) throw new HttpError(429, "Demasiados intentos fallidos. Esperá 15 minutos.");
    const email = String(b.email || "").trim().toLowerCase();
    const u = db.users.find((x) => x.email === email && x.activo);
    if (!u || !checkPassword(b.password || "", u.hash)) {
      rateLimit(key, 8, 15 * 60000);
      throw new HttpError(401, "Email o contraseña incorrectos");
    }
    buckets.delete(key);
    const tok = crypto.randomBytes(32).toString("hex");
    db.sessions.push({ hash: sha256(tok), userId: u.id, expira: Date.now() + SESSION_DAYS * 86400000, creada: nowIso() });
    u.ultimoIngreso = nowIso();
    audit(u, "Inició sesión", "");
    saveDb();
    const cookie = `${SESSION_COOKIE}=${tok}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}` + (isHttps(req) ? "; Secure" : "");
    return send(res, 200, JSON.stringify({ user: publicUser(u) }), { "Content-Type": "application/json", "Set-Cookie": cookie, "Cache-Control": "no-store" });
  }

  const ses = getSession(req);
  if (pathname === "/api/auth/me" && req.method === "GET") {
    if (!ses) throw new HttpError(401, "Sin sesión");
    return json(res, 200, { user: publicUser(ses.user) });
  }
  if (!ses) throw new HttpError(401, "Tu sesión terminó. Volvé a ingresar.");
  const user = ses.user;
  // Las peticiones que cambian algo tienen que venir en JSON (evita envíos desde otros sitios).
  const ctype = String(req.headers["content-type"] || "");
  const esVideo = pathname === "/api/admin/upload-video" && req.method === "POST" && ctype === "video/mp4";
  if ((req.method === "POST" || req.method === "PUT") && !esVideo && !ctype.includes("application/json"))
    throw new HttpError(415, "Formato no soportado");

  // --- subida de videos MP4 (llegan como archivo directo, no como texto)
  if (esVideo) {
    const buf = await readRaw(req, MAX_VIDEO);
    if (buf.length < 1000 || buf.slice(4, 8).toString("latin1") !== "ftyp") throw new HttpError(400, "El archivo no es un video MP4 válido");
    const name = Date.now().toString(36) + "-" + crypto.randomBytes(6).toString("hex") + ".mp4";
    fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
    // También queda en la biblioteca (Catálogo → Fotos), con su portada si la mandan después.
    let nombreVideo = ""; try { nombreVideo = String(new URL(req.url, "http://x").searchParams.get("nombre") || "").trim().slice(0, 120); } catch (e) { /* sin nombre */ }
    db.fotos.unshift({ id: newId(), url: "/uploads/" + name, nombre: nombreVideo, tipo: "video", poster: "", fecha: new Date().toISOString() });
    audit(user, "Subió un video", name + " · " + (buf.length / 1048576).toFixed(1) + " MB"); saveDb();
    return json(res, 201, { url: "/uploads/" + name, mb: +(buf.length / 1048576).toFixed(2) });
  }

  if (pathname === "/api/auth/logout" && req.method === "POST") {
    db.sessions = db.sessions.filter((s) => s !== ses.session); saveDb();
    return send(res, 200, "{}", { "Content-Type": "application/json", "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` });
  }
  if (pathname === "/api/auth/password" && req.method === "POST") {
    const b = await readBody(req);
    if (!checkPassword(b.actual || "", user.hash)) throw new HttpError(400, "La contraseña actual no es correcta");
    if (String(b.nueva || "").length < 8) throw new HttpError(400, "La nueva contraseña tiene que tener al menos 8 caracteres");
    user.hash = hashPassword(b.nueva); user.debeCambiar = false;
    db.sessions = db.sessions.filter((s) => s.userId !== user.id || s === ses.session);
    audit(user, "Cambió su contraseña", ""); saveDb();
    return json(res, 200, { ok: true });
  }

  const parts = pathname.replace(/^\/api\/admin\/?/, "").split("/").filter(Boolean);
  const col = parts[0];
  if (!col) throw new HttpError(404, "No encontrado");
  if (ADMIN_ONLY.has(col) && user.rol !== "admin") throw new HttpError(403, "Solo un administrador puede hacer esto");

  // --- subida de imágenes
  if (col === "upload" && req.method === "POST") {
    const b = await readBody(req);
    const m = /^data:(image\/(png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(String(b.data || ""));
    if (!m) throw new HttpError(400, "La imagen tiene que ser JPG, PNG, WEBP o GIF");
    const buf = Buffer.from(m[3], "base64");
    if (buf.length > MAX_IMAGE) throw new HttpError(413, "La imagen supera los 8 MB");
    const sig = buf.slice(0, 12).toString("hex");
    const okSig = (m[2] === "png" && sig.startsWith("89504e47")) || (m[2] === "jpeg" && sig.startsWith("ffd8ff")) ||
      (m[2] === "gif" && sig.startsWith("47494638")) || (m[2] === "webp" && sig.startsWith("52494646") && sig.slice(16, 24) === "57454250");
    if (!okSig) throw new HttpError(400, "El archivo no es una imagen válida");
    const name = Date.now().toString(36) + "-" + crypto.randomBytes(6).toString("hex") + "." + (m[2] === "jpeg" ? "jpg" : m[2]);
    fs.writeFileSync(path.join(UPLOAD_DIR, name), buf);
    // Si viene de la biblioteca, queda guardada en Catálogo → Fotos para elegirla después.
    if (b.biblioteca) {
      db.fotos.unshift({ id: newId(), url: "/uploads/" + name, nombre: String(b.nombre || "").trim().slice(0, 120), fecha: new Date().toISOString() });
      saveDb();
    }
    return json(res, 201, { url: "/uploads/" + name });
  }

  // --- biblioteca de fotos: lista y borrado
  if (col === "biblioteca") {
    const usadas = () => { const m = {}; db.products.forEach((p) => [...(p.fotos || []), ...(p.videos || []).map((v) => v.url)].forEach((u) => { m[u] = (m[u] || 0) + 1; })); return m; };
    if (req.method === "GET" && !parts[1]) {
      const m = usadas();
      return json(res, 200, db.fotos.map((x) => Object.assign({}, x, { usos: m[x.url] || 0 })));
    }
    if (req.method === "PUT" && parts[1] === "poster") {
      const b = await readBody(req);
      const x = db.fotos.find((y) => y.url === b.url);
      if (x && /^\/uploads\/[A-Za-z0-9._-]+$/.test(String(b.poster || ""))) { x.poster = b.poster; saveDb(); }
      return json(res, 200, { ok: true });
    }
    if (req.method === "DELETE" && parts[1]) {
      const x = db.fotos.find((y) => y.id === parts[1]);
      if (!x) throw new HttpError(404, "No encontrada");
      db.fotos = db.fotos.filter((y) => y !== x);
      // El archivo se borra solo si ningún producto lo usa.
      if (!usadas()[x.url]) { try { fs.unlinkSync(path.join(UPLOAD_DIR, path.basename(x.url))); } catch (e) { /* ya no estaba */ } }
      saveDb();
      return json(res, 200, { ok: true });
    }
    throw new HttpError(405, "Método no permitido");
  }

  // --- resumen para el dashboard (todo en una sola llamada)
  if (col === "summary" && req.method === "GET") {
    return json(res, 200, {
      orders: db.orders, retractionsPendientes: db.retractions.filter((r) => r.estado === "Pendiente").length,
      products: db.products.map((p) => ({ id: p.id, nombre: p.nombre, controlStock: p.controlStock, stock: p.stock, talles: p.talles, publicado: p.publicado }))
    });
  }

  // --- configuración y diseño
  if (col === "settings" || col === "design") {
    const schema = col === "settings" ? SETTINGS_SCHEMA : DESIGN_SCHEMA;
    if (req.method === "GET") return json(res, 200, db[col]);
    if (req.method === "PUT") {
      const b = await readBody(req);
      const next = applySchema(schema, b, Object.assign({}, db[col]));
      if (col === "settings") next.whatsapp = String(next.whatsapp || "").replace(/\D/g, "");
      if (col === "design") {
        next.radio = Math.min(40, Math.max(0, next.radio)); next.anchoMaximo = Math.min(1600, Math.max(360, next.anchoMaximo));
        next.columnas = Math.min(4, Math.max(1, Math.round(next.columnas)));
        next.videoFondoOscurecer = Math.min(90, Math.max(0, Math.round(next.videoFondoOscurecer || 0)));
      }
      db[col] = next;
      audit(user, col === "settings" ? "Modificó la configuración" : "Modificó el diseño", Object.keys(b).join(", "));
      saveDb();
      return json(res, 200, db[col]);
    }
  }

  // --- usuarios
  if (col === "users") {
    const id = parts[1];
    if (req.method === "GET") return json(res, 200, db.users.map(publicUser));
    const b = req.method === "DELETE" ? {} : await readBody(req);
    const activeAdmins = () => db.users.filter((u) => u.activo && u.rol === "admin");
    if (req.method === "POST" && !id) {
      const email = String(b.email || "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Email no válido");
      if (db.users.some((u) => u.email === email)) throw new HttpError(400, "Ya existe un usuario con ese email");
      if (String(b.password || "").length < 8) throw new HttpError(400, "La contraseña tiene que tener al menos 8 caracteres");
      const u = { id: newId(), nombre: String(b.nombre || "").trim().slice(0, 80) || email, email, rol: b.rol === "admin" ? "admin" : "staff", activo: true, hash: hashPassword(b.password), debeCambiar: true, creado: nowIso() };
      db.users.push(u); audit(user, "Creó un usuario", email); saveDb();
      return json(res, 201, publicUser(u));
    }
    const u = db.users.find((x) => x.id === id);
    if (!u) throw new HttpError(404, "Usuario no encontrado");
    if (req.method === "PUT") {
      if (b.email !== undefined) {
        const email = String(b.email).trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Email no válido");
        if (db.users.some((x) => x.email === email && x.id !== u.id)) throw new HttpError(400, "Ya existe un usuario con ese email");
        u.email = email;
      }
      if (b.nombre !== undefined) u.nombre = String(b.nombre).trim().slice(0, 80);
      if (b.rol !== undefined || b.activo !== undefined) {
        const rol = b.rol !== undefined ? (b.rol === "admin" ? "admin" : "staff") : u.rol;
        const activo = b.activo !== undefined ? !!b.activo : u.activo;
        if (u.id === user.id && (rol !== "admin" || !activo)) throw new HttpError(400, "No podés quitarte el acceso de administrador a vos mismo");
        if (u.rol === "admin" && u.activo && (rol !== "admin" || !activo) && activeAdmins().length <= 1) throw new HttpError(400, "Tiene que quedar al menos un administrador activo");
        u.rol = rol; u.activo = activo;
        if (!activo) db.sessions = db.sessions.filter((s) => s.userId !== u.id);
      }
      if (b.password) {
        if (String(b.password).length < 8) throw new HttpError(400, "La contraseña tiene que tener al menos 8 caracteres");
        u.hash = hashPassword(b.password); u.debeCambiar = u.id !== user.id;
        db.sessions = db.sessions.filter((s) => s.userId !== u.id || s === ses.session);
      }
      audit(user, "Modificó un usuario", u.email); saveDb();
      return json(res, 200, publicUser(u));
    }
    if (req.method === "DELETE") {
      if (u.id === user.id) throw new HttpError(400, "No podés borrar tu propio usuario");
      if (u.rol === "admin" && u.activo && activeAdmins().length <= 1) throw new HttpError(400, "Tiene que quedar al menos un administrador activo");
      db.users = db.users.filter((x) => x !== u); db.sessions = db.sessions.filter((s) => s.userId !== u.id);
      audit(user, "Borró un usuario", u.email); saveDb();
      return json(res, 200, { ok: true });
    }
  }

  if (col === "audit" && req.method === "GET") return json(res, 200, db.audit);

  if (col === "backup" && req.method === "GET") {
    const copy = Object.assign({}, db, { sessions: [], users: db.users.map(publicUser) });
    audit(user, "Descargó una copia de seguridad", ""); saveDb();
    return send(res, 200, JSON.stringify(copy, null, 1), {
      "Content-Type": "application/json", "Content-Disposition": `attachment; filename="kiki-calafate-backup-${arDate()}.json"`, "Cache-Control": "no-store"
    });
  }

  // --- pedidos
  if (col === "orders") {
    const id = parts[1];
    if (req.method === "GET") return json(res, 200, db.orders);
    if (req.method === "POST" && !id) {
      const b = await readBody(req);
      const items = buildItems(b.items, false);
      const subtotal = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
      const descuento = Math.min(subtotal, Math.max(0, Number(b.descuento) || 0));
      const order = {
        id: newId(), numero: nextOrderNumber(), fecha: b.fecha && /^\d{4}-\d{2}-\d{2}$/.test(b.fecha) ? new Date(b.fecha + "T15:00:00Z").toISOString() : nowIso(),
        origen: "presencial", cliente: { nombre: String((b.cliente && b.cliente.nombre) || "").slice(0, 120), telefono: String((b.cliente && b.cliente.telefono) || "").slice(0, 40) },
        items, subtotal, descuento, cupon: "", total: subtotal - descuento, estado: "Pendiente", notas: String(b.notas || "").slice(0, 2000),
        stockDescontado: false, historial: []
      };
      const estado = ORDER_STATES.includes(b.estado) ? b.estado : "Entregado";
      setOrderState(order, estado);
      if (SALE_STATES.includes(estado)) order.fechaVenta = order.fecha;
      db.orders.unshift(order);
      audit(user, "Registró una venta presencial", order.numero + " · $" + order.total); saveDb();
      return json(res, 201, order);
    }
    const o = db.orders.find((x) => x.id === id);
    if (!o) throw new HttpError(404, "Pedido no encontrado");
    if (req.method === "PUT") {
      const b = await readBody(req);
      if (b.estado !== undefined && b.estado !== o.estado) {
        if (!ORDER_STATES.includes(b.estado)) throw new HttpError(400, "Estado no válido");
        const antes = o.estado; setOrderState(o, b.estado);
        audit(user, "Cambió el estado de un pedido", o.numero + ": " + antes + " → " + b.estado);
      }
      if (b.notas !== undefined) o.notas = String(b.notas).slice(0, 2000);
      if (b.cliente) { o.cliente.nombre = String(b.cliente.nombre || "").slice(0, 120); o.cliente.telefono = String(b.cliente.telefono || "").slice(0, 40); }
      saveDb();
      return json(res, 200, o);
    }
    if (req.method === "DELETE") {
      if (user.rol !== "admin") throw new HttpError(403, "Solo un administrador puede borrar pedidos");
      if (o.stockDescontado) applyStock(o, +1);
      db.orders = db.orders.filter((x) => x !== o);
      audit(user, "Borró un pedido", o.numero); saveDb();
      return json(res, 200, { ok: true });
    }
  }

  // --- arrepentimientos
  if (col === "retractions") {
    if (req.method === "GET") return json(res, 200, db.retractions);
    const r = db.retractions.find((x) => x.id === parts[1]);
    if (!r) throw new HttpError(404, "Solicitud no encontrada");
    if (req.method === "PUT") {
      const b = await readBody(req);
      if (b.estado && ["Pendiente", "En proceso", "Resuelto", "Rechazado"].includes(b.estado)) r.estado = b.estado;
      if (b.notas !== undefined) r.notas = String(b.notas).slice(0, 2000);
      audit(user, "Actualizó un arrepentimiento", r.codigo + " · " + r.estado); saveDb();
      return json(res, 200, r);
    }
    if (req.method === "DELETE") {
      db.retractions = db.retractions.filter((x) => x !== r);
      audit(user, "Borró un arrepentimiento", r.codigo); saveDb();
      return json(res, 200, { ok: true });
    }
  }

  // --- productos: extras
  if (col === "products" && parts[1] === "export.csv" && req.method === "GET") {
    return send(res, 200, productsCsv(), { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="productos-kiki-calafate-${arDate()}.csv"`, "Cache-Control": "no-store" });
  }
  if (col === "products" && parts[1] === "import" && req.method === "POST") {
    const b = await readBody(req);
    return json(res, 200, importCsv(b.csv, user));
  }
  if (col === "products" && parts[1] === "bulk-price" && req.method === "POST") {
    const b = await readBody(req);
    const pct = Number(b.porcentaje);
    if (!Number.isFinite(pct) || pct === 0 || pct < -90 || pct > 500) throw new HttpError(400, "Porcentaje no válido");
    const redondeo = [1, 10, 50, 100, 500, 1000].includes(Number(b.redondeo)) ? Number(b.redondeo) : 1;
    const catIds = new Set();
    if (b.categoriaId) {
      const add = (id) => { catIds.add(id); db.categories.filter((c) => c.parentId === id).forEach((c) => add(c.id)); };
      add(b.categoriaId);
    }
    let n = 0;
    for (const p of db.products) {
      if (b.categoriaId && !catIds.has(p.categoriaId)) continue;
      if (b.guardarAnterior) p.precioAnterior = pct < 0 ? p.precio : null;
      p.precio = Math.max(0, Math.round((p.precio * (1 + pct / 100)) / redondeo) * redondeo);
      n++;
    }
    audit(user, "Ajuste masivo de precios", (pct > 0 ? "+" : "") + pct + "% en " + n + " productos"); saveDb();
    return json(res, 200, { actualizados: n });
  }

  // --- colecciones genéricas
  const schema = SCHEMAS[col];
  if (!schema) throw new HttpError(404, "No encontrado");
  const list = db[col];
  const id = parts[1];

  if (req.method === "GET" && !id) return json(res, 200, list);

  if (req.method === "POST" && id === "reorder") {
    const b = await readBody(req);
    if (!Array.isArray(b.ids)) throw new HttpError(400, "Datos no válidos");
    b.ids.forEach((x, i) => { const it = list.find((y) => y.id === x); if (it) it.orden = i + 1; });
    audit(user, "Cambió el orden", LABELS[col]); saveDb();
    return json(res, 200, list);
  }
  if (req.method === "POST" && !id) {
    const b = await readBody(req);
    const item = applySchema(schema, b, Object.assign(defaultsFor(schema), { id: newId() }));
    if (schema.orden && b.orden === undefined) item.orden = nextOrden(list);
    if (col === "products") item.creado = nowIso();
    finalize(col, item, true);
    list.push(item);
    audit(user, "Creó " + LABELS[col], itemLabel(col, item)); saveDb();
    return json(res, 201, item);
  }
  const item = list.find((x) => x.id === id);
  if (!item) throw new HttpError(404, "No encontrado");
  if (req.method === "PUT") {
    const b = await readBody(req);
    const next = applySchema(schema, b, Object.assign({}, item));
    finalize(col, next, false);
    Object.assign(item, next);
    audit(user, "Modificó " + LABELS[col], itemLabel(col, item)); saveDb();
    return json(res, 200, item);
  }
  if (req.method === "DELETE") {
    if (col === "categories") {
      if (db.categories.some((c) => c.parentId === item.id)) throw new HttpError(400, "Primero mové o borrá sus subcategorías");
      const n = db.products.filter((p) => p.categoriaId === item.id).length;
      if (n) throw new HttpError(400, "Hay " + n + " producto(s) en esta categoría. Cambiales la categoría antes de borrarla.");
    }
    if (col === "banners") db.homeSections.forEach((s) => { if (s.bannerId === item.id) { s.bannerId = ""; s.activo = false; } });
    db[col] = list.filter((x) => x !== item);
    audit(user, "Borró " + LABELS[col], itemLabel(col, item)); saveDb();
    return json(res, 200, { ok: true });
  }
  throw new HttpError(405, "Método no permitido");
}

// ---------------------------------------------------------------- router
function isAdminHost(req) { return /^admin\./i.test(String(req.headers.host || "")); }

const server = http.createServer(async (req, res) => {
  let pathname;
  try { pathname = new URL(req.url, "http://x").pathname; } catch (e) { return send(res, 400, "Bad request"); }
  // La dirección de Railway (*.up.railway.app) lleva siempre al dominio propio
  const CANONICAL = (process.env.CANONICAL_URL || "https://www.kikicalafate.com").replace(/\/+$/, "");
  if ((req.method === "GET" || req.method === "HEAD") && pathname !== "/healthz" &&
      /\.up\.railway\.app(:\d+)?$/i.test(String(req.headers.host || ""))) {
    res.writeHead(301, { Location: CANONICAL + req.url, "Cache-Control": "public, max-age=3600" });
    return res.end();
  }
  try {
    if (pathname.startsWith("/api/")) {
      if (pathname.startsWith("/api/admin/") || pathname.startsWith("/api/auth/")) return await adminApi(req, res, pathname);
      return await publicApi(req, res, pathname);
    }
    if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "Método no permitido");

    if (pathname.startsWith("/uploads/")) {
      const f = safeJoin(UPLOAD_DIR, pathname.slice(9));
      return f ? serveFile(res, f, "public, max-age=31536000, immutable", req) : send(res, 404, "No encontrado");
    }
    if (pathname === "/healthz") return send(res, 200, "ok");

    // Panel: en /admin o en el subdominio admin.
    const adminHost = isAdminHost(req);
    if (pathname === "/admin" || pathname.startsWith("/admin/") || adminHost) {
      const rest = adminHost ? pathname : pathname.slice(6) || "/";
      if (rest.startsWith("/assets/")) {
        const f = safeJoin(ADMIN_DIR, rest.slice(8));
        return f ? serveFile(res, f, "no-cache") : send(res, 404, "No encontrado");
      }
      if (!(adminHost && pathname.startsWith("/img/"))) {
        const html = fs.readFileSync(path.join(ADMIN_DIR, "index.html"), "utf8").replace(/\{\{BASE\}\}/g, adminHost ? "" : "/admin")
          .replace(/(assets\/admin\.(?:js|css))"/g, "$1?v=" + VERSION_ARCHIVOS + '"');
        return send(res, 200, html, {
          "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY"
        });
      }
    }

    if (pathname !== "/" && pathname !== "/index.html") {
      const f = safeJoin(PUBLIC_DIR, pathname.slice(1));
      if (f && fs.existsSync(f) && fs.statSync(f).isFile()) return serveFile(res, f, pathname.startsWith("/img/") ? "public, max-age=86400" : "no-cache", req);
      if (/\.[a-z0-9]{2,5}$/i.test(pathname)) return send(res, 404, "No encontrado", { "Content-Type": "text/plain; charset=utf-8" });
    }
    // Cualquier otra ruta es una página de la tienda (se arma en el navegador).
    return send(res, 200, renderStore(), { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(e);
    if (pathname.startsWith("/api/")) return json(res, status, { error: status === 500 ? "Error del servidor" : e.message });
    return send(res, status, status === 500 ? "Error del servidor" : e.message, { "Content-Type": "text/plain; charset=utf-8" });
  }
});

loadDb();
avisos.start(DATA_DIR);
server.listen(PORT, () => console.log(`[kiki] Tienda en http://localhost:${PORT}  ·  Admin en http://localhost:${PORT}/admin  ·  Datos en ${DATA_DIR}`));
