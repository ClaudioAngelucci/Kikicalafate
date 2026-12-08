// Fondo animado "Patagonia": cordillera tipo Fitz Roy dibujada con líneas
// (estilo red de puntos) y partículas que se mueven con el viento y se unen
// entre sí y con las cumbres. Toma los colores del diseño de la tienda.
(function () {
  "use strict";
  if (window.__fondoPatagonia) return;
  window.__fondoPatagonia = true;
  // Variante "según la hora": el cielo cambia solo (amanecer, día, atardecer y noche) con la hora del visitante.
  var guion = document.currentScript;
  var SEGUN_HORA = !!(guion && guion.dataset.variante === "hora");

  var canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;display:block";
  document.body.prepend(canvas);
  var ctx = canvas.getContext("2d");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function cssVar(n, def) {
    var v = getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    return v || def;
  }
  function rgb(hex) {
    hex = String(hex).replace("#", "");
    if (hex.length === 3) hex = hex.split("").map(function (c) { return c + c; }).join("");
    var n = parseInt(hex.slice(0, 6), 16);
    return isNaN(n) ? [212, 175, 55] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  var ORO, AZUL, FONDO, CIELO = null;
  // Momentos del día: [hora, cielo arriba, cielo en el horizonte, color de líneas y puntos, estrellas 0 a 1, sol 0 a 1]
  var MOMENTOS = [
    [0, "#02040c", "#0a1a3f", "#d4af37", 1, 0],
    [5, "#02040c", "#0d1d45", "#d4af37", 1, 0],
    [6.5, "#24306a", "#f08a4b", "#ffd27a", .35, .5],
    [8, "#1d4ed8", "#7cb8f0", "#fff2c9", 0, 1],
    [13, "#1e40af", "#5b9df0", "#fff2c9", 0, 1],
    [18.5, "#1e3a8a", "#f4a259", "#ffe0a3", 0, 1],
    [20.3, "#3b1d6e", "#f2643b", "#ffc46b", .2, .4],
    [21.5, "#0b1033", "#2a2160", "#d4af37", .8, 0],
    [23, "#02040c", "#0a1a3f", "#d4af37", 1, 0],
    [24, "#02040c", "#0a1a3f", "#d4af37", 1, 0]
  ];
  function horaActual() {
    var q = /[?&]hora=([0-9.]+)/.exec(location.search); // para probar: ?hora=19.5
    if (q) return Math.min(23.99, parseFloat(q[1]));
    var d = new Date(); return d.getHours() + d.getMinutes() / 60;
  }
  function calcularCielo() {
    var h = horaActual(), i = 0;
    while (i < MOMENTOS.length - 2 && MOMENTOS[i + 1][0] <= h) i++;
    var A = MOMENTOS[i], B = MOMENTOS[i + 1], t = (h - A[0]) / (B[0] - A[0] || 1);
    t = t * t * (3 - 2 * t); // transición suave
    var arriba = mezcla(rgb(A[1]), rgb(B[1]), t), horizonte = mezcla(rgb(A[2]), rgb(B[2]), t);
    return { hora: h, arriba: arriba, horizonte: horizonte, linea: mezcla(rgb(A[3]), rgb(B[3]), t), estrellas: A[4] + (B[4] - A[4]) * t, sol: A[5] + (B[5] - A[5]) * t };
  }
  function leerColores() {
    ORO = rgb(cssVar("--dorado", "#d4af37"));
    AZUL = rgb(cssVar("--azul", "#001a4d"));
    FONDO = rgb(cssVar("--fondo", "#000000"));
    if (SEGUN_HORA) {
      CIELO = calcularCielo();
      ORO = CIELO.linea;
      AZUL = CIELO.horizonte;
      FONDO = mezcla(CIELO.arriba, [0, 0, 0], .62);
    }
  }
  // Cielo, sol (de día) y luna (de noche) detrás de la cordillera.
  function dibujarCielo() {
    var g = ctx.createLinearGradient(0, 0, 0, H * .75);
    g.addColorStop(0, c(CIELO.arriba, 1)); g.addColorStop(1, c(CIELO.horizonte, 1));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var h = CIELO.hora;
    if (CIELO.sol > 0.02) {
      // el sol sale a las 6 por la izquierda y se pone a las 20:30 por la derecha
      var k = Math.min(1, Math.max(0, (h - 6) / 14.5));
      var sx = W * (.08 + .84 * k), sy = H * (.62 - .48 * Math.sin(Math.PI * k));
      var r = Math.max(22, Math.min(W, H) * .045);
      var col = mezcla([255, 236, 170], [255, 150, 80], 1 - Math.sin(Math.PI * k));
      var gs = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 4);
      gs.addColorStop(0, c(col, .55 * CIELO.sol)); gs.addColorStop(1, c(col, 0));
      ctx.fillStyle = gs; ctx.beginPath(); ctx.arc(sx, sy, r * 4, 0, 6.283); ctx.fill();
      ctx.fillStyle = c(col, .95 * CIELO.sol); ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.283); ctx.fill();
    }
    if (CIELO.estrellas > 0.3) {
      var mx = W * .82, my = H * .16, mr = Math.max(14, Math.min(W, H) * .028), a = (CIELO.estrellas - .3) / .7;
      var gm = ctx.createRadialGradient(mx, my, 0, mx, my, mr * 3.5);
      gm.addColorStop(0, c([230, 236, 255], .25 * a)); gm.addColorStop(1, c([230, 236, 255], 0));
      ctx.fillStyle = gm; ctx.beginPath(); ctx.arc(mx, my, mr * 3.5, 0, 6.283); ctx.fill();
      ctx.fillStyle = c([240, 242, 255], .9 * a); ctx.beginPath(); ctx.arc(mx, my, mr, 0, 6.283); ctx.fill();
      ctx.fillStyle = c(CIELO.arriba, .95 * a); ctx.beginPath(); ctx.arc(mx + mr * .45, my - mr * .2, mr * .9, 0, 6.283); ctx.fill(); // luna creciente
    }
  }
  function c(col, a) { return "rgba(" + col[0] + "," + col[1] + "," + col[2] + "," + a + ")"; }
  function mezcla(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map(Math.round); }

  // Perfiles (x de 0 a 1, y de 0 = arriba a 1 = abajo)
  var PERFILES = [
    { // fondo: cordón lejano
      prof: 0.25, color: "azul", alfa: 0.55,
      p: [[0, .62], [.06, .55], [.12, .58], [.18, .48], [.24, .53], [.3, .45], [.37, .5], [.44, .42], [.5, .47], [.57, .4], [.64, .46], [.7, .41], [.77, .49], [.84, .44], [.9, .51], [.96, .47], [1, .53]]
    },
    { // medio: Cerro Torre (agujas) y Fitz Roy (macizo)
      prof: 0.6, color: "oro", alfa: 0.9,
      p: [[0, .74], [.08, .69], [.14, .71], [.2, .6], [.235, .43], [.25, .36], [.265, .44], [.28, .4], [.295, .5], [.33, .57], [.38, .52], [.43, .38], [.46, .3], [.475, .24], [.49, .31], [.51, .27], [.53, .35], [.56, .33], [.6, .45], [.66, .55], [.72, .5], [.78, .58], [.85, .54], [.92, .62], [1, .6]]
    },
    { // frente: lomas y estepa
      prof: 1, color: "oro", alfa: 0.55,
      p: [[0, .86], [.1, .82], [.2, .85], [.32, .8], [.45, .84], [.58, .79], [.7, .83], [.82, .8], [.92, .84], [1, .82]]
    }
  ];

  // En pantallas anchas la tienda ocupa el centro: las cumbres principales van a los costados.
  var MEDIO_ANCHO = [[0, .72], [.04, .66], [.08, .6], [.11, .45], [.13, .36], [.145, .27], [.16, .35], [.175, .3], [.19, .42], [.22, .5], [.26, .56], [.32, .6], [.4, .57], [.5, .62], [.6, .58], [.67, .5], [.71, .42], [.74, .34], [.77, .25], [.79, .2], [.81, .27], [.83, .23], [.85, .32], [.87, .3], [.9, .42], [.94, .5], [1, .55]];
  var W = 0, H = 0, DPR = 1, capas = [], parts = [], estrellas = [];
  var mouse = { x: -9999, y: -9999, px: 0, py: 0 }, scrollY = 0;

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function armarCapas() {
    var perfiles = PERFILES.map(function (pf, i) { return i === 1 && W > 900 ? { prof: pf.prof, color: pf.color, alfa: pf.alfa, p: MEDIO_ANCHO } : pf; });
    capas = perfiles.map(function (pf, li) {
      // cumbre + filas hacia abajo con un poco de desorden = malla tipo "low poly"
      var filas = [];
      var nf = li === 2 ? 2 : 4;
      var cresta = pf.p.map(function (q) { return { x: q[0] * W, y: q[1] * H }; });
      // más vértices sobre la cresta (subdivide tramos largos)
      var fina = [];
      for (var i = 0; i < cresta.length - 1; i++) {
        var a = cresta[i], b = cresta[i + 1];
        var seg = Math.max(1, Math.round(Math.abs(b.x - a.x) / 70));
        for (var s = 0; s < seg; s++) fina.push({ x: a.x + (b.x - a.x) * s / seg, y: a.y + (b.y - a.y) * s / seg + (s ? rnd(-6, 6) : 0) });
      }
      fina.push(cresta[cresta.length - 1]);
      filas.push(fina);
      for (var f = 1; f <= nf; f++) {
        var t = f / nf;
        filas.push(fina.map(function (p, k) {
          var y = p.y + (H * 1.02 - p.y) * t;
          var jx = (k === 0 || k === fina.length - 1) ? 0 : rnd(-18, 18) * (1 - t * .5);
          return { x: p.x + jx, y: y + rnd(-10, 10) * (1 - t) };
        }));
      }
      return { pf: pf, filas: filas, cresta: fina };
    });
  }
  function armarParticulas() {
    var n = Math.min(110, Math.round(W * H / 16000));
    parts = [];
    for (var i = 0; i < n; i++) parts.push({ x: rnd(0, W), y: rnd(0, H * .8), vx: rnd(.08, .35), vy: rnd(-.05, .08), r: rnd(.8, 2) });
    estrellas = [];
    for (var j = 0; j < Math.round(W / 14); j++) estrellas.push({ x: rnd(0, W), y: rnd(0, H * .45), r: rnd(.3, 1.1), f: rnd(0, 6.28), v: rnd(.6, 1.6) });
  }
  function medir() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    leerColores(); armarCapas(); armarParticulas();
  }

  function offset(capa) {
    var d = capa.pf.prof;
    var mx = mouse.x > -999 ? (mouse.x / W - .5) : 0;
    return { x: -mx * 26 * d, y: -Math.min(scrollY, 1500) * 0.04 * d };
  }

  function dibujarCapa(capa, t) {
    var o = offset(capa), filas = capa.filas;
    var col = capa.pf.color === "azul" ? mezcla(AZUL, ORO, .25) : ORO;
    var base = capa.pf.alfa;
    // relleno para tapar lo de atrás
    ctx.beginPath();
    filas[0].forEach(function (p, i) { if (i) ctx.lineTo(p.x + o.x, p.y + o.y); else ctx.moveTo(p.x + o.x, p.y + o.y); });
    ctx.lineTo(W + 40, H + 40); ctx.lineTo(-40, H + 40); ctx.closePath();
    var g = ctx.createLinearGradient(0, H * .25, 0, H);
    g.addColorStop(0, c(mezcla(FONDO, AZUL, capa.pf.prof < .5 ? .35 : .12), 1));
    g.addColorStop(1, c(FONDO, 1));
    ctx.fillStyle = g; ctx.fill();
    // malla
    ctx.lineWidth = 1;
    for (var f = 0; f < filas.length - 1; f++) {
      var A = filas[f], B = filas[f + 1];
      var a = base * 0.32 * (1 - f / filas.length);
      ctx.strokeStyle = c(col, a);
      ctx.beginPath();
      for (var k = 0; k < A.length - 1; k++) {
        ctx.moveTo(A[k].x + o.x, A[k].y + o.y); ctx.lineTo(B[k].x + o.x, B[k].y + o.y);
        ctx.moveTo(A[k].x + o.x, A[k].y + o.y); ctx.lineTo(B[k + 1].x + o.x, B[k + 1].y + o.y);
        ctx.moveTo(B[k].x + o.x, B[k].y + o.y); ctx.lineTo(B[k + 1].x + o.x, B[k + 1].y + o.y);
      }
      ctx.stroke();
    }
    // cresta brillante con un destello que recorre la cordillera
    var cr = filas[0];
    ctx.lineWidth = capa.pf.prof === .6 ? 1.6 : 1.1;
    ctx.strokeStyle = c(col, base * .75);
    ctx.beginPath();
    cr.forEach(function (p, i) { if (i) ctx.lineTo(p.x + o.x, p.y + o.y); else ctx.moveTo(p.x + o.x, p.y + o.y); });
    ctx.stroke();
    if (capa.pf.prof === .6 && !reduce) {
      var pos = ((t * 0.00006) % 1.4 - .2) * W;
      var gl = ctx.createLinearGradient(pos - 160, 0, pos + 160, 0);
      gl.addColorStop(0, c(col, 0)); gl.addColorStop(.5, c([255, 244, 214], .9)); gl.addColorStop(1, c(col, 0));
      ctx.strokeStyle = gl; ctx.lineWidth = 2;
      ctx.beginPath();
      cr.forEach(function (p, i) { if (i) ctx.lineTo(p.x + o.x, p.y + o.y); else ctx.moveTo(p.x + o.x, p.y + o.y); });
      ctx.stroke();
    }
    // vértices de la cresta
    ctx.fillStyle = c(col, base * .9);
    cr.forEach(function (p) { ctx.beginPath(); ctx.arc(p.x + o.x, p.y + o.y, capa.pf.prof === .6 ? 1.8 : 1.2, 0, 6.283); ctx.fill(); });
  }

  function frame(t) {
    ctx.clearRect(0, 0, W, H);
    if (SEGUN_HORA) dibujarCielo();
    // estrellas que titilan
    var brilloEstrellas = SEGUN_HORA ? CIELO.estrellas : 1;
    if (brilloEstrellas > 0.02) estrellas.forEach(function (s) {
      var a = (reduce ? .5 : .25 + .35 * (1 + Math.sin(t * .001 * s.v + s.f)) / 2) * brilloEstrellas;
      ctx.fillStyle = c([255, 255, 255], a);
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
    });
    dibujarCapa(capas[0], t);
    dibujarCapa(capas[1], t);

    // partículas con viento patagónico (de oeste a este) y red entre ellas
    var medio = capas[1], om = offset(medio);
    var D = Math.min(140, W / 7), D2 = D * D;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!reduce) {
        p.x += p.vx + Math.sin(t * .0004 + i) * .05; p.y += p.vy + Math.cos(t * .0003 + i) * .04;
        if (p.x > W + 20) { p.x = -20; p.y = rnd(0, H * .8); }
        if (p.y < -20) p.y = H * .8; if (p.y > H * .85) p.y = -10;
      }
    }
    ctx.lineWidth = 1;
    for (i = 0; i < parts.length; i++) {
      var a1 = parts[i];
      for (var j = i + 1; j < parts.length; j++) {
        var b1 = parts[j], dx = a1.x - b1.x, dy = a1.y - b1.y, d2 = dx * dx + dy * dy;
        if (d2 < D2) { ctx.strokeStyle = c(ORO, .28 * (1 - Math.sqrt(d2) / D)); ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(b1.x, b1.y); ctx.stroke(); }
      }
      // unión con las cumbres
      for (var k = 0; k < medio.cresta.length; k++) {
        var q = medio.cresta[k], ex = a1.x - (q.x + om.x), ey = a1.y - (q.y + om.y), e2 = ex * ex + ey * ey;
        if (e2 < D2 * .7) { ctx.strokeStyle = c(ORO, .22 * (1 - Math.sqrt(e2) / (D * .84))); ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(q.x + om.x, q.y + om.y); ctx.stroke(); }
      }
      // con el mouse
      var mx = a1.x - mouse.x, my = a1.y - mouse.y, m2 = mx * mx + my * my;
      if (m2 < D2 * 1.6) { ctx.strokeStyle = c(ORO, .35 * (1 - Math.sqrt(m2) / (D * 1.27))); ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke(); }
      ctx.fillStyle = c(ORO, .75);
      ctx.beginPath(); ctx.arc(a1.x, a1.y, a1.r, 0, 6.283); ctx.fill();
    }
    dibujarCapa(capas[2], t);
    // reflejo del lago (líneas horizontales que brillan)
    var lagoY = H * .93;
    for (var l = 0; l < 6; l++) {
      var y = lagoY + l * 7, w = W * (.12 + .05 * Math.sin(t * .0008 + l));
      var x0 = W * (.47 + .03 * Math.sin(t * .0005 + l * 1.7)) - w / 2;
      ctx.strokeStyle = c(ORO, .18 - l * .02); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + w, y); ctx.stroke();
    }
  }

  var corriendo = false, ultimo = 0;
  function loop(t) {
    if (!corriendo) return;
    if (t - ultimo > 30) { ultimo = t; frame(t); } // ~30 cuadros por segundo alcanzan
    requestAnimationFrame(loop);
  }
  function arrancar() {
    if (reduce) { frame(0); return; }
    if (!corriendo) { corriendo = true; requestAnimationFrame(loop); }
  }
  function parar() { corriendo = false; }

  var rt = null;
  window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { medir(); if (reduce) frame(0); }, 150); });
  window.addEventListener("mousemove", function (e) { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  window.addEventListener("mouseout", function (e) { if (!e.relatedTarget) { mouse.x = -9999; mouse.y = -9999; } });
  window.addEventListener("scroll", function () { scrollY = window.scrollY || 0; if (reduce) frame(0); }, { passive: true });
  document.addEventListener("visibilitychange", function () { if (document.hidden) parar(); else arrancar(); });
  window.fondoPatagoniaColores = function () { leerColores(); if (reduce) frame(0); };

  // Cada minuto se actualiza el color del cielo según la hora.
  if (SEGUN_HORA) setInterval(function () { leerColores(); if (reduce) frame(0); }, 60000);
  medir();
  arrancar();
})();
