// Datos iniciales de Kiki Calafate. Se usan solo la primera vez que arranca el
// servidor (cuando todavía no existe la base de datos). Después todo se edita
// desde el panel de administración.

const MEDIAS_IMG = "https://images.unsplash.com/photo-1641482845569-70e2b54b18d9?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=1080";
function slugify(s) {
  return String(s || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function seed(newId) {
  const now = new Date().toISOString();

  const catNames = ["Calzas", "Conjuntos", "Remeras", "Camperas", "Gorras", "Medias"];
  const categories = catNames.map((n, i) => ({
    id: newId(), nombre: n, slug: slugify(n), parentId: "",
    imagen: n === "Medias" ? MEDIAS_IMG : "/img/" + slugify(n) + ".jpg", visible: true, destacada: true, orden: i + 1
  }));
  const catId = (n) => categories.find((c) => c.nombre === n).id;

  const raw = [
    ["CAL-001", "Calzas", "Calza larga tiro alto", 18000, "S, M, L, XL"],
    ["CAL-002", "Calzas", "Calza corta con bolsillo", 14000, "S, M, L"],
    ["CAL-003", "Calzas", "Calza capri deportiva", 15000, "S, M, L, XL"],
    ["CAL-004", "Calzas", "Calza push up", 20000, "S, M, L"],
    ["CAL-007", "Calzas", "Calza térmica de invierno", 22000, "S, M, L, XL"],
    ["CON-001", "Conjuntos", "Conjunto top y calza", 32000, "S, M, L"],
    ["CON-002", "Conjuntos", "Conjunto top y short", 28000, "S, M, L"],
    ["CON-003", "Conjuntos", "Conjunto buzo y jogger", 45000, "S, M, L, XL"],
    ["CON-005", "Conjuntos", "Conjunto seamless", 35000, "S, M, L"],
    ["REM-001", "Remeras", "Remera dry fit dama", 12000, "S, M, L, XL"],
    ["REM-101", "Remeras", "Remera dry fit caballero", 13000, "M, L, XL, XXL"],
    ["REM-002", "Remeras", "Musculosa deportiva", 10000, "S, M, L"],
    ["CAM-001", "Camperas", "Campera rompeviento", 38000, "S, M, L, XL"],
    ["CAM-002", "Camperas", "Campera inflable", 65000, "S, M, L, XL"],
    ["CAM-004", "Camperas", "Campera polar", 40000, "M, L, XL"],
    ["GOR-001", "Gorras", "Gorra deportiva visera curva", 9000, "Único"],
    ["GOR-002", "Gorras", "Gorra trucker con red", 8500, "Único"],
    ["GOR-003", "Gorras", "Gorra running liviana", 9500, "Único"],
    ["MED-001", "Medias", "Medias deportivas caña media (pack x3)", 9000, "S, M, L"],
    ["MED-002", "Medias", "Medias soquete invisibles (pack x3)", 7500, "S, M, L"],
    ["MED-003", "Medias", "Medias de compresión para running", 14000, "S, M, L"]
  ];
  const products = raw.map((r, i) => ({
    id: newId(), codigo: r[0], nombre: r[2], descripcion: "", categoriaId: catId(r[1]),
    precio: r[3], precioAnterior: null,
    talles: r[4] ? r[4].split(",").map((t) => ({ nombre: t.trim(), stock: 0 })) : [],
    controlStock: false, stock: 0, fotos: [], publicado: true, destacado: false, nuevo: false,
    orden: i + 1, creado: now
  }));

  const colors = [["Negro", "#000000"], ["Blanco", "#ffffff"], ["Gris", "#8a8a8a"], ["Gris melange", "#b5b5b5"], ["Azul marino", "#0b1f4b"],
    ["Azul", "#1e4fd8"], ["Celeste", "#87ceeb"], ["Bordó", "#6d0f1e"], ["Rojo", "#d71920"], ["Rosa", "#f49ac2"], ["Fucsia", "#e6007e"],
    ["Lila", "#c8a2c8"], ["Violeta", "#7f3fbf"], ["Verde militar", "#4b5320"], ["Verde", "#1f9d3a"], ["Verde agua", "#7fdcc4"],
    ["Beige", "#d9c5a0"], ["Marrón", "#6b4423"], ["Amarillo", "#ffd400"], ["Naranja", "#ff7a00"]].map(([n, hx], i) => ({ id: newId(), nombre: n, hex: hx, orden: i + 1 }));
  const sizes = ["XS", "S", "M", "L", "XL", "XXL", "XXXL", "Único"].map((n, i) => ({ id: newId(), nombre: n, orden: i + 1 }));

  const banners = [
    { id: newId(), titulo: "Calzas para entrenar todos los días", subtitulo: "", imagen: "/img/calzas.jpg", link: "/productos?categoria=calzas", desde: "", hasta: "", activo: true, orden: 1 }
  ];

  const benefits = [
    { id: newId(), icono: "🚚", titulo: "Envíos a domicilio", texto: "Coordiná tu entrega por WhatsApp", accion: "whatsapp", mensaje: "Hola! Quiero coordinar un envío a domicilio.", link: "", activo: true, orden: 1 },
    { id: newId(), icono: "💳", titulo: "Tarjeta o transferencia", texto: "Mercado Pago o banco", accion: "whatsapp", mensaje: "Hola! Quiero consultar por las formas de pago.", link: "", activo: true, orden: 2 },
    { id: newId(), icono: "👗", titulo: "Probate la ropa", texto: "Coordiná tu visita por WhatsApp", accion: "whatsapp", mensaje: "Hola! Quiero coordinar una visita para probarme ropa.", link: "", activo: true, orden: 3 }
  ];

  const homeSections = [
    { id: newId(), tipo: "beneficios", titulo: "Beneficios", activo: true, orden: 1 },
    { id: newId(), tipo: "banner", titulo: "Banner principal", bannerId: banners[0].id, ancho: "completo", activo: true, orden: 2 },
    { id: newId(), tipo: "categorias", titulo: "Categorías destacadas", activo: true, orden: 3 },
    { id: newId(), tipo: "nuevos", titulo: "Productos nuevos", limite: 6, activo: false, orden: 4 },
    { id: newId(), tipo: "ofertas", titulo: "Ofertas", limite: 6, activo: false, orden: 5 },
    { id: newId(), tipo: "catalogo", titulo: "Productos", activo: true, orden: 6 },
    { id: newId(), tipo: "faq", titulo: "Preguntas frecuentes", activo: false, orden: 7 }
  ];

  const navLinks = [
    { id: newId(), zona: "menu", etiqueta: "Catálogo", url: "/productos", activo: true, orden: 1 },
    { id: newId(), zona: "menu", etiqueta: "Ofertas", url: "/productos?oferta=true", activo: true, orden: 2 },
    { id: newId(), zona: "menu", etiqueta: "Nosotros", url: "/nosotros", activo: true, orden: 3 },
    { id: newId(), zona: "menu", etiqueta: "Contacto", url: "/contacto", activo: true, orden: 4 },
    { id: newId(), zona: "footer", etiqueta: "Contacto", url: "/contacto", activo: true, orden: 1 },
    { id: newId(), zona: "footer", etiqueta: "Preguntas frecuentes", url: "/preguntas-frecuentes", activo: true, orden: 2 },
    { id: newId(), zona: "footer", etiqueta: "Nosotros", url: "/nosotros", activo: true, orden: 3 },
    { id: newId(), zona: "legales", etiqueta: "Términos y condiciones", url: "/p/terminos-y-condiciones", activo: true, orden: 1 },
    { id: newId(), zona: "legales", etiqueta: "Política de privacidad", url: "/p/politica-de-privacidad", activo: true, orden: 2 },
    { id: newId(), zona: "legales", etiqueta: "Botón de arrepentimiento", url: "/arrepentimiento", activo: true, orden: 3 },
    { id: newId(), zona: "legales", etiqueta: "Tabla de talles", url: "/p/tabla-de-talles", activo: true, orden: 4 },
    { id: newId(), zona: "legales", etiqueta: "Defensa de las y los consumidores", url: "https://www.argentina.gob.ar/produccion/defensadelconsumidor/formulario", activo: true, orden: 5 }
  ];

  const about = [
    { id: newId(), titulo: "Somos Kiki Calafate", texto: "Ropa deportiva para entrenar a tu ritmo, desde El Calafate. Escribí acá la historia de la tienda desde el panel de administración.", imagen: "/img/conjuntos.jpg", activo: true, orden: 1 }
  ];

  const faqs = [
    { id: newId(), pregunta: "¿Cómo hago un pedido?", respuesta: "Agregá los productos al pedido, elegí el talle y tocá \"Enviar pedido por WhatsApp\". Te respondemos para confirmar talles, pago y entrega.", activo: true, orden: 1 },
    { id: newId(), pregunta: "¿Hacen envíos?", respuesta: "Sí, hacemos envíos a domicilio. Coordinamos la entrega por WhatsApp.", activo: true, orden: 2 },
    { id: newId(), pregunta: "¿Cómo puedo pagar?", respuesta: "Con tarjeta por Mercado Pago o por transferencia bancaria.", activo: true, orden: 3 },
    { id: newId(), pregunta: "¿Puedo probarme la ropa?", respuesta: "Sí, coordiná tu visita por WhatsApp y te esperamos.", activo: true, orden: 4 }
  ];

  const pages = [
    { id: newId(), titulo: "Términos y condiciones", slug: "terminos-y-condiciones", contenido: "Completá este texto desde el panel de administración (Contenido → Páginas).", activo: true },
    { id: newId(), titulo: "Política de privacidad", slug: "politica-de-privacidad", contenido: "Completá este texto desde el panel de administración (Contenido → Páginas).", activo: true },
    { id: newId(), titulo: "Tabla de talles", slug: "tabla-de-talles", contenido: "Completá la tabla de talles desde el panel de administración (Contenido → Páginas).", activo: true }
  ];

  const settings = {
    nombreTienda: "Kiki Calafate",
    whatsapp: "5492966526636",
    email: "ventas@kikicalafate.com",
    instagram: "",
    facebook: "",
    tiktok: "",
    direccion: "El Calafate, Santa Cruz",
    horarios: "Atención con cita previa por WhatsApp",
    lema: "Ropa deportiva para entrenar a tu ritmo.",
    copyright: "© 2026 KIKI CALAFATE",
    notaPie: "",
    logo: "/img/logo.png",
    logoPie: "/img/logo.png",
    favicon: "/img/logo.png",
    seoTitulo: "Kiki Calafate | Ropa deportiva",
    seoDescripcion: "Ropa deportiva en El Calafate: calzas, conjuntos, remeras, camperas, gorras y medias. Pedí por WhatsApp.",
    placeholderBuscador: "Buscar productos...",
    mostrarBuscador: true,
    textoAgregar: "Agregar al pedido",
    textoBotonPedido: "Enviar pedido por WhatsApp",
    mensajePedido: "Hola! Quiero hacer este pedido:",
    cierrePedido: "¿Me confirmás talles y cómo coordinamos?",
    pedirNombre: true,
    pedirTelefono: false,
    permitirCupones: true,
    textoSinStock: "Sin stock",
    textoArrepentimiento: "Si compraste por internet tenés 10 días corridos desde que recibiste el producto para arrepentirte, sin dar explicaciones (Res. 424/2020). Completá el formulario y te respondemos."
  };

  const design = {
    fondo: "#000000",
    superficie: "#0b0b0b",
    texto: "#ffffff",
    textoSecundario: "#b0b0b0",
    principal: "#d4af37",
    textoBoton: "#000000",
    crema: "#f4dec1",
    borde: "#2a2a2a",
    acento: "#001a4d",
    ofertas: "#e0493a",
    nuevo: "#2dff6b",
    whatsapp: "#25d366",
    fuenteTitulos: "Arial",
    fuenteTexto: "Arial",
    degradado: true,
    fondoImagen: "",
    fondoAnimado: "ninguno",
    videoFondo: "",
    videoFondoCelular: "",
    videoFondoPoster: "",
    videoFondoOscurecer: 55,
    radio: 16,
    anchoMaximo: 720,
    columnas: 2
  };

  return {
    version: 1,
    settings, design, categories, products, sizes, colors, banners, benefits, homeSections,
    navLinks, about, faqs, pages, coupons: [], orders: [], retractions: [],
    users: [], sessions: [], audit: [], counters: { order: 0, retraction: 0 }
  };
}

module.exports = { seed, slugify };
