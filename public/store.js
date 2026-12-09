// Tienda Kiki Calafate. Todo el contenido viene de window.__SITE__,
// que arma el servidor con lo que se carga en el panel de administración.
(function () {
  "use strict";
  var S = window.__SITE__ || {};
  var cfg = S.settings || {};
  var $ = function (sel, el) { return (el || document).querySelector(sel); };

  // ------------------------------------------------------------ utilidades
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  // Solo enlaces internos, http(s), mailto y wa.me.
  function safeUrl(u) {
    u = String(u || "").trim();
    if (/^(\/|#|https?:\/\/|mailto:|tel:)/i.test(u) && !/^\/\//.test(u)) return u;
    return "#";
  }
  function precio(n) { return "$" + Number(n || 0).toLocaleString("es-AR"); }
  function store(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null");
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { return null; }
  }
  function aviso(t) {
    var a = $("#aviso"); a.textContent = t; a.classList.add("visible");
    clearTimeout(aviso.t); aviso.t = setTimeout(function () { a.classList.remove("visible"); }, 2200);
  }
  // Texto simple con formato mínimo: párrafos, "- " listas, "## " títulos, tablas con "|".
  function formato(texto) {
    var lines = String(texto || "").split(/\r?\n/), out = [], list = null, table = null;
    function flush() {
      if (list) { out.push("<ul>" + list.join("") + "</ul>"); list = null; }
      if (table) {
        out.push("<table>" + table.map(function (r, i) {
          var tag = i === 0 ? "th" : "td";
          return "<tr>" + r.map(function (c) { return "<" + tag + ">" + esc(c.trim()) + "</" + tag + ">"; }).join("") + "</tr>";
        }).join("") + "</table>");
        table = null;
      }
    }
    lines.forEach(function (l) {
      var t = l.trim();
      if (/^\|.*\|$/.test(t)) {
        if (list) flush();
        if (/^\|[\s\-:|]+\|$/.test(t)) return;
        (table = table || []).push(t.slice(1, -1).split("|")); return;
      }
      if (/^[-•]\s+/.test(t)) { if (table) flush(); (list = list || []).push("<li>" + esc(t.replace(/^[-•]\s+/, "")) + "</li>"); return; }
      flush();
      if (!t) return;
      if (/^##\s+/.test(t)) out.push("<h3>" + esc(t.replace(/^##\s+/, "")) + "</h3>");
      else out.push("<p>" + esc(t) + "</p>");
    });
    flush();
    return out.join("");
  }

  // ------------------------------------------------------------ diseño
  var SYSTEM_FONTS = ["Arial", "Helvetica", "Georgia", "Verdana", "Tahoma", "Trebuchet MS", "Times New Roman", "Courier New", "sans-serif", "serif", "system-ui"];
  function aplicarDiseno(d) {
    d = d || {};
    var r = document.documentElement.style;
    var map = { fondo: "--fondo", superficie: "--superficie", texto: "--texto", textoSecundario: "--texto2", principal: "--dorado",
      textoBoton: "--texto-boton", crema: "--crema", borde: "--borde", acento: "--azul", ofertas: "--ofertas", nuevo: "--nuevo", whatsapp: "--wa" };
    Object.keys(map).forEach(function (k) { if (d[k]) r.setProperty(map[k], d[k]); });
    if (d.radio != null) r.setProperty("--radio", d.radio + "px");
    if (d.anchoMaximo) r.setProperty("--ancho", d.anchoMaximo + "px");
    if (d.columnas) r.setProperty("--cols", d.columnas);
    var fuentes = [];
    [["fuenteTitulos", "--fuente-titulos"], ["fuenteTexto", "--fuente-texto"]].forEach(function (f) {
      var nombre = (d[f[0]] || "").trim();
      if (!nombre) return;
      r.setProperty(f[1], '"' + nombre.replace(/"/g, "") + '", Arial, Helvetica, sans-serif');
      if (SYSTEM_FONTS.indexOf(nombre) === -1 && fuentes.indexOf(nombre) === -1) fuentes.push(nombre);
    });
    if (fuentes.length) {
      var l = document.createElement("link"); l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?" + fuentes.map(function (f) { return "family=" + encodeURIComponent(f).replace(/%20/g, "+") + ":wght@400;700"; }).join("&") + "&display=swap";
      document.head.appendChild(l);
    }
    document.body.classList.toggle("degradado", d.degradado !== false);
    var archivosFondo = { patagonia: "/fondo-patagonia.js", "patagonia-hora": "/fondo-patagonia.js", glaciar: "/fondo-glaciar.js", logo: "/fondo-logo.js", fitness: "/fondo-fitness.js", probador: "/fondo-fitness.js" };
    if (d.videoFondo || d.videoFondoCelular) { videoDeFondo(d); return; } // el video de fondo reemplaza a los fondos animados
    if (archivosFondo[d.fondoAnimado]) {
      var sc = document.createElement("script");
      sc.src = archivosFondo[d.fondoAnimado];
      if (d.fondoAnimado === "probador") sc.dataset.variante = "probador";
      if (d.fondoAnimado === "patagonia-hora") sc.dataset.variante = "hora";
      document.body.appendChild(sc);
    }
    if (d.fondoImagen) document.body.style.backgroundImage = (d.degradado !== false ? "linear-gradient(rgba(0,0,0,.6),rgba(0,0,0,.6)), " : "") + 'url("' + encodeURI(d.fondoImagen) + '")';
  }

  // Video de fondo: queda fijo detrás de toda la tienda, sin sonido y en bucle.
  // Primero se ve la foto (carga al instante) y el video se descarga recién
  // cuando la página terminó de cargar. Con ahorro de datos o "reducir
  // movimiento" queda solo la foto. Se pausa si la pestaña no está a la vista.
  function videoDeFondo(d) {
    var celular = window.matchMedia("(max-width: 700px)").matches;
    var src = (celular && d.videoFondoCelular) ? d.videoFondoCelular : (d.videoFondo || d.videoFondoCelular);
    var osc = Math.min(90, Math.max(0, d.videoFondoOscurecer == null ? 55 : Number(d.videoFondoOscurecer))) / 100;
    var cont = document.createElement("div");
    cont.className = "video-fondo"; cont.setAttribute("aria-hidden", "true");
    if (d.videoFondoPoster) cont.style.backgroundImage = 'url("' + encodeURI(safeUrl(d.videoFondoPoster)) + '")';
    cont.innerHTML = '<video muted loop playsinline preload="none" disablepictureinpicture' + (d.videoFondoPoster ? ' poster="' + esc(safeUrl(d.videoFondoPoster)) + '"' : "") + '></video>' +
      '<div class="video-fondo-capa" style="background:rgba(0,0,0,' + osc + ')"></div>';
    document.body.prepend(cont);
    var video = cont.querySelector("video");
    video.muted = true;
    var ahorro = navigator.connection && navigator.connection.saveData;
    if (ahorro || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { video.remove(); return; }
    video.addEventListener("playing", function () { cont.classList.add("reproduciendo"); });
    function cargar() {
      video.src = src; video.preload = "auto";
      var p = video.play(); if (p && p.catch) p.catch(function () { /* queda la foto */ });
    }
    if (document.readyState === "complete") setTimeout(cargar, 200);
    else window.addEventListener("load", function () { setTimeout(cargar, 200); }, { once: true });
    document.addEventListener("visibilitychange", function () {
      if (!video.src) return;
      if (document.hidden) video.pause(); else video.play().catch(function () {});
    });
  }

  // ------------------------------------------------------------ catálogo
  var cats = S.categories || [];
  var productos = S.products || [];
  function catById(id) { for (var i = 0; i < cats.length; i++) if (cats[i].id === id) return cats[i]; return null; }
  function catBySlug(s) { for (var i = 0; i < cats.length; i++) if (cats[i].slug === s) return cats[i]; return null; }
  function descendientes(id) {
    var out = [id];
    cats.forEach(function (c) { if (c.parentId === id) out = out.concat(descendientes(c.id)); });
    return out;
  }
  function productoById(id) { for (var i = 0; i < productos.length; i++) if (productos[i].id === id) return productos[i]; return null; }
  function fotoDe(p) {
    if (p.fotos && p.fotos.length) return p.fotos[0];
    var c = catById(p.categoriaId), g = 0;
    while (c && g++ < 10) { if (c.imagen) return c.imagen; c = catById(c.parentId); }
    return "";
  }
  function enOferta(p) { return p.precioAnterior != null && p.precioAnterior > p.precio; }
  function imgHtml(src, alt) {
    return src ? '<img src="' + esc(safeUrl(src)) + '" alt="' + esc(alt) + '" loading="lazy">' : '<span>' + esc(alt) + "</span>";
  }

  // Variantes: cada fila de p.talles es una combinación de talle y/o color con su stock y precio.
  function conColor(p) { return (p.talles || []).some(function (t) { return t.color; }); }
  // Colores que se muestran: solo los que tienen stock (si ninguno tiene, se muestran todos).
  function coloresConStock(p, lista) {
    var ok = lista.filter(function (c) { return (p.talles || []).some(function (t) { return t.color === c && t.disponible; }); });
    return ok.length ? ok : lista;
  }
  function varDe(p, talle, color) { return (p.talles || []).filter(function (t) { return t.nombre === (talle || "") && (t.color || "") === (color || ""); })[0] || null; }
  function precioLinea(l) { var p = productoById(l.productId); if (!p) return 0; var v = varDe(p, l.talle, l.color); return v && v.precio != null ? v.precio : p.precio; }
  function nombreVar(talle, color) { return [talle, color].filter(Boolean).join(" / "); }
  function hexColor(n) {
    var buscar = function (k) { var c = (S.colors || []).filter(function (x) { return x.nombre.toLowerCase() === k.toLowerCase(); })[0]; return c && c.hex ? c.hex : ""; };
    var hx = buscar(n);
    // Combinaciones (packs): "Blanco, gris y negro" -> círculo dividido con los tres colores.
    var partes = String(n || "").split(/\s*(?:,|\+|\/|\by\b)\s*/i).filter(Boolean);
    if (partes.length > 1) {
      var hs = partes.map(buscar);
      if (hs.every(Boolean)) { var paso = 100 / hs.length; return "conic-gradient(" + hs.map(function (h, i) { return h + " " + (i * paso) + "% " + ((i + 1) * paso) + "%"; }).join(", ") + ")"; }
    }
    return hx;
  }
  function unicos(arr, orden) {
    var u = []; arr.forEach(function (x) { if (x && u.indexOf(x) < 0) u.push(x); });
    return u.sort(function (a, b) { var ia = orden.indexOf(a), ib = orden.indexOf(b); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib); });
  }
  function tarjetaProducto(p) {
    var d = document.createElement("div");
    d.className = "tarjeta";
    var etiquetas = "";
    if (p.sinStock) etiquetas += '<span class="etiqueta agotado">' + esc(cfg.textoSinStock || "Sin stock") + "</span>";
    else {
      if (p.nuevo) etiquetas += '<span class="etiqueta nuevo">NUEVO</span>';
      if (enOferta(p)) etiquetas += '<span class="etiqueta oferta">-' + Math.round((1 - p.precio / p.precioAnterior) * 100) + "%</span>";
    }
    var tallesDisp = (p.talles || []);
    var elegirEnFicha = conColor(p) && tallesDisp.length > 1;
    // Texto del botón según lo que haya para elegir: color, talle o los dos.
    var nCol = unicos(tallesDisp.map(function (t) { return t.color; }), []).filter(Boolean).length;
    var nTal = unicos(tallesDisp.map(function (t) { return t.nombre; }), []).filter(Boolean).length;
    var textoElegir = nCol > 1 && nTal > 1 ? "Elegir color y talle" : nCol > 1 ? "Elegir color" : "Elegir talle";
    var select = "";
    if (tallesDisp.length > 1 && !p.sinStock && !elegirEnFicha) {
      select = '<select class="talle-select" aria-label="Talle de ' + esc(p.nombre) + '"><option value="">Elegí talle</option>' +
        tallesDisp.map(function (t) { return '<option value="' + esc(t.nombre) + '"' + (t.disponible ? "" : " disabled") + ">" + esc(t.nombre) + (t.disponible ? "" : " (sin stock)") + "</option>"; }).join("") + "</select>";
    }
    d.innerHTML =
      (etiquetas ? '<div class="etiquetas">' + etiquetas + "</div>" : "") +
      '<a class="imagen" href="/producto/' + esc(p.id) + '">' + imgHtml(fotoDe(p), p.nombre) + "</a>" +
      '<a class="nombre" href="/producto/' + esc(p.id) + '">' + esc(p.nombre) + "</a>" +
      '<div class="precio">' + precio(p.precio) + (enOferta(p) ? "<del>" + precio(p.precioAnterior) + "</del>" : "") + "</div>" +
      select +
      (conColor(p) ? '<div class="colores-mini">' + coloresConStock(p, unicos(tallesDisp.map(function (t) { return t.color; }), (S.colors || []).map(function (c) { return c.nombre; }))).slice(0, 8).map(function (c) {
        var hx = hexColor(c); return hx ? '<span title="' + esc(c) + '" style="background:' + hx + '"></span>' : ""; }).join("") + "</div>" : "") +
      '<button class="btn" type="button"' + (p.sinStock ? " disabled" : "") + ">" + esc(p.sinStock ? (cfg.textoSinStock || "Sin stock") : elegirEnFicha ? textoElegir : (cfg.textoAgregar || "Agregar al pedido")) + "</button>";
    var btn = d.querySelector("button");
    btn.onclick = function () {
      if (elegirEnFicha) { navegar("/producto/" + p.id); return; }
      var talle = "", color = "";
      if (tallesDisp.length === 1) { talle = tallesDisp[0].nombre; color = tallesDisp[0].color || ""; }
      else if (tallesDisp.length > 1) {
        var s = d.querySelector("select");
        talle = s.value;
        if (!talle) { s.focus(); aviso("Elegí un talle"); return; }
      }
      agregar(p, talle, 1, color);
    };
    return d;
  }

  // ------------------------------------------------------------ carrito
  var carrito = (store("kc_carrito") || []).filter(function (l) { return productoById(l.productId); });
  var cupon = null;
  function guardarCarrito() { store("kc_carrito", carrito); contador(); }
  function contador() {
    var n = carrito.reduce(function (s, l) { return s + l.cantidad; }, 0);
    var c = $("#contador-carrito");
    if (c) { c.textContent = n; c.classList.toggle("visible", n > 0); }
  }
  function agregar(p, talle, cant, color) {
    color = color || "";
    var v = varDe(p, talle, color);
    var l = carrito.filter(function (x) { return x.productId === p.id && x.talle === talle && (x.color || "") === color; })[0];
    var max = v && v.stock != null ? v.stock : 99;
    if ((l ? l.cantidad : 0) + cant > max) { aviso(max > 0 ? "Hay " + max + " disponible" + (max === 1 ? "" : "s") : "Sin stock"); return; }
    if (l) l.cantidad = Math.min(99, l.cantidad + cant); else carrito.push({ productId: p.id, talle: talle, color: color, cantidad: cant });
    guardarCarrito();
    aviso("Agregado: " + p.nombre + (talle || color ? " (" + nombreVar(talle, color) + ")" : ""));
  }
  function subtotal() {
    return carrito.reduce(function (s, l) { return s + precioLinea(l) * l.cantidad; }, 0);
  }
  function abrirPanel(id) { $(id).classList.add("abierto"); document.body.style.overflow = "hidden"; }
  function cerrarPaneles() {
    document.querySelectorAll(".panel").forEach(function (p) { p.classList.remove("abierto"); });
    document.body.style.overflow = "";
  }
  function dibujarCarrito(mensaje) {
    var cont = $("#lineas");
    cont.innerHTML = "";
    carrito.forEach(function (l, i) {
      var p = productoById(l.productId);
      var d = document.createElement("div");
      d.className = "linea-carrito";
      var pl = precioLinea(l);
      d.innerHTML = '<div class="info">' + esc(p.nombre) + (l.talle || l.color ? "<small>" + esc(nombreVar(l.talle, l.color)) + "</small>" : "") + "<small>" + precio(pl) + " c/u</small></div>" +
        '<div class="acciones"><button type="button" aria-label="Restar">−</button><span>' + l.cantidad + '</span><button type="button" aria-label="Sumar">+</button>' +
        "<strong>" + precio(pl * l.cantidad) + '</strong><button type="button">Quitar</button></div>';
      var b = d.querySelectorAll("button");
      b[0].onclick = function () { if (l.cantidad > 1) { l.cantidad--; } else { carrito.splice(i, 1); } guardarCarrito(); dibujarCarrito(); };
      b[1].onclick = function () { var v = varDe(p, l.talle, l.color); if (v && v.stock != null && l.cantidad >= v.stock) { aviso("No hay más stock"); return; } l.cantidad = Math.min(99, l.cantidad + 1); guardarCarrito(); dibujarCarrito(); };
      b[2].onclick = function () { carrito.splice(i, 1); guardarCarrito(); dibujarCarrito(); };
      cont.appendChild(d);
    });
    var extra = $("#carrito-extra");
    var sub = subtotal();
    if (cupon && cupon.subtotal !== sub) cupon = null; // si cambió el carrito, se vuelve a validar
    var desc = cupon ? cupon.descuento : 0;
    var h = "";
    if (mensaje) h += '<div class="caja ok" style="margin:0 0 14px">' + mensaje + "</div>";
    if (!carrito.length) {
      h += '<p class="vacio" style="padding:12px 0">Todavía no agregaste productos.</p>';
    } else {
      h += '<div class="totales">' +
        (desc ? "<span>Subtotal: " + precio(sub) + "</span><span>Cupón " + esc(cupon.codigo) + ": −" + precio(desc) + "</span>" : "") +
        '<span class="total">Total: ' + precio(sub - desc) + "</span></div>";
      if (S.hayCupones) {
        h += '<div class="cupon"><input id="cupon-codigo" placeholder="Cupón de descuento" aria-label="Cupón de descuento" value="' + esc(cupon ? cupon.codigo : "") + '"><button class="btn secundario" type="button" id="cupon-aplicar">Aplicar</button></div><div class="error" id="cupon-error"></div>';
      }
      var datos = store("kc_cliente") || {};
      if (cfg.pedirNombre || cfg.pedirTelefono) {
        h += '<div class="datos-cliente">' +
          (cfg.pedirNombre ? '<input id="cliente-nombre" autocomplete="name" placeholder="Tu nombre" aria-label="Tu nombre" value="' + esc(datos.nombre || "") + '">' : "") +
          (cfg.pedirTelefono ? '<input id="cliente-telefono" type="tel" autocomplete="tel" placeholder="Tu teléfono" aria-label="Tu teléfono" value="' + esc(datos.telefono || "") + '">' : "") +
          "</div>";
      }
      h += '<div class="error" id="pedido-error" style="margin-top:10px"></div>';
    }
    h += '<div class="acciones-carrito">' +
      (carrito.length ? '<button class="btn wa" type="button" id="enviar-pedido">' + esc(cfg.textoBotonPedido || "Enviar pedido por WhatsApp") + "</button>" : "") +
      '<button class="btn secundario" type="button" id="cerrar-carrito">Seguir viendo</button></div>';
    extra.innerHTML = h;
    $("#cerrar-carrito").onclick = cerrarPaneles;
    var ap = $("#cupon-aplicar");
    if (ap) ap.onclick = aplicarCupon;
    var env = $("#enviar-pedido");
    if (env) env.onclick = enviarPedido;
  }
  function api(url, body) {
    return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "Error"); return j; }); });
  }
  function aplicarCupon() {
    var codigo = $("#cupon-codigo").value.trim();
    var err = $("#cupon-error");
    if (!codigo) { cupon = null; dibujarCarrito(); return; }
    var sub = subtotal();
    api("/api/coupon", { codigo: codigo, subtotal: sub }).then(function (r) {
      cupon = { codigo: r.codigo, descuento: r.descuento, subtotal: sub }; dibujarCarrito();
    }).catch(function (e) { cupon = null; err.textContent = e.message; });
  }
  function enviarPedido() {
    var nombre = $("#cliente-nombre") ? $("#cliente-nombre").value.trim() : "";
    var tel = $("#cliente-telefono") ? $("#cliente-telefono").value.trim() : "";
    var err = $("#pedido-error");
    if (cfg.pedirNombre && !nombre) { err.textContent = "Escribí tu nombre para que sepamos de quién es el pedido."; $("#cliente-nombre").focus(); return; }
    if (cfg.pedirTelefono && !tel) { err.textContent = "Escribí tu teléfono."; $("#cliente-telefono").focus(); return; }
    store("kc_cliente", { nombre: nombre, telefono: tel });
    var btn = $("#enviar-pedido"); btn.disabled = true; btn.textContent = "Enviando…";
    // Se abre la ventana antes de esperar al servidor para que el navegador no la bloquee.
    var w = null;
    try { w = window.open("", "_blank"); } catch (e) { w = null; }
    api("/api/orders", { cliente: { nombre: nombre, telefono: tel }, items: carrito, cupon: cupon ? cupon.codigo : "" }).then(function (r) {
      var t = (cfg.mensajePedido || "Hola! Quiero hacer este pedido:") + "\n";
      t += "Pedido " + r.numero + "\n";
      // "Talle único" no es una elección: no se muestra ni se pide confirmar.
      var talleUnico = function (x) { return !x || /^\s*(talle\s+)?([úu]nico|u|tu|t\.?\s*u\.?)\s*$/i.test(x); };
      var hayTalles = false;
      r.items.forEach(function (i) {
        var talle = talleUnico(i.talle) ? "" : i.talle;
        if (talle) hayTalles = true;
        t += "- " + i.cantidad + " x " + i.nombre + (talle || i.color ? " (" + nombreVar(talle ? "talle " + talle : "", i.color) + ")" : "") + " (" + precio(i.precio * i.cantidad) + ")\n";
      });
      if (r.descuento) t += "Subtotal: " + precio(r.subtotal) + "\nCupón " + r.cupon + ": −" + precio(r.descuento) + "\n";
      t += "Total: " + precio(r.total) + "\n";
      if (nombre) t += "Nombre: " + nombre + "\n";
      if (tel) t += "Teléfono: " + tel + "\n";
      if (cfg.cierrePedido) {
        var cierre = cfg.cierrePedido;
        // Sin talles para elegir: "¿Me confirmás talles y cómo coordinamos?" → "¿Cómo coordinamos?"
        if (!hayTalles) cierre = cierre.replace(/(me\s+)?confirm[áa]s\s+(los\s+)?talles?\s+y\s+/i, "").replace(/¿\s*([a-záéíóúñ])/i, function (m, c) { return "¿" + c.toUpperCase(); });
        t += cierre;
      }
      var url = "https://wa.me/" + String(cfg.whatsapp || "").replace(/\D/g, "") + "?text=" + encodeURIComponent(t);
      carrito = []; cupon = null; guardarCarrito();
      dibujarCarrito("¡Listo! Tu pedido <strong>" + esc(r.numero) + '</strong> quedó registrado. Si WhatsApp no se abrió, <a href="' + esc(url) + '" target="_blank" rel="noopener">tocá acá para enviarlo</a>.');
      if (w && !w.closed) w.location.href = url; else window.location.href = url;
    }).catch(function (e) {
      if (w) w.close();
      btn.disabled = false; btn.textContent = cfg.textoBotonPedido || "Enviar pedido por WhatsApp";
      err.textContent = e.message;
    });
  }

  // ------------------------------------------------------------ estructura fija
  function waUrl(texto) { return "https://wa.me/" + String(cfg.whatsapp || "").replace(/\D/g, "") + (texto ? "?text=" + encodeURIComponent(texto) : ""); }
  function linksZona(z) { return (S.navLinks || []).filter(function (l) { return l.zona === z; }); }
  function linkHtml(l) {
    var u = safeUrl(l.url), ext = /^https?:/i.test(u);
    return '<a href="' + esc(u) + '"' + (ext ? ' target="_blank" rel="noopener"' : "") + ">" + esc(l.etiqueta) + "</a>";
  }
  function dibujarCabecera() {
    var logo = cfg.logo ? '<img src="' + esc(safeUrl(cfg.logo)) + '" alt="' + esc(cfg.nombreTienda) + '">' : '<span class="logo-texto">' + esc(cfg.nombreTienda) + "</span>";
    $("#cabecera").innerHTML =
      '<a class="logo-link" href="/" aria-label="' + esc(cfg.nombreTienda) + ', inicio">' + logo + "</a>" +
      '<div class="iconos">' +
      (cfg.whatsapp ? '<a class="icono whatsapp" href="' + esc(waUrl()) + '" target="_blank" rel="noopener" aria-label="WhatsApp"><svg viewBox="0 0 24 24" width="24" height="24" fill="#ffffff" aria-hidden="true"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg></a>' : "") +
      '<button class="icono" type="button" id="abrir-carrito" aria-label="Carrito">&#128722;<span class="contador" id="contador-carrito"></span></button>' +
      '<button class="icono" type="button" id="abrir-menu" aria-label="Menú">&#9776;</button></div>';
    $("#abrir-carrito").onclick = function () { dibujarCarrito(); abrirPanel("#carrito-panel"); };
    $("#abrir-menu").onclick = function () { dibujarMenu(); abrirPanel("#menu-panel"); };
    contador();
  }
  function dibujarMenu() {
    var raices = cats.filter(function (c) { return !c.parentId; });
    $("#menu-cuerpo").innerHTML = '<div class="menu-lista">' +
      '<a href="/">Inicio</a>' + linksZona("menu").map(linkHtml).join("") +
      (raices.length ? "<h4>CATEGORÍAS</h4>" + raices.map(function (c) { return '<a href="/productos?categoria=' + encodeURIComponent(c.slug) + '">' + esc(c.nombre) + "</a>"; }).join("") : "") +
      '</div><div class="acciones-carrito"><button class="btn secundario" type="button" id="cerrar-menu">Cerrar</button></div>';
    $("#cerrar-menu").onclick = cerrarPaneles;
  }
  function dibujarPie() {
    var redes = [["instagram", "Instagram"], ["facebook", "Facebook"], ["tiktok", "TikTok"]].filter(function (r) { return cfg[r[0]]; })
      .map(function (r) {
        var v = String(cfg[r[0]]).trim(), u;
        if (/^https?:/i.test(v)) u = v;
        else if (/^(www\.)?[a-z]+\.com\//i.test(v)) u = "https://" + v; // pegaron el link sin https://
        else {
          var usuario = v.replace(/^@/, "").replace(/^\/+|\/+$/g, "");
          // TikTok necesita la arroba en el link: tiktok.com/@usuario
          u = "https://www." + r[0] + ".com/" + (r[0] === "tiktok" ? "@" : "") + usuario;
        }
        return '<a href="' + esc(safeUrl(u)) + '" target="_blank" rel="noopener">' + r[1] + "</a>";
      }).join("");
    var enl = linksZona("footer"), leg = linksZona("legales");
    $("#pie").innerHTML =
      (cfg.logoPie ? '<img class="logo-pie" src="' + esc(safeUrl(cfg.logoPie)) + '" alt="' + esc(cfg.nombreTienda) + '">' : "") +
      (cfg.lema ? '<div class="lema">' + esc(cfg.lema) + "</div>" : "") +
      (enl.length ? "<h4>ENLACES</h4>" + enl.map(linkHtml).join("") : "") +
      "<h4>CONTACTO</h4>" +
      (cfg.email ? '<a href="mailto:' + esc(cfg.email) + '">' + esc(cfg.email) + "</a>" : "") +
      (cfg.whatsapp && cfg.horarios ? '<a href="' + esc(waUrl()) + '" target="_blank" rel="noopener">' + esc(cfg.horarios) + "</a>" : (cfg.horarios ? '<span class="dato">' + esc(cfg.horarios) + "</span>" : "")) +
      (cfg.direccion ? '<span class="dato">' + esc(cfg.direccion) + "</span>" : "") +
      redes +
      (leg.length ? '<div class="legales">' + leg.map(linkHtml).join("") + "</div>" : "") +
      '<div class="copy">' + esc(cfg.copyright) + (cfg.notaPie ? "\n" + esc(cfg.notaPie) : "") + "</div>";
  }

  // ------------------------------------------------------------ secciones
  var estado = { categoria: "", oferta: false, q: "" };

  function seccionTitulo(texto, link) {
    return '<div class="encabezado-seccion"><h2 class="titulo">' + esc(texto) + "</h2>" + (link ? '<a href="' + esc(link) + '">Ver todos →</a>' : "") + "</div>";
  }
  function bannerHtml(b) {
    if (!b) return "";
    var style = b.imagen ? ' style="background-image:url(&quot;' + esc(encodeURI(safeUrl(b.imagen))) + '&quot;)"' : "";
    var tag = b.link ? "a" : "div";
    return "<" + tag + ' class="banner' + (b.imagen ? " con-imagen" : "") + '"' + (b.link ? ' href="' + esc(safeUrl(b.link)) + '"' : "") + style + ">" +
      (b.titulo ? '<div class="banner-texto">' + esc(b.titulo) + (b.subtitulo ? "<small>" + esc(b.subtitulo) + "</small>" : "") + "</div>" : "") +
      "</" + tag + ">";
  }
  function beneficiosHtml() {
    var b = S.benefits || [];
    if (!b.length) return "";
    return '<section class="beneficios">' + b.map(function (x) {
      var inner = '<div class="circulo">' + esc(x.icono) + "</div><div><strong>" + esc(x.titulo) + "</strong><span>" + esc(x.texto) + "</span></div>";
      var href = "";
      if (x.accion === "whatsapp" && cfg.whatsapp) href = waUrl(x.mensaje || "");
      else if (x.accion === "link" && x.link) href = safeUrl(x.link);
      if (!href || href === "#") return '<div class="beneficio">' + inner + "</div>";
      var ext = /^https?:/i.test(href);
      return '<a class="beneficio con-link" href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener"' : "") + ">" + inner + '<span class="flecha-ben" aria-hidden="true">›</span></a>';
    }).join("") + "</section>";
  }
  function categoriasNodo(titulo) {
    var lista = cats.filter(function (c) { return c.destacada; });
    if (!lista.length) lista = cats.filter(function (c) { return !c.parentId; });
    var wrap = document.createElement("div");
    wrap.innerHTML = seccionTitulo(titulo || "Categorías");
    var g = document.createElement("div"); g.className = "grilla";
    lista.forEach(function (c) {
      var a = document.createElement("a");
      a.className = "tarjeta"; a.href = "/productos?categoria=" + encodeURIComponent(c.slug);
      a.innerHTML = '<div class="imagen">' + imgHtml(c.imagen, c.nombre) + '</div><div class="nombre">' + esc(c.nombre) + "</div>";
      g.appendChild(a);
    });
    wrap.appendChild(g);
    return wrap;
  }
  function filtrar(lista) {
    var ids = estado.categoria ? descendientes(estado.categoria) : null;
    var q = estado.q.toLowerCase();
    return lista.filter(function (p) {
      if (ids && ids.indexOf(p.categoriaId) === -1) return false;
      if (estado.oferta && !enOferta(p)) return false;
      if (q) {
        var c = catById(p.categoriaId);
        if ((p.nombre + " " + (p.codigo || "") + " " + (c ? c.nombre : "") + " " + (p.descripcion || "")).toLowerCase().indexOf(q) === -1) return false;
      }
      return true;
    });
  }
  function catalogoNodo(titulo, conFiltros) {
    var wrap = document.createElement("div");
    wrap.innerHTML = '<h2 class="titulo" id="productos-titulo">' + esc(titulo || "Productos") + '</h2><div class="filtros"></div><div class="grilla"></div><div class="vacio" style="display:none">No encontramos productos con esa búsqueda.</div>';
    var fil = wrap.querySelector(".filtros"), grid = wrap.querySelector(".grilla"), vacio = wrap.querySelector(".vacio");
    function dibujar() {
      if (conFiltros !== false) {
        var con = cats.filter(function (c) {
          var ids = descendientes(c.id);
          return productos.some(function (p) { return ids.indexOf(p.categoriaId) !== -1; });
        });
        var actual = catById(estado.categoria);
        // Se muestran las categorías principales y, si hay una elegida, sus subcategorías.
        var visibles = con.filter(function (c) {
          return !c.parentId || (actual && (c.parentId === actual.id || c.parentId === actual.parentId));
        });
        fil.innerHTML = "";
        [{ id: "", nombre: "Todas" }].concat(visibles).forEach(function (c) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "filtro" + (c.id === estado.categoria && !estado.oferta ? " activo" : "");
          b.textContent = c.nombre;
          b.onclick = function () { estado.categoria = c.id; estado.oferta = false; dibujar(); };
          fil.appendChild(b);
        });
        if (productos.some(enOferta)) {
          var o = document.createElement("button"); o.type = "button";
          o.className = "filtro" + (estado.oferta ? " activo" : ""); o.textContent = "Ofertas";
          o.onclick = function () { estado.oferta = !estado.oferta; dibujar(); };
          fil.appendChild(o);
        }
      } else fil.style.display = "none";
      var lista = filtrar(productos);
      grid.innerHTML = "";
      lista.forEach(function (p) { grid.appendChild(tarjetaProducto(p)); });
      vacio.style.display = lista.length ? "none" : "block";
    }
    wrap.redibujar = dibujar;
    dibujar();
    return wrap;
  }
  function listaCorta(titulo, lista, link, limite) {
    lista = lista.slice(0, limite || 6);
    if (!lista.length) return null;
    var wrap = document.createElement("div");
    wrap.innerHTML = seccionTitulo(titulo, link);
    var g = document.createElement("div"); g.className = "grilla";
    lista.forEach(function (p) { g.appendChild(tarjetaProducto(p)); });
    wrap.appendChild(g);
    return wrap;
  }
  function faqHtml(titulo) {
    var f = S.faqs || [];
    if (!f.length) return "";
    return (titulo ? '<h2 class="titulo">' + esc(titulo) + "</h2>" : "") + '<div class="faq">' + f.map(function (x) {
      return "<details><summary>" + esc(x.pregunta) + '</summary><div class="respuesta">' + formato(x.respuesta) + "</div></details>";
    }).join("") + "</div>";
  }
  function nodo(html) { var d = document.createElement("div"); d.innerHTML = html; return d; }

  // Video de portada: ancho completo, sin sonido, en bucle. Para no poner lenta la página
  // se muestra primero la foto de portada y el video se carga recién cuando la página
  // terminó de cargar y la sección está a la vista. Si el teléfono tiene activado el
  // ahorro de datos o el usuario pidió "reducir movimiento", queda solo la foto.
  function videoNodo(s) {
    var celular = window.matchMedia("(max-width: 700px)").matches;
    var src = (celular && s.videoCelular) ? s.videoCelular : (s.video || s.videoCelular);
    if (!src && !s.poster) return null;
    var alto = Math.min(100, Math.max(30, Number(s.alto) || 70));
    var osc = Math.min(80, Math.max(0, Number(s.oscurecer) || 0)) / 100;
    var sec = document.createElement("section");
    sec.className = "hero-video";
    sec.style.setProperty("--alto", alto);
    if (s.poster) sec.style.backgroundImage = 'url("' + encodeURI(safeUrl(s.poster)) + '")';
    var link = s.botonLink ? safeUrl(s.botonLink) : "";
    sec.innerHTML = (src ? '<video muted loop playsinline preload="none" disablepictureinpicture aria-hidden="true"' + (s.poster ? ' poster="' + esc(safeUrl(s.poster)) + '"' : "") + "></video>" : "") +
      '<div class="hero-capa" style="background:linear-gradient(to top, rgba(0,0,0,' + Math.min(.9, osc + .35) + '), rgba(0,0,0,' + osc + ') 60%)"></div>' +
      (s.titulo || s.subtitulo || s.botonTexto ? '<div class="hero-texto">' +
        (s.titulo ? "<h2>" + esc(s.titulo) + "</h2>" : "") + (s.subtitulo ? "<p>" + esc(s.subtitulo) + "</p>" : "") +
        (s.botonTexto ? '<a class="btn" href="' + esc(link || "/productos") + '"' + (/^https?:/i.test(link) ? ' target="_blank" rel="noopener"' : "") + ">" + esc(s.botonTexto) + "</a>" : "") +
        "</div>" : "");
    var video = sec.querySelector("video");
    if (!video) return sec;
    video.muted = true; // necesario para que el navegador permita la reproducción automática
    var ahorro = navigator.connection && navigator.connection.saveData;
    var quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (ahorro || quieto) { video.remove(); return sec; }
    var cargado = false;
    function cargar() {
      if (cargado) return; cargado = true;
      video.src = src; video.preload = "auto";
      var p = video.play(); if (p && p.catch) p.catch(function () { /* si el navegador no deja, queda la foto */ });
    }
    function cuandoCargue(fn) { if (document.readyState === "complete") setTimeout(fn, 150); else window.addEventListener("load", function () { setTimeout(fn, 150); }, { once: true }); }
    video.addEventListener("playing", function () { sec.classList.add("reproduciendo"); });
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!document.body.contains(sec)) { io.disconnect(); return; }
          if (e.isIntersecting) { cuandoCargue(function () { cargar(); if (video.paused && cargado) video.play().catch(function () {}); }); }
          else if (cargado) video.pause();
        });
      }, { threshold: 0.15 });
      io.observe(sec);
    } else cuandoCargue(cargar);
    return sec;
  }

  // ------------------------------------------------------------ páginas
  var catalogoActivo = null;
  function vistaInicio(v) {
    var secs = S.homeSections || [];
    for (var i = 0; i < secs.length; i++) {
      var s = secs[i], el = null;
      if (s.tipo === "beneficios") el = nodo(beneficiosHtml());
      else if (s.tipo === "banner") {
        var b = (S.banners || []).filter(function (x) { return x.id === s.bannerId; })[0];
        if (!b) continue;
        if (s.ancho === "mitad") {
          var fila = '<div class="banner-fila">' + bannerHtml(b);
          var sig = secs[i + 1];
          if (sig && sig.tipo === "banner" && sig.ancho === "mitad") {
            var b2 = (S.banners || []).filter(function (x) { return x.id === sig.bannerId; })[0];
            if (b2) { fila += bannerHtml(b2); i++; }
          }
          el = nodo(fila + "</div>");
        } else el = nodo(bannerHtml(b));
      }
      else if (s.tipo === "categorias") el = categoriasNodo(s.titulo);
      else if (s.tipo === "catalogo") { el = catalogoNodo(s.titulo); catalogoActivo = el; }
      else if (s.tipo === "nuevos") el = listaCorta(s.titulo || "Productos nuevos", productos.filter(function (p) { return p.nuevo; }), "/productos", s.limite);
      else if (s.tipo === "destacados") el = listaCorta(s.titulo || "Destacados", productos.filter(function (p) { return p.destacado; }), "/productos", s.limite);
      else if (s.tipo === "ofertas") el = listaCorta(s.titulo || "Ofertas", productos.filter(enOferta), "/productos?oferta=true", s.limite);
      else if (s.tipo === "texto") el = nodo((s.titulo ? '<h2 class="titulo">' + esc(s.titulo) + "</h2>" : "") + '<div class="texto-libre">' + formato(s.texto) + "</div>");
      else if (s.tipo === "faq") el = nodo(faqHtml(s.titulo));
      else if (s.tipo === "video") el = videoNodo(s);
      if (el) v.appendChild(el);
    }
  }
  function vistaProductos(v, params) {
    var c = catBySlug(params.get("categoria") || "");
    estado.categoria = c ? c.id : "";
    estado.oferta = params.get("oferta") === "true";
    if (params.get("q") != null) { estado.q = params.get("q"); $("#buscar").value = estado.q; }
    catalogoActivo = catalogoNodo(c ? c.nombre : (estado.oferta ? "Ofertas" : "Catálogo"));
    v.appendChild(catalogoActivo);
    document.title = (c ? c.nombre + " | " : "") + (cfg.nombreTienda || "");
  }
  function vistaProducto(v, id) {
    var p = productoById(id);
    if (!p) return vista404(v);
    document.title = p.nombre + " | " + (cfg.nombreTienda || "");
    var fotos = p.fotos && p.fotos.length ? p.fotos : [fotoDe(p)].filter(Boolean);
    var c = catById(p.categoriaId);
    var tals = unicos((p.talles || []).map(function (t) { return t.nombre; }), S.sizes || []);
    var cols = coloresConStock(p, unicos((p.talles || []).map(function (t) { return t.color; }), (S.colors || []).map(function (x) { return x.nombre; })));
    var d = document.createElement("div");
    d.innerHTML = '<a class="volver" href="' + (c ? "/productos?categoria=" + encodeURIComponent(c.slug) : "/productos") + '">← ' + esc(c ? c.nombre : "Catálogo") + "</a>" +
      '<div class="detalle"><div class="det-galeria">' +
        '<div class="miniaturas"></div>' +
        '<div class="galeria-principal"><div class="gal-slide"></div>' +
          '<button type="button" class="gal-flecha gal-prev" aria-label="Anterior">‹</button><button type="button" class="gal-flecha gal-next" aria-label="Siguiente">›</button>' +
          '<div class="gal-puntos"></div></div></div>' +
      '<div class="det-info">' +
        "<h1>" + esc(p.nombre) + "</h1>" + (p.codigo ? '<div class="codigo">Código ' + esc(p.codigo) + "</div>" : "") +
        '<div class="detalle-precio">' + precio(p.precio) + (enOferta(p) ? "<del>" + precio(p.precioAnterior) + "</del>" : "") + "</div>" +
        (cols.length ? '<div class="det-etiqueta">Color: <strong id="color-elegido">Elegí</strong></div><div class="colores-botones">' + cols.map(function (c) {
          var hx = hexColor(c), fc = (p.fotosColor || {})[c];
          var btn = fc ? '<button type="button" class="con-foto" data-color="' + esc(c) + '" title="' + esc(c) + '" aria-label="' + esc(c) + '">' + imgHtml(fc, c) + "</button>"
            : '<button type="button" data-color="' + esc(c) + '" title="' + esc(c) + '" aria-label="' + esc(c) + '"' + (hx ? ' class="swatch" style="background:' + hx + '"' : "") + ">" + (hx ? "" : esc(c)) + "</button>";
          return '<div class="opcion">' + btn + '<small class="op-nombre">' + esc(c) + '</small><small class="op-cant" data-cant-color="' + esc(c) + '"></small></div>';
        }).join("") + "</div>" : "") +
        (tals.length ? '<div class="det-etiqueta">Talle: <strong id="talle-elegido">Elegí</strong></div><div class="talles-botones">' + tals.map(function (t) { return '<div class="opcion"><button type="button" data-talle="' + esc(t) + '">' + esc(t) + '</button><small class="op-cant" data-cant-talle="' + esc(t) + '"></small></div>'; }).join("") + "</div>" : "") +
        '<div class="stock-detalle" id="stock-detalle"></div>' +
        (p.sinStock ? "" : '<div class="cantidad-detalle"><span>Cantidad</span><div class="cant-control"><button type="button" data-q="-1" aria-label="Restar">−</button><span id="cant-detalle">1</span><button type="button" data-q="1" aria-label="Sumar">+</button></div></div>') +
        '<button class="btn" type="button" id="agregar-detalle" style="width:100%;padding:14px;font-size:16px"' + (p.sinStock ? " disabled" : "") + ">" + esc(p.sinStock ? (cfg.textoSinStock || "Sin stock") : (cfg.textoAgregar || "Agregar al pedido")) + "</button>" +
      "</div>" +
      (p.descripcion ? '<div class="descripcion texto-libre"><h2>Descripción</h2>' + formato(p.descripcion) + "</div>" : "") +
      "</div>";
    var talle = tals.length === 1 ? tals[0] : "", color = cols.length === 1 ? cols[0] : "", cant = 1;
    // Galería tipo carrusel: fotos y videos. El video de un color va justo después de la foto de ese color
    // y, con un color elegido, solo se ven los videos de ese color (y los que no tienen color).
    var galeria = (function () {
      var fc = p.fotosColor || {}, vids = p.videos || [], slides = [], actual = 0;
      var cont = d.querySelector(".galeria-principal"), caja = cont.querySelector(".gal-slide"), minis = d.querySelector(".miniaturas");
      var armar = function () {
        slides = fotos.map(function (f) { return { tipo: "img", src: f }; });
        vids.forEach(function (v) {
          if (color && v.color && v.color !== color) return;
          var s = { tipo: "video", src: v.url, poster: v.poster || "", color: v.color || "" };
          var i = v.color && fc[v.color] ? slides.map(function (x) { return x.src; }).indexOf(fc[v.color]) : -1;
          if (i >= 0) slides.splice(i + 1, 0, s); else slides.push(s);
        });
      };
      var ir = function (i) {
        if (!slides.length) return;
        actual = (i + slides.length) % slides.length;
        var s = slides[actual];
        caja.innerHTML = s.tipo === "video"
          ? '<video src="' + esc(safeUrl(s.src)) + '"' + (s.poster ? ' poster="' + esc(safeUrl(s.poster)) + '"' : "") + ' controls muted loop playsinline autoplay preload="metadata"></video>'
          : imgHtml(s.src, p.nombre);
        var vv = caja.querySelector("video"); if (vv) { vv.muted = true; var pr = vv.play(); if (pr && pr.catch) pr.catch(function () {}); }
        minis.querySelectorAll("button").forEach(function (b, k) { b.classList.toggle("activa", k === actual); });
        cont.querySelectorAll(".gal-puntos span").forEach(function (b, k) { b.classList.toggle("on", k === actual); });
      };
      var render = function () {
        armar();
        var varias = slides.length > 1;
        minis.innerHTML = varias ? slides.map(function (s, i) {
          return '<button type="button" aria-label="' + (s.tipo === "video" ? "Video" : "Foto " + (i + 1)) + '">' +
            (s.tipo === "video" ? (s.poster ? imgHtml(s.poster, "Video") : '<span class="mini-video"></span>') + '<span class="play">▶</span>' : imgHtml(s.src, p.nombre)) + "</button>";
        }).join("") : "";
        minis.style.display = varias ? "" : "none";
        cont.querySelectorAll(".gal-flecha").forEach(function (b) { b.style.display = varias ? "" : "none"; });
        cont.querySelector(".gal-puntos").innerHTML = varias ? slides.map(function () { return "<span></span>"; }).join("") : "";
        minis.querySelectorAll("button").forEach(function (b, i) { b.onclick = function () {
          // Tocar la foto de un color elige ese color.
          var s = slides[i], col = s.tipo === "img" ? Object.keys(fc).filter(function (k) { return fc[k] === s.src && cols.indexOf(k) >= 0; })[0] : null;
          if (col && col !== color) { var cb = d.querySelector('[data-color="' + col.replace(/"/g, "") + '"]'); if (cb) { cb.click(); return; } }
          ir(i);
        }; });
        ir(Math.min(actual, slides.length - 1));
      };
      cont.querySelector(".gal-prev").onclick = function () { ir(actual - 1); };
      cont.querySelector(".gal-next").onclick = function () { ir(actual + 1); };
      var x0 = null;
      cont.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
      cont.addEventListener("touchend", function (e) {
        if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
        if (Math.abs(dx) > 40) ir(actual + (dx < 0 ? 1 : -1));
      });
      return {
        render: render,
        colorElegido: function () {
          render();
          var i = fc[color] ? slides.map(function (x) { return x.src; }).indexOf(fc[color]) : -1;
          if (i >= 0) ir(i); else ir(0);
        }
      };
    })();
    var maxCant = function () { var x = varDe(p, talle, color); return x && x.stock != null ? Math.max(1, x.stock) : 99; };
    var pintarCant = function () { cant = Math.max(1, Math.min(cant, maxCant())); var c = d.querySelector("#cant-detalle"); if (c) c.textContent = cant; };
    var pintar = function () {
      d.querySelectorAll("[data-talle]").forEach(function (b) {
        var t = b.dataset.talle, ok = p.talles.some(function (x) { return x.nombre === t && (!color || (x.color || "") === color) && x.disponible; });
        b.classList.toggle("activo", t === talle); b.disabled = !ok && !!color; b.classList.toggle("agotado", !ok);
      });
      d.querySelectorAll("[data-color]").forEach(function (b) {
        var c = b.dataset.color, ok = p.talles.some(function (x) { return (x.color || "") === c && (!talle || x.nombre === talle) && x.disponible; });
        b.classList.toggle("activo", c === color); b.classList.toggle("agotado", !ok);
      });
      var ce = d.querySelector("#color-elegido"); if (ce) ce.textContent = color || "Elegí";
      var te = d.querySelector("#talle-elegido"); if (te) te.textContent = talle || "Elegí";
      // Cantidad disponible debajo de cada color y de cada talle (solo si el producto controla stock).
      var cuenta = function (f) { var n = 0, hay = false; p.talles.forEach(function (x) { if (f(x) && x.stock != null) { hay = true; n += x.stock; } }); return hay ? n : null; };
      var txt = function (n) { return n == null ? "" : n > 0 ? n + (n === 1 ? " disponible" : " disponibles") : "Agotado"; };
      d.querySelectorAll("[data-cant-color]").forEach(function (el) { var c = el.dataset.cantColor; el.textContent = txt(cuenta(function (x) { return (x.color || "") === c && (!talle || x.nombre === talle); })); });
      d.querySelectorAll("[data-cant-talle]").forEach(function (el) { var t = el.dataset.cantTalle; el.textContent = tals.length > 1 ? txt(cuenta(function (x) { return x.nombre === t && (!color || (x.color || "") === color); })) : ""; });
      var v = varDe(p, talle, color), sd = d.querySelector("#stock-detalle"), btn = d.querySelector("#agregar-detalle");
      if (v) {
        d.querySelector(".detalle-precio").innerHTML = precio(v.precio != null ? v.precio : p.precio) + (enOferta(p) && v.precio === p.precio ? "<del>" + precio(p.precioAnterior) + "</del>" : "");
        sd.textContent = v.disponible ? (v.stock != null ? (v.stock === 1 ? "Queda 1 disponible" : "Hay " + v.stock + " disponibles") : "") : (cfg.textoSinStock || "Sin stock");
        btn.disabled = !v.disponible;
        btn.textContent = v.disponible ? (cfg.textoAgregar || "Agregar al pedido") : (cfg.textoSinStock || "Sin stock");
      } else { sd.textContent = ""; if (!p.sinStock) { btn.disabled = false; btn.textContent = cfg.textoAgregar || "Agregar al pedido"; } }
      pintarCant();
    };
    d.querySelectorAll("[data-q]").forEach(function (b) { b.onclick = function () {
      var m = maxCant(), n = cant + Number(b.dataset.q);
      if (n > m) aviso(m === 1 ? "Queda 1 disponible" : "Hay " + m + " disponibles");
      cant = n; pintarCant();
    }; });
    d.querySelectorAll("[data-talle]").forEach(function (b) { b.onclick = function () { talle = b.dataset.talle; pintar(); }; });
    d.querySelectorAll("[data-color]").forEach(function (b) { b.onclick = function () {
      color = b.dataset.color; pintar();
      galeria.colorElegido();
    }; });
    pintar();
    if (color && (p.fotosColor || {})[color]) setTimeout(function () { var b = d.querySelector('[data-color="' + color.replace(/"/g, "") + '"]'); if (b) b.click(); }, 0);
    galeria.render();
    d.querySelector("#agregar-detalle").onclick = function () {
      if (tals.length && !talle) { aviso("Elegí un talle"); return; }
      if (cols.length && !color) { aviso("Elegí un color"); return; }
      if (p.talles.length && !varDe(p, talle, color)) { aviso("Esa combinación no está disponible"); return; }
      agregar(p, talle, cant, color);
    };
    v.appendChild(d);
  }
  function vistaNosotros(v) {
    document.title = "Nosotros | " + (cfg.nombreTienda || "");
    var bloques = S.about || [];
    var h = '<h1 class="titulo">Nosotros</h1>';
    var lado = 0;
    bloques.forEach(function (b) {
      var tieneTexto = b.titulo || b.texto;
      if (b.imagen && !tieneTexto) { h += '<div class="bloque-nosotros solo-imagen"><img src="' + esc(safeUrl(b.imagen)) + '" alt=""></div>'; return; }
      h += '<div class="bloque-nosotros' + (b.imagen && lado++ % 2 ? " invertido" : "") + '">' +
        (b.imagen ? '<img src="' + esc(safeUrl(b.imagen)) + '" alt="' + esc(b.titulo) + '">' : "") +
        '<div class="texto">' + (b.titulo ? "<h2>" + esc(b.titulo) + "</h2>" : "") + '<div class="texto-libre" style="padding:0">' + formato(b.texto) + "</div></div></div>";
    });
    v.innerHTML = h;
  }
  function vistaFaq(v) { document.title = "Preguntas frecuentes | " + (cfg.nombreTienda || ""); v.innerHTML = '<h1 class="titulo">Preguntas frecuentes</h1>' + (faqHtml("") || '<p class="vacio">Todavía no hay preguntas cargadas.</p>'); }
  function vistaContacto(v) {
    document.title = "Contacto | " + (cfg.nombreTienda || "");
    v.innerHTML = '<h1 class="titulo">Contacto</h1><div class="caja">' +
      (cfg.horarios ? "<p>" + esc(cfg.horarios) + "</p>" : "") +
      (cfg.direccion ? "<p>" + esc(cfg.direccion) + "</p>" : "") +
      (cfg.email ? '<p><a href="mailto:' + esc(cfg.email) + '">' + esc(cfg.email) + "</a></p>" : "") +
      "</div>" +
      (cfg.whatsapp ? '<div style="padding:0 16px"><a class="btn wa" style="width:100%;padding:14px" href="' + esc(waUrl("Hola! Tengo una consulta.")) + '" target="_blank" rel="noopener">Escribinos por WhatsApp</a></div>' : "");
  }
  function vistaArrepentimiento(v) {
    document.title = "Botón de arrepentimiento | " + (cfg.nombreTienda || "");
    v.innerHTML = '<h1 class="titulo">Botón de arrepentimiento</h1><div class="caja">' + formato(cfg.textoArrepentimiento) + "</div>" +
      '<form class="formulario" id="form-arr" novalidate>' +
      '<label>Nombre y apellido *<input name="nombre" required autocomplete="name"></label>' +
      '<label>Email<input name="email" type="email" autocomplete="email"></label>' +
      '<label>Teléfono<input name="telefono" type="tel" autocomplete="tel"></label>' +
      '<label>Número de pedido (si lo tenés)<input name="pedido" placeholder="KC-..."></label>' +
      '<label>Comentario (opcional)<textarea name="motivo"></textarea></label>' +
      '<div class="error" id="arr-error"></div><button class="btn" type="submit" style="padding:14px;font-size:16px">Enviar solicitud</button></form>';
    $("#form-arr").onsubmit = function (e) {
      e.preventDefault();
      var f = e.target, data = {};
      ["nombre", "email", "telefono", "pedido", "motivo"].forEach(function (k) { data[k] = f[k].value.trim(); });
      if (!data.nombre || (!data.email && !data.telefono)) { $("#arr-error").textContent = "Completá tu nombre y un email o teléfono para poder responderte."; return; }
      f.querySelector("button").disabled = true;
      api("/api/retractions", data).then(function (r) {
        v.innerHTML = '<h1 class="titulo">Botón de arrepentimiento</h1><div class="caja ok"><p>Recibimos tu solicitud.</p><p>Tu código de seguimiento es <strong>' + esc(r.codigo) + "</strong>. Guardalo: te vamos a contactar para coordinar la devolución.</p></div>";
      }).catch(function (er) { $("#arr-error").textContent = er.message; f.querySelector("button").disabled = false; });
    };
  }
  function vistaPagina(v, slug) {
    var p = (S.pages || []).filter(function (x) { return x.slug === slug; })[0];
    if (!p) return vista404(v);
    document.title = p.titulo + " | " + (cfg.nombreTienda || "");
    v.innerHTML = '<h1 class="titulo">' + esc(p.titulo) + '</h1><div class="texto-libre">' + formato(p.contenido) + "</div>";
  }
  function vista404(v) { v.innerHTML = '<h1 class="titulo">No encontramos esta página</h1><p class="vacio"><a href="/" style="color:var(--dorado)">Volver al inicio</a></p>'; }

  function render() {
    var v = $("#vista");
    v.innerHTML = ""; catalogoActivo = null;
    var path = location.pathname.replace(/\/+$/, "") || "/";
    var params = new URLSearchParams(location.search);
    document.title = cfg.seoTitulo || cfg.nombreTienda || "";
    if (path === "/") { estado.categoria = ""; estado.oferta = false; vistaInicio(v); }
    else if (path === "/productos") vistaProductos(v, params);
    else if (path.indexOf("/producto/") === 0) vistaProducto(v, decodeURIComponent(path.slice(10)));
    else if (path === "/nosotros") vistaNosotros(v);
    else if (path === "/preguntas-frecuentes") vistaFaq(v);
    else if (path === "/contacto") vistaContacto(v);
    else if (path === "/arrepentimiento") vistaArrepentimiento(v);
    else if (path.indexOf("/p/") === 0) vistaPagina(v, decodeURIComponent(path.slice(3)));
    else vista404(v);
  }
  function navegar(url) {
    history.pushState(null, "", url);
    cerrarPaneles();
    render();
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------ inicio
  aplicarDiseno(S.design);
  dibujarCabecera();
  dibujarPie();
  var buscar = $("#buscar");
  buscar.placeholder = cfg.placeholderBuscador || "Buscar productos...";
  if (cfg.mostrarBuscador === false) $("#buscador-wrap").style.display = "none";
  buscar.addEventListener("input", function () {
    estado.q = buscar.value.trim();
    if (catalogoActivo) catalogoActivo.redibujar();
  });
  buscar.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (catalogoActivo) { catalogoActivo.scrollIntoView({ behavior: "smooth" }); }
      else navegar("/productos?q=" + encodeURIComponent(buscar.value.trim()));
    }
  });
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a");
    if (!a || a.target === "_blank" || e.ctrlKey || e.metaKey || e.shiftKey) return;
    var href = a.getAttribute("href");
    if (!href || href.charAt(0) !== "/" || href.indexOf("//") === 0 || /^\/(admin|api|uploads|img)(\/|$)/.test(href)) return;
    e.preventDefault();
    navegar(href);
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") cerrarPaneles(); });
  window.addEventListener("popstate", render);
  render();
})();
