// Fondo animado "Fitness" (y su variante "Probador"): una red de puntos dorados que se juntan para formar
// íconos deportivos (pesa, corazón, pesa rusa, zapatilla, cronómetro), se
// sostienen un momento y se dispersan para formar el siguiente. Abajo corre
// una línea de latidos. Toma los colores del diseño de la tienda.
(function () {
  "use strict";
  if (window.__fondoFitness) return;
  window.__fondoFitness = true;
  var scriptActual = document.currentScript;

  var canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;display:block";
  document.body.prepend(canvas);
  var ctx = canvas.getContext("2d");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function cssVar(n, def) { var v = getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return v || def; }
  function rgb(hex) {
    hex = String(hex).replace("#", "");
    if (hex.length === 3) hex = hex.split("").map(function (c) { return c + c; }).join("");
    var n = parseInt(hex.slice(0, 6), 16);
    return isNaN(n) ? [212, 175, 55] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  var ORO;
  function c(col, a) { return "rgba(" + col[0] + "," + col[1] + "," + col[2] + "," + a + ")"; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  // ---------- íconos como trazos (coordenadas de -1 a 1)
  function rect(x, y, w, h) { return [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]; }
  function arco(cx, cy, rx, ry, a0, a1, n) {
    var out = [];
    for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n; out.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
    return out;
  }
  var ICONOS = [
    { nombre: "pesa", trazos: [rect(-1, -.55, .2, 1.1), rect(-.78, -.38, .16, .76), [[-.62, 0], [.62, 0]], rect(.62, -.38, .16, .76), rect(.8, -.55, .2, 1.1)] },
    { nombre: "corazon", trazos: [(function () {
      var p = []; for (var i = 0; i <= 60; i++) { var t = i / 60 * Math.PI * 2; p.push([Math.pow(Math.sin(t), 3) * .95, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 * .95 - .05]); } return p;
    })(), [[-.55, -.05], [-.25, -.05], [-.12, -.35], [.02, .3], [.15, -.05], [.5, -.05]]] },
    { nombre: "pesa rusa", trazos: [arco(0, .3, .62, .58, 0, Math.PI * 2, 40), arco(0, -.32, .42, .5, Math.PI * 1.05, Math.PI * 1.95, 16), arco(0, -.32, .22, .3, Math.PI * 1.1, Math.PI * 1.9, 10)] },
    { nombre: "zapatilla", trazos: [[[-1, .45], [-1, -.05], [-.92, -.25], [-.7, -.28], [-.55, -.1], [-.3, 0], [.1, .05], [.55, .12], [.85, .2], [1, .35], [1, .45], [-1, .45]], [[-1, .3], [1, .3]], [[-.55, -.1], [-.42, -.22]], [[-.38, -.03], [-.25, -.15]], [[-.2, .02], [-.08, -.1]]] },
    { nombre: "cronometro", trazos: [arco(0, .12, .78, .78, 0, Math.PI * 2, 44), [[0, -.66], [0, -.86]], [[-.18, -.9], [.18, -.9]], [[.55, -.5], [.68, -.62]], [[0, .12], [.32, -.2]], [[0, .12], [0, -.45]]] }
  ];
  // Variante "probador": chicas con ropa de Kiki Calafate, perchas y la bolsa de la tienda.
  function cuerpo(brazoDer, brazoIzq) {
    var torsoYPiernas = [[.17, -.42], [.185, -.32], [.12, -.13], [.19, .08], [.175, .4], [.125, .62], [.13, .74], [.085, .92], [.13, .975], [.03, .975], [.04, .72], [.035, .42], [0, .18]];
    var der = [[.045, -.68], [.05, -.61], [.2, -.57]].concat(brazoDer, torsoYPiernas);
    var izqSrc = [[.045, -.68], [.05, -.61], [.2, -.57]].concat(brazoIzq || brazoDer, torsoYPiernas);
    var izq = izqSrc.slice().reverse().map(function (p) { return [-p[0], p[1]]; });
    return der.concat(izq.slice(1));
  }
  var BRAZO_SUELTO = [[.25, -.53], [.29, -.3], [.315, -.05], [.3, .05], [.265, .04], [.255, -.28], [.205, -.43]];
  var BRAZO_CADERA = [[.27, -.5], [.37, -.3], [.27, -.14], [.17, -.1], [.18, -.15], [.27, -.18], [.3, -.3], [.21, -.44]];
  function cabeza(cx, cy) { return arco(cx, cy, .1, .115, 0, Math.PI * 2, 24); }
  var COLITA = [[.07, -.89], [.17, -.86], [.22, -.74], [.2, -.62]];
  var FIGURAS = [
    { nombre: "conjunto en el probador", trazos: [
      // marco del espejo
      [[-.62, 1], [-.62, -.62]].concat(arco(0, -.62, .62, .4, Math.PI, Math.PI * 2, 24), [[.62, -.62], [.62, 1]]),
      cabeza(0, -.8), COLITA,
      cuerpo(BRAZO_SUELTO),
      [[-.155, -.22], [.155, -.22]], [[-.11, -.6], [-.13, -.42]], [[.11, -.6], [.13, -.42]], // top
      [[-.13, -.08], [.13, -.08]] // cintura de la calza
    ] },
    { nombre: "calza en la percha", trazos: [
      arco(0, -.86, .07, .07, Math.PI * .9, Math.PI * 2.3, 12), [[0, -.79], [-.5, -.5], [.5, -.5], [0, -.79]],
      [[-.34, -.5], [-.36, -.38], [.36, -.38], [.34, -.5]],
      [[-.36, -.38], [-.34, .2], [-.3, .95], [-.1, .95], [-.04, .1], [0, -.05], [.04, .1], [.1, .95], [.3, .95], [.34, .2], [.36, -.38]],
      [[-.3, -.3], [.3, -.3]]
    ] },
    { nombre: "campera con mano en la cadera", trazos: [
      cabeza(0, -.8), COLITA,
      cuerpo(BRAZO_CADERA, BRAZO_SUELTO),
      [[0, -.6], [0, .02]], [[-.06, -.64], [0, -.52], [.06, -.64]], // cierre y cuello
      [[-.2, .02], [.2, .02]], [[-.14, -.3], [-.06, -.3]], [[.06, -.3], [.14, -.3]] // ruedo y bolsillos
    ] },
    { nombre: "bolsa Kiki", trazos: [
      [[-.55, -.35], [.55, -.35], [.65, .95], [-.65, .95], [-.55, -.35]],
      arco(-.2, -.35, .15, .22, Math.PI, Math.PI * 2, 12), arco(.2, -.35, .15, .22, Math.PI, Math.PI * 2, 12),
      [[-.18, -.02], [-.18, .66]], [[.22, -.02], [-.12, .32], [.24, .66]], [[-.34, .8], [.34, .8]]
    ] },
    { nombre: "remera en la percha", trazos: [
      arco(0, -.86, .07, .07, Math.PI * .9, Math.PI * 2.3, 12), [[0, -.79], [-.5, -.52], [.5, -.52], [0, -.79]],
      [[-.12, -.52], [-.4, -.48], [-.72, -.22], [-.56, -.05], [-.42, -.2], [-.42, .75], [.42, .75], [.42, -.2], [.56, -.05], [.72, -.22], [.4, -.48], [.12, -.52]],
      arco(0, -.52, .12, .1, 0, Math.PI, 10)
    ] },
    { nombre: "conjunto de frente", trazos: [
      cabeza(0, -.8), COLITA,
      cuerpo(BRAZO_CADERA),
      [[-.155, -.22], [.155, -.22]], [[-.11, -.6], [-.13, -.42]], [[.11, -.6], [.13, -.42]],
      [[-.13, -.08], [.13, -.08]], [[-.17, .4], [-.06, .4]], [[.06, .4], [.17, .4]]
    ] }
  ];
  var VARIANTE = (scriptActual && scriptActual.dataset.variante) || "";
  if (VARIANTE === "probador") ICONOS = FIGURAS;

  // Reparte n puntos a lo largo de los trazos de un ícono, según su largo.
  function muestrear(icono, n) {
    var segs = [], total = 0;
    icono.trazos.forEach(function (tr) {
      for (var i = 0; i < tr.length - 1; i++) {
        var a = tr[i], b = tr[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        segs.push({ a: a, b: b, l: l }); total += l;
      }
    });
    var out = [];
    for (var k = 0; k < n; k++) {
      var d = (k + .5) / n * total, acc = 0;
      for (var s = 0; s < segs.length; s++) {
        if (acc + segs[s].l >= d) { var t = (d - acc) / segs[s].l; out.push([segs[s].a[0] + (segs[s].b[0] - segs[s].a[0]) * t, segs[s].a[1] + (segs[s].b[1] - segs[s].a[1]) * t]); break; }
        acc += segs[s].l;
      }
    }
    return out;
  }

  // ---------- estado
  var W = 0, H = 0, DPR = 1;
  var zonas = [], libres = [], mouse = { x: -9999, y: -9999 };
  var N_ICONO = VARIANTE === "probador" ? 130 : 64;
  var CICLO = 9000; // ms por ícono: juntarse, quedarse, dispersarse

  function armar() {
    var lado = (W - 720) / 2;           // espacio libre a cada costado de la tienda
    var ancho = lado >= 190;
    var tam = ancho ? Math.min(lado * .4, H * .22, 170) : Math.min(W * .3, 140);
    var pos = ancho
      ? [{ x: lado / 2, y: H * .38 }, { x: W - lado / 2, y: H * .66 }]
      : [{ x: W * .5, y: H * .2 }, { x: W * .5, y: H * .78 }];
    zonas = pos.map(function (p, zi) {
      return {
        cx: p.x, cy: p.y, tam: tam, desfase: zi * CICLO * .5, idx: zi * Math.floor(ICONOS.length / 2),
        parts: Array.from({ length: N_ICONO }, function () { return { x: rnd(0, W), y: rnd(0, H), vx: 0, vy: 0, ox: rnd(-1, 1), oy: rnd(-1, 1) }; })
      };
    });
    var n = Math.min(70, Math.round(W * H / 22000));
    libres = Array.from({ length: n }, function () { return { x: rnd(0, W), y: rnd(0, H), vx: rnd(-.25, .25), vy: rnd(-.25, .25), r: rnd(.7, 1.6) }; });
  }
  function medir() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ORO = rgb(cssVar("--dorado", "#d4af37"));
    armar();
  }
  function suave(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  // ---------- dibujo
  function linea(x1, y1, x2, y2, a, w) { ctx.strokeStyle = c(ORO, a); ctx.lineWidth = w || 1; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }

  function actualizarZona(z, t) {
    var tt = (t + z.desfase) % CICLO;
    var vuelta = Math.floor((t + z.desfase) / CICLO);
    var icono = ICONOS[(z.idx + vuelta) % ICONOS.length];
    if (z.icono !== icono) { z.icono = icono; z.destinos = muestrear(icono, N_ICONO); }
    // 0–35%: se juntan · 35–75%: quieto con un leve "respiro" · 75–100%: se dispersan
    var fase = tt / CICLO, fuerza;
    if (fase < .35) fuerza = suave(fase / .35);
    else if (fase < .75) fuerza = 1;
    else fuerza = 1 - suave((fase - .75) / .25);
    if (reduce) fuerza = 1;
    var respiro = 1 + .04 * Math.sin(t * .003);
    z.fuerza = fuerza;
    z.parts.forEach(function (p, i) {
      var d = z.destinos[i];
      var tx = z.cx + d[0] * z.tam * respiro, ty = z.cy + d[1] * z.tam * respiro;
      // posición suelta: flota alrededor de la zona
      var fx = z.cx + p.ox * z.tam * 2.2 + Math.sin(t * .0006 + i) * 30, fy = z.cy + p.oy * z.tam * 2.2 + Math.cos(t * .0005 + i * 1.3) * 30;
      var gx = fx + (tx - fx) * fuerza, gy = fy + (ty - fy) * fuerza;
      if (reduce) { p.x = gx; p.y = gy; return; }
      p.x += (gx - p.x) * .08; p.y += (gy - p.y) * .08;
    });
  }

  function dibujarZona(z) {
    var ps = z.parts, f = z.fuerza;
    // contorno del ícono (une cada punto con el siguiente cuando están formados)
    if (f > .05) {
      for (var i = 0; i < ps.length - 1; i++) {
        var a = ps[i], b = ps[i + 1];
        var d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < z.tam * (VARIANTE === "probador" ? .2 : .45)) linea(a.x, a.y, b.x, b.y, .75 * f, 1.4);
      }
    }
    // red interna (estilo constelación)
    var D = z.tam * .5;
    for (i = 0; i < ps.length; i++) {
      for (var j = i + 2; j < ps.length; j += 3) {
        var dx = ps[i].x - ps[j].x, dy = ps[i].y - ps[j].y, dd = Math.sqrt(dx * dx + dy * dy);
        if (dd < D) linea(ps[i].x, ps[i].y, ps[j].x, ps[j].y, .16 * (1 - dd / D));
      }
    }
    ctx.fillStyle = c(ORO, .9);
    ps.forEach(function (p) { ctx.beginPath(); ctx.arc(p.x, p.y, 1.7, 0, 6.283); ctx.fill(); });
    // brillo suave atrás cuando el ícono está armado
    if (f > .5) {
      var g = ctx.createRadialGradient(z.cx, z.cy, 0, z.cx, z.cy, z.tam * 1.4);
      g.addColorStop(0, c(ORO, .08 * f)); g.addColorStop(1, c(ORO, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(z.cx, z.cy, z.tam * 1.4, 0, 6.283); ctx.fill();
    }
  }

  // línea de latidos (electrocardiograma) que corre de izquierda a derecha
  function latido(x) {
    var m = x % 260;
    if (m < 150) return 0;
    var k = m - 150;
    if (k < 12) return -k * .6;
    if (k < 20) return -7 + (k - 12) * 4;
    if (k < 30) return 25 - (k - 20) * 7.5;
    if (k < 40) return -50 + (k - 30) * 6;
    if (k < 52) return 10 - (k - 40) * .9;
    if (k < 70) return -Math.sin((k - 52) / 18 * Math.PI) * 9;
    return 0;
  }
  function dibujarECG(t) {
    var y0 = H * .93, cab = reduce ? W : ((t * .18) % (W + 300));
    var largo = 520;
    for (var x = Math.max(0, cab - largo); x < Math.min(W, cab); x += 2) {
      var a = (x - (cab - largo)) / largo;
      linea(x, y0 + latido(x), x + 2, y0 + latido(x + 2), .55 * a, 1.6);
    }
    if (!reduce && cab < W) {
      var py = y0 + latido(cab);
      var g = ctx.createRadialGradient(cab, py, 0, cab, py, 14);
      g.addColorStop(0, "rgba(255,248,225,.95)"); g.addColorStop(1, c(ORO, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cab, py, 14, 0, 6.283); ctx.fill();
    }
  }

  function frame(t) {
    ctx.clearRect(0, 0, W, H);
    // puntos libres con red
    var D = Math.min(130, W / 7);
    libres.forEach(function (p) {
      if (!reduce) { p.x += p.vx; p.y += p.vy; if (p.x < -10) p.x = W + 10; if (p.x > W + 10) p.x = -10; if (p.y < -10) p.y = H + 10; if (p.y > H + 10) p.y = -10; }
    });
    for (var i = 0; i < libres.length; i++) {
      var a = libres[i];
      for (var j = i + 1; j < libres.length; j++) {
        var b = libres[j], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < D) linea(a.x, a.y, b.x, b.y, .2 * (1 - d / D));
      }
      var dm = Math.hypot(a.x - mouse.x, a.y - mouse.y);
      if (dm < D * 1.3) linea(a.x, a.y, mouse.x, mouse.y, .35 * (1 - dm / (D * 1.3)));
      ctx.fillStyle = c(ORO, .55); ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, 6.283); ctx.fill();
    }
    zonas.forEach(function (z) { actualizarZona(z, t); dibujarZona(z); });
    // los puntos libres cercanos se enganchan con los íconos
    zonas.forEach(function (z) {
      for (var i = 0; i < libres.length; i++) {
        var p = libres[i];
        for (var k = 0; k < z.parts.length; k += 4) {
          var q = z.parts[k], d = Math.hypot(p.x - q.x, p.y - q.y);
          if (d < D * .8) linea(p.x, p.y, q.x, q.y, .14 * (1 - d / (D * .8)));
        }
      }
    });
    if (VARIANTE !== "probador") dibujarECG(t);
  }

  var corriendo = false, ultimo = 0;
  function loop(t) { if (!corriendo) return; if (t - ultimo > 30) { ultimo = t; frame(t); } requestAnimationFrame(loop); }
  function arrancar() { if (reduce) { frame(0); return; } if (!corriendo) { corriendo = true; requestAnimationFrame(loop); } }
  function parar() { corriendo = false; }

  var rt = null;
  window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { medir(); if (reduce) frame(0); }, 150); });
  window.addEventListener("mousemove", function (e) { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  window.addEventListener("mouseout", function (e) { if (!e.relatedTarget) { mouse.x = -9999; mouse.y = -9999; } });
  document.addEventListener("visibilitychange", function () { if (document.hidden) parar(); else arrancar(); });

  medir();
  arrancar();
})();
