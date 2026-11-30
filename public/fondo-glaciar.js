// Fondo animado "Glaciar Perito Moreno": la pared de hielo sobre el Lago
// Argentino, con la lengua del glaciar bajando de la cordillera, témpanos que
// flotan y desprendimientos que caen al agua cada tanto. Partículas de nieve
// unidas en red, en el mismo estilo que los otros fondos.
(function () {
  "use strict";
  if (window.__fondoGlaciar) return;
  window.__fondoGlaciar = true;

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
  var ORO, FONDO, AZUL, HIELO = [186, 228, 255], BLANCO = [240, 250, 255];

  var W, H, DPR, horizonte, frenteY, aguaY, montes = [], borde = [], grietas = [], nieve = [], tempanos = [], caidas = [], ondas = [], chispas = [];
  var mouse = { x: -9999, y: -9999 }, proximaCaida = 0;

  function medir() {
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ORO = rgb(cssVar("--dorado", "#d4af37")); FONDO = rgb(cssVar("--fondo", "#000000")); AZUL = rgb(cssVar("--azul", "#001a4d"));
    horizonte = H * .5; frenteY = H * .64; aguaY = H * .8;
    // cordillera de fondo
    montes = [];
    for (var x = -20; x <= W + 40; x += Math.max(40, W / 22)) montes.push({ x: x, y: horizonte - rnd(H * .06, H * .2) * (0.6 + .4 * Math.sin(x / W * 3.1 + 1)) });
    // borde superior de la pared de hielo (torres y grietas = "seracs")
    borde = [];
    var paso = Math.max(10, W / 110);
    for (x = -10; x <= W + 10; x += paso) {
      var alto = rnd(0, 26) + (Math.random() < .12 ? rnd(10, 26) : 0);
      borde.push({ x: x, base: frenteY - alto, y: frenteY - alto, hueco: 0 });
    }
    grietas = borde.map(function (b) { return { dx: rnd(-4, 4), largo: rnd(.35, 1), a: rnd(.08, .35), sh: rnd(-.12, .1) }; });
    var n = Math.min(90, Math.round(W * H / 18000));
    nieve = [];
    for (var i = 0; i < n; i++) nieve.push({ x: rnd(0, W), y: rnd(0, aguaY), vx: rnd(-.15, .25), vy: rnd(.1, .4), r: rnd(.7, 1.8) });
    tempanos = [];
    for (i = 0; i < Math.max(4, Math.round(W / 220)); i++) tempanos.push(nuevoTempano(rnd(0, W), rnd(aguaY + 12, H - 20), rnd(6, 20)));
    caidas = []; ondas = []; chispas = [];
  }
  function nuevoTempano(x, y, s) {
    var pts = [], k = Math.floor(rnd(5, 8));
    for (var i = 0; i < k; i++) { var a = Math.PI + Math.PI * i / (k - 1); pts.push([Math.cos(a) * s * rnd(.7, 1.2), Math.sin(a) * s * rnd(.4, .9)]); }
    return { x: x, y: y, s: s, pts: pts, vx: rnd(-.08, .08), f: rnd(0, 6.28) };
  }

  // Elige dónde se desprende el hielo: a los costados de la tienda si la pantalla es ancha.
  function lugarCaida() {
    var lado = (W - 720) / 2;
    if (lado > 120) return Math.random() < .5 ? rnd(20, lado - 20) : rnd(W - lado + 20, W - 20);
    return rnd(20, W - 20);
  }
  function desprender() {
    var x0 = lugarCaida(), ancho = rnd(26, 60);
    var idx = borde.filter(function (b) { return b.x > x0 - ancho / 2 && b.x < x0 + ancho / 2; });
    if (!idx.length) return;
    var top = Math.min.apply(null, idx.map(function (b) { return b.y; }));
    var alto = rnd(40, 90);
    // el pedazo que cae: copia la forma del borde
    var forma = idx.map(function (b) { return [b.x - x0, b.y - top]; });
    forma.push([ancho / 2, alto], [-ancho / 2, alto]);
    caidas.push({ x: x0, y: top, vy: 0, rot: 0, vr: rnd(-.012, .012), forma: forma, alto: alto, ancho: ancho });
    idx.forEach(function (b) { b.hueco = Math.max(b.hueco, alto * rnd(.6, .9)); });
  }

  function linea(x1, y1, x2, y2, col, a, w) { ctx.strokeStyle = c(col, a); ctx.lineWidth = w || 1; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }

  function frame(t) {
    ctx.clearRect(0, 0, W, H);
    var mx = mouse.x > -999 ? (mouse.x / W - .5) : 0;

    // estrellas tenues
    ctx.fillStyle = c(BLANCO, .35);
    for (var s = 0; s < 40; s++) { var sx = (s * 197) % W, sy = (s * 89) % (horizonte * .6); ctx.globalAlpha = .3 + .3 * Math.sin(t * .001 + s); ctx.fillRect(sx, sy, 1.2, 1.2); }
    ctx.globalAlpha = 1;

    // cordillera
    var om = -mx * 10;
    ctx.beginPath(); ctx.moveTo(-40, horizonte + 30);
    montes.forEach(function (m) { ctx.lineTo(m.x + om, m.y); });
    ctx.lineTo(W + 40, horizonte + 30); ctx.closePath();
    var gm = ctx.createLinearGradient(0, horizonte - H * .2, 0, horizonte);
    gm.addColorStop(0, c([20, 30, 50], 1)); gm.addColorStop(1, c(FONDO, 1));
    ctx.fillStyle = gm; ctx.fill();
    ctx.beginPath(); montes.forEach(function (m, i) { if (i) ctx.lineTo(m.x + om, m.y); else ctx.moveTo(m.x + om, m.y); });
    ctx.strokeStyle = c(ORO, .45); ctx.lineWidth = 1.2; ctx.stroke();
    montes.forEach(function (m, i) { if (i % 2 === 0) linea(m.x + om, m.y, m.x + om, horizonte + 10, ORO, .07); });

    // lengua del glaciar: superficie con líneas de flujo que bajan de la montaña
    var ol = -mx * 18;
    var vp = { x: W * .5 + ol, y: horizonte - H * .04 };
    ctx.beginPath(); ctx.moveTo(-10, horizonte + 8);
    for (var x = -10; x <= W + 10; x += 40) ctx.lineTo(x, horizonte + 6 + Math.sin(x * .02) * 3);
    ctx.lineTo(W + 10, frenteY); ctx.lineTo(-10, frenteY); ctx.closePath();
    var gs = ctx.createLinearGradient(0, horizonte, 0, frenteY);
    gs.addColorStop(0, c([30, 50, 75], 1)); gs.addColorStop(1, c([70, 110, 140], 1));
    ctx.fillStyle = gs; ctx.fill();
    ctx.save(); ctx.clip();
    for (var k = -12; k <= 12; k++) {
      var bx = W * .5 + k * W * .09 + ol;
      var a = .06 + .07 * (k % 3 === 0);
      linea(vp.x + k * 6, vp.y, bx, frenteY + 5, HIELO, a, 1);
    }
    for (var r = 1; r < 6; r++) { // ondulaciones del hielo
      var yy = horizonte + (frenteY - horizonte) * (r / 6);
      ctx.beginPath();
      for (x = 0; x <= W; x += 30) ctx.lineTo(x, yy + Math.sin(x * .015 + r) * 3 * r);
      ctx.strokeStyle = c(HIELO, .08 + r * .015); ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.restore();

    // pared de hielo (frente del glaciar)
    borde.forEach(function (b) {
      if (b.hueco > 0 && !reduce) b.hueco = Math.max(0, b.hueco - .02); // el hielo "vuelve a crecer" despacio
      b.y = b.base + b.hueco;
    });
    ctx.beginPath(); ctx.moveTo(borde[0].x, aguaY);
    borde.forEach(function (b) { ctx.lineTo(b.x, b.y); });
    ctx.lineTo(borde[borde.length - 1].x, aguaY); ctx.closePath();
    var gw = ctx.createLinearGradient(0, frenteY - 30, 0, aguaY);
    gw.addColorStop(0, c([175, 220, 245], .95)); gw.addColorStop(.35, c([95, 160, 200], .9)); gw.addColorStop(1, c([20, 45, 70], 1));
    ctx.fillStyle = gw; ctx.fill();
    // columnas de hielo con distinto tono (da volumen) y grietas verticales
    for (var i = 0; i < borde.length - 1; i++) {
      var sh = grietas[i].sh;
      ctx.fillStyle = sh > 0 ? c(BLANCO, sh) : c([5, 25, 45], -sh);
      ctx.fillRect(borde[i].x, Math.max(borde[i].y, borde[i + 1].y) + 2, borde[i + 1].x - borde[i].x, aguaY - Math.max(borde[i].y, borde[i + 1].y) - 2);
    }
    for (i = 0; i < borde.length; i++) {
      var b0 = borde[i], g = grietas[i];
      linea(b0.x, b0.y + 2, b0.x + g.dx, b0.y + (aguaY - b0.y) * g.largo, [235, 248, 255], g.a, 1);
    }
    // filo superior con brillo dorado que lo recorre
    ctx.beginPath(); borde.forEach(function (b, j) { if (j) ctx.lineTo(b.x, b.y); else ctx.moveTo(b.x, b.y); });
    ctx.strokeStyle = c(BLANCO, .8); ctx.lineWidth = 1.3; ctx.stroke();
    if (!reduce) {
      var pos = ((t * .00005) % 1.4 - .2) * W;
      var gl = ctx.createLinearGradient(pos - 140, 0, pos + 140, 0);
      gl.addColorStop(0, c(ORO, 0)); gl.addColorStop(.5, c(ORO, .95)); gl.addColorStop(1, c(ORO, 0));
      ctx.beginPath(); borde.forEach(function (b, j) { if (j) ctx.lineTo(b.x, b.y); else ctx.moveTo(b.x, b.y); });
      ctx.strokeStyle = gl; ctx.lineWidth = 2.2; ctx.stroke();
    }

    // lago
    var gl2 = ctx.createLinearGradient(0, aguaY, 0, H);
    gl2.addColorStop(0, c([10, 35, 60], 1)); gl2.addColorStop(1, c(mezcla(FONDO, AZUL, .5), 1));
    ctx.fillStyle = gl2; ctx.fillRect(0, aguaY, W, H - aguaY);
    linea(0, aguaY, W, aguaY, BLANCO, .35, 1);
    // reflejo de la pared
    for (var rr = 0; rr < 14; rr++) {
      var ry = aguaY + 6 + rr * ((H - aguaY) / 15);
      var off = Math.sin(t * .0012 + rr) * 12;
      for (var seg = 0; seg < 6; seg++) {
        var sx2 = ((seg * W / 6) + off + rr * 37) % W, sl = W / 14 * (1 - rr / 16);
        linea(sx2, ry, sx2 + sl, ry, HIELO, .12 * (1 - rr / 14), 1);
      }
    }

    // témpanos que flotan
    tempanos.forEach(function (tp) {
      if (!reduce) { tp.x += tp.vx; if (tp.x < -40) tp.x = W + 40; if (tp.x > W + 40) tp.x = -40; }
      var by = tp.y + Math.sin(t * .0015 + tp.f) * 1.5;
      ctx.beginPath(); tp.pts.forEach(function (p, j) { if (j) ctx.lineTo(tp.x + p[0], by + p[1]); else ctx.moveTo(tp.x + p[0], by + p[1]); }); ctx.closePath();
      ctx.fillStyle = c([150, 205, 235], .55); ctx.fill(); ctx.strokeStyle = c(BLANCO, .6); ctx.lineWidth = 1; ctx.stroke();
      linea(tp.x - tp.s, by + 2, tp.x + tp.s, by + 2, HIELO, .2, 1);
    });

    // desprendimientos
    if (!reduce && t > proximaCaida) { desprender(); proximaCaida = t + rnd(6000, 11000); }
    for (i = caidas.length - 1; i >= 0; i--) {
      var cd = caidas[i];
      cd.vy += .18; cd.y += cd.vy; cd.rot += cd.vr;
      ctx.save(); ctx.translate(cd.x, cd.y); ctx.rotate(cd.rot);
      ctx.beginPath(); cd.forma.forEach(function (p, j) { if (j) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.closePath();
      ctx.fillStyle = c([170, 220, 245], .95); ctx.fill(); ctx.strokeStyle = c(BLANCO, .9); ctx.stroke();
      ctx.restore();
      if (cd.y + cd.alto * .6 > aguaY) {
        // salpicadura, ondas y un témpano nuevo
        ondas.push({ x: cd.x, y: aguaY + 4, r: 4, a: .8 });
        ondas.push({ x: cd.x, y: aguaY + 4, r: 1, a: .6 });
        for (var sp = 0; sp < 22; sp++) chispas.push({ x: cd.x + rnd(-cd.ancho / 2, cd.ancho / 2), y: aguaY, vx: rnd(-1.6, 1.6), vy: rnd(-4.5, -1.5), vida: 1 });
        tempanos.push(nuevoTempano(cd.x, aguaY + rnd(14, 40), cd.ancho / 3));
        if (tempanos.length > 14) tempanos.shift();
        caidas.splice(i, 1);
      }
    }
    for (i = ondas.length - 1; i >= 0; i--) {
      var o = ondas[i];
      o.r += 1.1; o.a -= .008;
      ctx.beginPath(); ctx.ellipse(o.x, o.y, o.r * 2.2, o.r * .45, 0, 0, 6.283); ctx.strokeStyle = c(BLANCO, Math.max(0, o.a)); ctx.lineWidth = 1.2; ctx.stroke();
      if (o.a <= 0) ondas.splice(i, 1);
    }
    for (i = chispas.length - 1; i >= 0; i--) {
      var ch = chispas[i];
      ch.vy += .15; ch.x += ch.vx; ch.y += ch.vy; ch.vida -= .02;
      ctx.fillStyle = c(BLANCO, Math.max(0, ch.vida)); ctx.fillRect(ch.x, ch.y, 2, 2);
      if (ch.vida <= 0 || ch.y > aguaY + 30) chispas.splice(i, 1);
    }

    // nieve en red (estilo constelación), se une con el filo del glaciar y con el mouse
    var D = Math.min(130, W / 7);
    nieve.forEach(function (p) {
      if (!reduce) { p.x += p.vx + Math.sin(t * .0005 + p.y * .01) * .1; p.y += p.vy; if (p.y > aguaY) { p.y = -5; p.x = rnd(0, W); } if (p.x > W + 5) p.x = -5; if (p.x < -5) p.x = W + 5; }
    });
    for (i = 0; i < nieve.length; i++) {
      var p1 = nieve[i];
      for (var j = i + 1; j < nieve.length; j++) {
        var p2 = nieve[j], d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        if (d < D) linea(p1.x, p1.y, p2.x, p2.y, ORO, .22 * (1 - d / D));
      }
      if (p1.y > frenteY - D) {
        for (var q = 0; q < borde.length; q += 4) {
          var bb = borde[q], dd = Math.hypot(p1.x - bb.x, p1.y - bb.y);
          if (dd < D * .7) linea(p1.x, p1.y, bb.x, bb.y, HIELO, .25 * (1 - dd / (D * .7)));
        }
      }
      var dm = Math.hypot(p1.x - mouse.x, p1.y - mouse.y);
      if (dm < D * 1.3) linea(p1.x, p1.y, mouse.x, mouse.y, ORO, .35 * (1 - dm / (D * 1.3)));
      ctx.fillStyle = c(BLANCO, .8); ctx.beginPath(); ctx.arc(p1.x, p1.y, p1.r, 0, 6.283); ctx.fill();
    }
  }
  function mezcla(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map(Math.round); }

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
  proximaCaida = 2500;
  arrancar();
})();
