// Fondo animado "Logo de estrellas": el logo de la tienda se arma con puntos
// que brillan como estrellas, se sostiene, explota en una lluvia de estrellas
// y se vuelve a formar. Atrás: cielo estrellado, destellos de 4 puntas,
// estrellas fugaces y la red de puntos que se une con el mouse.
(function () {
  "use strict";
  if (window.__fondoLogo) return;
  window.__fondoLogo = true;

  var canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;display:block";
  document.body.prepend(canvas);
  var ctx = canvas.getContext("2d");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function cssVar(n, d) { var v = getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return v || d; }
  function rgb(hex) {
    hex = String(hex).replace("#", "");
    if (hex.length === 3) hex = hex.split("").map(function (c) { return c + c; }).join("");
    var n = parseInt(hex.slice(0, 6), 16);
    return isNaN(n) ? [212, 175, 55] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function c(col, a) { return "rgba(" + col[0] + "," + col[1] + "," + col[2] + "," + a + ")"; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  var ORO, CREMA = [255, 240, 205], BLANCO = [255, 255, 255];

  var W, H, DPR, zonas = [], cielo = [], destellos = [], libres = [], fugaces = [], mouse = { x: -9999, y: -9999 };
  var forma = null; // puntos del logo, normalizados (x de -.5 a .5 según el ancho, y según el alto)
  var proporcion = 1.45; // alto / ancho del logo
  var CICLO = 12000;

  // ---------- leer la forma del logo desde la imagen
  function cargarLogo() {
    var S = window.__SITE__ && window.__SITE__.settings;
    var src = (S && (S.logoPie || S.logo)) || "/img/logo.png";
    var img = new Image();
    img.onload = function () {
      var alto = 240, ancho = Math.max(40, Math.round(alto * img.width / img.height));
      proporcion = alto / ancho;
      var off = document.createElement("canvas"); off.width = ancho; off.height = alto;
      var o = off.getContext("2d"); o.drawImage(img, 0, 0, ancho, alto);
      var d;
      try { d = o.getImageData(0, 0, ancho, alto).data; } catch (e) { return; }
      var lleno = function (x, y) { if (x < 0 || y < 0 || x >= ancho || y >= alto) return false; var i = (y * ancho + x) * 4; return d[i + 3] > 120 && (d[i] + d[i + 1] + d[i + 2]) > 90; };
      var bordes = [], dentro = [];
      for (var y = 0; y < alto; y += 2) for (var x = 0; x < ancho; x += 2) {
        if (!lleno(x, y)) continue;
        var esBorde = !lleno(x - 2, y) || !lleno(x + 2, y) || !lleno(x, y - 2) || !lleno(x, y + 2);
        (esBorde ? bordes : dentro).push([x / ancho - .5, y / alto - .5]);
      }
      var elegir = function (arr, n) { var out = []; if (!arr.length) return out; var paso = arr.length / n; for (var k = 0; k < n; k++) out.push(arr[Math.floor(k * paso)]); return out; };
      forma = elegir(bordes, 400).concat(elegir(dentro, 320));
      armarZonas();
      if (reduce) frame(0);
    };
    img.src = src;
  }

  function armarZonas() {
    var lado = (W - 720) / 2;
    var pos;
    if (lado >= 200) {
      var anchoLogo = Math.min(lado * .8, (H * .66) / proporcion);
      pos = [{ x: lado / 2, y: H * .42, a: anchoLogo }, { x: W - lado / 2, y: H * .6, a: anchoLogo }];
    } else {
      var a = Math.min(W * .55, (H * .45) / proporcion);
      pos = [{ x: W / 2, y: H * .5, a: a }];
    }
    var n = forma ? forma.length : 0;
    zonas = pos.map(function (p, zi) {
      return {
        cx: p.x, cy: p.y, ancho: p.a, alto: p.a * proporcion, desfase: zi * CICLO * .5,
        parts: Array.from({ length: n }, function (_, i) {
          return { x: rnd(0, W), y: rnd(0, H), vx: 0, vy: 0, brillo: rnd(0, 6.28), estrella: Math.random() < .04, ex: 0, ey: 0 };
        })
      };
    });
  }

  function medir() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ORO = rgb(cssVar("--dorado", "#d4af37"));
    cielo = Array.from({ length: Math.round(W * H / 5000) }, function () { return { x: rnd(0, W), y: rnd(0, H), r: rnd(.3, 1.1), f: rnd(0, 6.28), v: rnd(.5, 2) }; });
    destellos = Array.from({ length: Math.max(8, Math.round(W / 90)) }, function () { return { x: rnd(0, W), y: rnd(0, H), t0: rnd(0, 8000), dur: rnd(2500, 5000), tam: rnd(4, 10) }; });
    libres = Array.from({ length: Math.min(60, Math.round(W * H / 25000)) }, function () { return { x: rnd(0, W), y: rnd(0, H), vx: rnd(-.2, .2), vy: rnd(-.2, .2) }; });
    armarZonas();
  }

  // estrella de 4 puntas (destello)
  function estrella(x, y, r, a, col) {
    ctx.fillStyle = c(col || CREMA, a);
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill();
    var g = ctx.createRadialGradient(x, y, 0, x, y, r * .9);
    g.addColorStop(0, c(BLANCO, a * .8)); g.addColorStop(1, c(ORO, 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * .9, 0, 6.283); ctx.fill();
  }
  function linea(x1, y1, x2, y2, a, w) { ctx.strokeStyle = c(ORO, a); ctx.lineWidth = w || 1; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function suave(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  function frame(t) {
    ctx.clearRect(0, 0, W, H);
    // cielo estrellado
    cielo.forEach(function (s) {
      var a = reduce ? .5 : .2 + .5 * (1 + Math.sin(t * .001 * s.v + s.f)) / 2;
      ctx.fillStyle = c(BLANCO, a); ctx.fillRect(s.x, s.y, s.r * 1.6, s.r * 1.6);
    });
    // destellos de 4 puntas que aparecen y se apagan
    destellos.forEach(function (d) {
      var k = ((t + d.t0) % (d.dur + 3000)) / d.dur;
      if (k > 1) { if (!reduce && k > 1.05 && !d.movido) { d.x = rnd(0, W); d.y = rnd(0, H); d.movido = true; } return; }
      d.movido = false;
      var a = Math.sin(k * Math.PI);
      estrella(d.x, d.y, d.tam * (.6 + .4 * a), a * .9);
    });
    // estrellas fugaces
    if (!reduce && Math.random() < .006 && fugaces.length < 2) fugaces.push({ x: rnd(W * .1, W), y: rnd(0, H * .4), vx: -rnd(7, 11), vy: rnd(2.5, 4), vida: 1 });
    for (var f = fugaces.length - 1; f >= 0; f--) {
      var fu = fugaces[f];
      fu.x += fu.vx; fu.y += fu.vy; fu.vida -= .018;
      var g = ctx.createLinearGradient(fu.x, fu.y, fu.x - fu.vx * 12, fu.y - fu.vy * 12);
      g.addColorStop(0, c(BLANCO, fu.vida)); g.addColorStop(1, c(ORO, 0));
      ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(fu.x, fu.y); ctx.lineTo(fu.x - fu.vx * 12, fu.y - fu.vy * 12); ctx.stroke();
      if (fu.vida <= 0) fugaces.splice(f, 1);
    }
    // red de puntos libres + mouse
    var D = Math.min(130, W / 7);
    libres.forEach(function (p) { if (!reduce) { p.x += p.vx; p.y += p.vy; if (p.x < -10) p.x = W + 10; if (p.x > W + 10) p.x = -10; if (p.y < -10) p.y = H + 10; if (p.y > H + 10) p.y = -10; } });
    for (var i = 0; i < libres.length; i++) {
      var a1 = libres[i];
      for (var j = i + 1; j < libres.length; j++) { var b1 = libres[j], d = Math.hypot(a1.x - b1.x, a1.y - b1.y); if (d < D) linea(a1.x, a1.y, b1.x, b1.y, .18 * (1 - d / D)); }
      var dm = Math.hypot(a1.x - mouse.x, a1.y - mouse.y);
      if (dm < D * 1.3) linea(a1.x, a1.y, mouse.x, mouse.y, .35 * (1 - dm / (D * 1.3)));
      ctx.fillStyle = c(ORO, .6); ctx.beginPath(); ctx.arc(a1.x, a1.y, 1.2, 0, 6.283); ctx.fill();
    }

    if (!forma) return;
    // el logo hecho de estrellas
    zonas.forEach(function (z) {
      var tt = reduce ? CICLO * .5 : (t + z.desfase) % CICLO, fase = tt / CICLO;
      // 0–30% se arma · 30–75% quieto y brillando · 75–88% explota · 88–100% flota
      var fuerza, explota = false;
      if (fase < .3) fuerza = suave(fase / .3);
      else if (fase < .75) fuerza = 1;
      else if (fase < .88) { fuerza = 0; explota = true; }
      else fuerza = 0;
      var respiro = 1 + .015 * Math.sin(t * .002);
      z.parts.forEach(function (p, i) {
        var q = forma[i];
        var tx = z.cx + q[0] * z.ancho * respiro, ty = z.cy + q[1] * z.alto * respiro;
        if (reduce) { p.x = tx; p.y = ty; return; }
        if (explota) {
          if (!p.salio) { var ang = Math.atan2(ty - z.cy, tx - z.cx) + rnd(-.4, .4); var vel = rnd(2, 6); p.vx = Math.cos(ang) * vel; p.vy = Math.sin(ang) * vel; p.salio = true; }
          p.x += p.vx; p.y += p.vy; p.vx *= .965; p.vy = p.vy * .965 + .03;
        } else if (fuerza > 0) {
          p.salio = false;
          p.x += (tx - p.x) * (.04 + .1 * fuerza); p.y += (ty - p.y) * (.04 + .1 * fuerza);
        } else {
          p.salio = false;
          p.x += p.vx * .3 + Math.sin(t * .0007 + i) * .2; p.y += p.vy * .3 + Math.cos(t * .0006 + i) * .2;
        }
      });
      // red fina entre estrellas cercanas del logo (efecto constelación)
      var R = z.ancho * .055, ps = z.parts;
      for (var a = 0; a < ps.length; a += 2) {
        for (var b = a + 1; b < ps.length; b += 3) {
          var dx = ps[a].x - ps[b].x, dy = ps[a].y - ps[b].y, dd = Math.sqrt(dx * dx + dy * dy);
          if (dd < R) linea(ps[a].x, ps[a].y, ps[b].x, ps[b].y, .35 * (1 - dd / R));
        }
      }
      ps.forEach(function (p) {
        var tw = reduce ? .8 : .45 + .55 * (1 + Math.sin(t * .004 + p.brillo)) / 2;
        if (p.estrella) estrella(p.x, p.y, 3.5 + 2.5 * tw, tw);
        else { ctx.fillStyle = c(CREMA, tw); ctx.beginPath(); ctx.arc(p.x, p.y, 1.5, 0, 6.283); ctx.fill(); }
      });
      // resplandor detrás del logo armado
      if (fuerza > .6) {
        var gl = ctx.createRadialGradient(z.cx, z.cy, 0, z.cx, z.cy, z.alto * .7);
        gl.addColorStop(0, c(ORO, .07 * fuerza)); gl.addColorStop(1, c(ORO, 0));
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(z.cx, z.cy, z.alto * .7, 0, 6.283); ctx.fill();
      }
    });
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
  cargarLogo();
  arrancar();
})();
