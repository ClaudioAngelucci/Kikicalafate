// Panel de administración de Kiki Calafate.
(function () {
  "use strict";
  const BASE = document.body.dataset.base || "";
  const root = document.getElementById("root");
  let ME = null;
  let SITE_URL = BASE ? "/" : (location.protocol + "//" + location.host.replace(/^admin\./, ""));

  // ================================================================ utilidades
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === "class") el.className = v;
        else if (k === "style") el.style.cssText = v;
        else if (k === "for") el.htmlFor = v;
        else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
        else if (k === "html") el.innerHTML = v;
        else if (["value", "checked", "disabled", "selected", "type", "placeholder", "name", "min", "max", "step", "rows", "multiple", "accept", "href", "src", "alt", "title", "target", "rel", "id", "autocomplete", "required", "readOnly"].includes(k)) el[k] = v;
        else el.setAttribute(k, v === true ? "" : v);
      }
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid instanceof Node ? kid : String(kid));
    }
    return el;
  }
  const money = (n) => "$" + Number(n || 0).toLocaleString("es-AR", { maximumFractionDigits: 2 });
  const arDay = (iso) => new Date(new Date(iso).getTime() - 3 * 3600000).toISOString().slice(0, 10);
  const today = () => arDay(new Date().toISOString());
  const fecha = (iso) => { const d = arDay(iso).split("-"); return Number(d[2]) + "/" + Number(d[1]) + "/" + d[0]; };
  const fechaHora = (iso) => new Date(iso).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const byOrden = (a, b) => (a.orden || 0) - (b.orden || 0);
  const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
  const SALE = ["Pagado", "Preparando", "Despachado", "Entregado"];
  const ESTADOS = ["Pendiente", "Confirmado", "Pagado", "Preparando", "Despachado", "Entregado", "Cancelado", "Devuelto"];

  async function api(method, url, body) {
    const opt = { method, headers: {}, credentials: "same-origin" };
    if (body !== undefined) { opt.headers["Content-Type"] = "application/json"; opt.body = JSON.stringify(body); }
    let r;
    try { r = await fetch(url, opt); } catch (e) { throw new Error("No hay conexión con el servidor"); }
    if (r.status === 401 && !url.includes("/auth/")) { showLogin("Tu sesión terminó. Volvé a ingresar."); throw new Error("Tu sesión terminó"); }
    const ct = r.headers.get("content-type") || "";
    const data = ct.includes("json") ? await r.json() : await r.text();
    if (!r.ok) throw new Error((data && data.error) || "Error " + r.status);
    return data;
  }
  function toast(msg, err) {
    const t = h("div", { class: "toast" + (err ? " err" : "") }, msg);
    document.getElementById("toasts").append(t);
    setTimeout(() => t.remove(), err ? 5000 : 2600);
  }
  async function intentar(fn, okMsg) {
    try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
    catch (e) { if (e.message !== "Tu sesión terminó") toast(e.message, true); throw e; }
  }

  function modal({ title, body, foot, wide, onClose }) {
    const fondo = h("div", { class: "modal-fondo" });
    const close = () => { fondo.remove(); document.removeEventListener("keydown", esc); onClose && onClose(); };
    const esc = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", esc);
    const box = h("div", { class: "modal" + (wide ? " ancho" : ""), role: "dialog", "aria-modal": "true" },
      h("div", { class: "modal-head" }, h("h3", null, title), h("button", { class: "x", type: "button", "aria-label": "Cerrar", onclick: close }, "×")),
      h("div", { class: "modal-body" }, body),
      foot ? h("div", { class: "modal-foot" }, foot) : null);
    fondo.append(box);
    fondo.addEventListener("mousedown", (e) => { if (e.target === fondo) close(); });
    document.body.append(fondo);
    const first = box.querySelector("input, select, textarea");
    if (first) setTimeout(() => first.focus(), 30);
    return { close, el: box };
  }
  function confirmar(texto, okLabel, danger) {
    return new Promise((resolve) => {
      let done = false;
      const m = modal({
        title: "Confirmar", body: h("p", null, texto),
        foot: [h("button", { class: "btn outline", type: "button", onclick: () => m.close() }, "Cancelar"),
          h("button", { class: danger === false ? "btn" : "btn danger", type: "button", onclick: () => { done = true; m.close(); resolve(true); } }, okLabel || "Eliminar")],
        onClose: () => { if (!done) resolve(false); }
      });
    });
  }

  // ---------- imágenes: se achican en el navegador antes de subirlas
  function fileToDataUrl(file, max) {
    max = max || 1600;
    return new Promise((resolve, reject) => {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return reject(new Error("Elegí una imagen JPG, PNG, WEBP o GIF"));
      if (file.type === "image/gif") {
        const fr = new FileReader(); fr.onload = () => resolve(fr.result); fr.onerror = () => reject(new Error("No se pudo leer el archivo")); fr.readAsDataURL(file); return;
      }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        let d = c.toDataURL("image/webp", 0.86);
        if (!d.startsWith("data:image/webp")) d = file.type === "image/png" ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.86);
        resolve(d);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("No se pudo abrir la imagen")); };
      img.src = url;
    });
  }
  async function uploadFile(file, biblioteca) {
    const data = await fileToDataUrl(file);
    const nombre = String(file.name || "").replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ");
    // Todo lo que se sube queda también en la biblioteca (Catálogo → Fotos).
    const r = await api("POST", "/api/admin/upload", { data, nombre, biblioteca: biblioteca !== false });
    return r.url;
  }
  // Sube varias fotos a la biblioteca (Catálogo → Fotos), mostrando el avance.
  async function subirABiblioteca(files, st) {
    const urls = [];
    for (let i = 0; i < files.length; i++) {
      if (st) st.textContent = "Subiendo " + (i + 1) + " de " + files.length + "…";
      try { urls.push(await uploadFile(files[i], true)); } catch (e) { toast(files[i].name + ": " + e.message, true); }
    }
    if (st) st.textContent = "";
    return urls;
  }
  // Miniatura de un elemento de la biblioteca (foto, o portada del video con ▶).
  function miniBiblio(x) {
    if (x.tipo !== "video") return h("img", { src: x.url, alt: x.nombre || "" });
    return h("span", { class: "mini-vid" }, x.poster ? h("img", { src: x.poster, alt: x.nombre || "" }) : h("video", { src: x.url, muted: true, preload: "metadata" }), h("span", { class: "play" }, "▶"));
  }
  // Ventana para elegir fotos de la biblioteca (se pueden marcar varias).
  async function elegirDeBiblioteca(onElegir, una, videos) {
    const deTipo = (l) => l.filter((x) => (x.tipo === "video") === !!videos);
    let lista = deTipo(await api("GET", "/api/admin/biblioteca"));
    const elegidas = [];
    const q = h("input", { type: "search", placeholder: "Buscar por nombre…", style: "flex:1;min-width:160px" });
    const st = h("span", { class: "subiendo" });
    const input = h("input", { type: "file", accept: videos ? "video/mp4" : "image/png,image/jpeg,image/webp,image/gif", multiple: !videos });
    const grid = h("div", { class: "biblio-grid" });
    const btnOk = h("button", { class: "btn", type: "button" }, "Agregar");
    const pintar = () => {
      const t = q.value.trim().toLowerCase();
      grid.innerHTML = "";
      const vis = lista.filter((x) => !t || (x.nombre || "").toLowerCase().includes(t));
      if (!vis.length) grid.append(h("p", { class: "help" }, lista.length ? "No hay nada con ese nombre." : videos ? "Todavía no hay videos en la biblioteca. Subilos con «Subir video»." : "Todavía no hay fotos en la biblioteca. Subilas con «Subir fotos»."));
      vis.forEach((x) => {
        const on = elegidas.includes(x.url);
        grid.append(h("button", { type: "button", class: "biblio-item" + (on ? " activo" : ""), title: x.nombre || "", onclick: () => {
          if (una) { onElegir([x.url]); m.close(); return; }
          const i = elegidas.indexOf(x.url); if (i >= 0) elegidas.splice(i, 1); else elegidas.push(x.url); pintar();
        } }, miniBiblio(x), on ? h("span", { class: "marca" }, String(elegidas.indexOf(x.url) + 1)) : null, h("small", null, x.nombre || "Sin nombre")));
      });
      btnOk.textContent = elegidas.length ? "Agregar " + elegidas.length + (elegidas.length === 1 ? " foto" : " fotos") : "Agregar";
      btnOk.disabled = !elegidas.length;
    };
    q.oninput = pintar;
    input.onchange = async () => {
      let urls = [];
      if (videos) { try { urls = [(await subirVideoConPortada(input.files[0], st)).url]; } catch (e) { toast(e.message, true); st.textContent = ""; } }
      else urls = await subirABiblioteca(Array.from(input.files), st);
      lista = deTipo(await api("GET", "/api/admin/biblioteca"));
      if (una && urls.length) { onElegir([urls[0]]); m.close(); return; }
      urls.forEach((u) => { if (!elegidas.includes(u)) elegidas.push(u); });
      pintar();
    };
    if (una) { input.multiple = false; btnOk.style.display = "none"; }
    const m = modal({ title: videos ? "Elegir de mis videos" : una ? "Elegir una foto" : "Elegir de mis fotos", wide: true,
      body: h("div", null, h("div", { style: "display:flex;gap:10px;align-items:center;margin-bottom:12px;flex-wrap:wrap" }, q, h("span", { class: "btn outline sm file-btn" }, videos ? "Subir video" : "Subir fotos", input), st), grid),
      foot: [h("button", { class: "btn outline", type: "button", onclick: () => m.close() }, "Cancelar"), btnOk] });
    btnOk.onclick = () => { onElegir(elegidas.slice()); m.close(); };
    pintar();
  }

  // ================================================================ formularios
  // Campo: { key, label, type, help, options, full, auto, placeholder, show(values), suggest, nullable }
  function buildForm(fields, values, opts) {
    opts = opts || {};
    const state = Object.assign({}, values);
    const wrap = h("div", { class: "form-row" });
    const refreshers = [];
    const changed = () => { refreshers.forEach((r) => r()); opts.onChange && opts.onChange(state); };
    for (const f of fields) {
      const width = f.width || (f.type === "date" ? "170px" : null);
      const fe = h("div", { class: "field" + (f.full ? " full" : "") + (f.auto ? " auto" : ""), style: width ? "flex:0 1 " + width : null });
      const ctrl = makeControl(f, state, changed);
      if (f.type !== "checkbox" && f.label) fe.append(h("label", { class: "lbl" }, f.label));
      fe.append(ctrl);
      if (f.help) fe.append(h("div", { class: "help" }, f.help));
      refreshers.push(() => { fe.style.display = f.show && !f.show(state) ? "none" : ""; ctrl.refresh && ctrl.refresh(state); });
      wrap.append(fe);
    }
    refreshers.forEach((r) => r());
    const own = () => { const o = {}; fields.forEach((f) => { if (f.key in state) o[f.key] = state[f.key]; }); return o; };
    return { el: wrap, values: () => state, own, refresh: changed };
  }

  function makeControl(f, state, changed) {
    const set = (v) => { state[f.key] = v; changed(); };
    const t = f.type || "text";
    if (t === "checkbox") {
      const inp = h("input", { type: "checkbox", checked: !!state[f.key], onchange: () => set(inp.checked) });
      return h("label", { class: "check" }, inp, f.label);
    }
    if (t === "textarea") {
      const ta = h("textarea", { rows: f.rows || 4, placeholder: f.placeholder || "", oninput: () => { state[f.key] = ta.value; } });
      ta.value = state[f.key] || "";
      if (f.rows && f.rows > 8) ta.style.minHeight = f.rows * 20 + "px";
      return ta;
    }
    if (t === "select") {
      const sel = h("select", { onchange: () => set(sel.value) });
      const fill = () => {
        const opts = typeof f.options === "function" ? f.options(state) : f.options;
        const cur = state[f.key] == null ? "" : String(state[f.key]);
        sel.innerHTML = "";
        opts.forEach(([v, l]) => sel.append(h("option", { value: v, selected: String(v) === cur }, l)));
        if (!opts.some(([v]) => String(v) === cur) && opts.length) { state[f.key] = opts[0][0]; }
      };
      fill();
      if (typeof f.options === "function") sel.refresh = fill;
      return sel;
    }
    if (t === "color") {
      const txt = h("input", { type: "text", value: state[f.key] || "#000000" });
      const pick = h("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(state[f.key]) ? state[f.key] : "#000000" });
      pick.oninput = () => { txt.value = pick.value.toUpperCase(); set(txt.value); };
      txt.oninput = () => { if (/^#[0-9a-f]{6}$/i.test(txt.value)) pick.value = txt.value; if (/^#[0-9a-f]{3,8}$/i.test(txt.value)) set(txt.value); };
      return h("div", { class: "color-campo" }, pick, txt);
    }
    if (t === "image") return imageControl(f, state, set);
    if (t === "video") return videoControl(f, state, set, changed);
    if (t === "images") return imagesControl(f, state, set);
    if (t === "talles") return tallesControl(f, state, set);
    if (t === "fotosColor") return fotosColorControl(f, state, set);
    if (t === "videos") return videosControl(f, state, set);
    // text, number, money, date, email, password, url
    const isNum = t === "number" || t === "money";
    const inp = h("input", {
      type: isNum ? "number" : t, placeholder: f.placeholder || "", step: isNum ? (f.step || "any") : null,
      min: f.min != null ? f.min : null, autocomplete: t === "password" ? "new-password" : "off"
    });
    const v = state[f.key];
    inp.value = v == null ? "" : v;
    inp.oninput = () => {
      if (isNum) state[f.key] = inp.value === "" ? (f.nullable ? null : 0) : Number(inp.value);
      else state[f.key] = inp.value;
      if (f.live) changed();
    };
    inp.onchange = () => changed();
    if (f.suggest) {
      const id = "dl-" + Math.random().toString(36).slice(2);
      const dl = h("datalist", { id }, (typeof f.suggest === "function" ? f.suggest() : f.suggest).map((s) => h("option", { value: s })));
      inp.setAttribute("list", id);
      return h("div", { style: "display:contents" }, inp, dl);
    }
    return inp;
  }

  function imageControl(f, state, set) {
    const wrap = h("div", { class: "imagen-campo" });
    const draw = () => {
      wrap.innerHTML = "";
      const url = state[f.key];
      if (url) wrap.append(h("img", { class: "thumb", src: url, alt: "" }));
      const input = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif" });
      const btn = h("span", { class: "btn outline sm file-btn" }, "Subir desde la compu", input);
      input.onchange = async () => {
        if (!input.files[0]) return;
        const st = h("span", { class: "subiendo" }, "Subiendo…"); wrap.append(st);
        try { const u = await uploadFile(input.files[0]); set(u); draw(); }
        catch (e) { toast(e.message, true); st.remove(); }
      };
      const deBiblio = h("button", { type: "button", class: "btn sm", onclick: () => elegirDeBiblioteca((urls) => { set(urls[0]); draw(); }, true) }, "Elegir de mis fotos");
      wrap.append(deBiblio, btn);
      if (url) wrap.append(h("button", { type: "button", class: "link rojo", onclick: () => { set(""); draw(); } }, "Quitar"));
      wrap.dataset.url = url || "";
    };
    draw();
    wrap.refresh = (st) => { if ((st[f.key] || "") !== wrap.dataset.url) draw(); };
    return wrap;
  }

  // ---------- videos MP4: se suben como archivo y, si falta, se saca una foto del video para usar de portada
  function subirVideo(file, onProgress) {
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest();
      const nombre = String(file.name || "").replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ");
      x.open("POST", "/api/admin/upload-video?nombre=" + encodeURIComponent(nombre));
      x.setRequestHeader("Content-Type", "video/mp4");
      x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100)); };
      x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch (e) { /* nada */ } if (x.status < 300) resolve(j); else reject(new Error(j.error || "No se pudo subir el video")); };
      x.onerror = () => reject(new Error("Se cortó la conexión mientras subía el video"));
      x.send(file);
    });
  }
  // Sube el video, le saca una foto de portada y la guarda en la biblioteca junto al video.
  async function subirVideoConPortada(file, st) {
    if (file.type && file.type !== "video/mp4") throw new Error("El video tiene que ser MP4");
    if (file.size > 15 * 1048576) throw new Error("El video pesa " + (file.size / 1048576).toFixed(1) + " MB. El máximo es 15 MB.");
    const r = await subirVideo(file, (pct) => { if (st) st.textContent = "Subiendo… " + pct + "%"; });
    if (st) st.textContent = "Preparando la portada…";
    let poster = "";
    const dd = await fotoDeVideo(r.url);
    if (dd) { try { poster = (await api("POST", "/api/admin/upload", { data: dd, nombre: "Portada de video", biblioteca: false })).url; await api("PUT", "/api/admin/biblioteca/poster", { url: r.url, poster }); } catch (e) { /* sin portada */ } }
    if (st) st.textContent = "";
    return { url: r.url, poster, mb: r.mb };
  }
  function fotoDeVideo(url) {
    return new Promise((resolve) => {
      const v = document.createElement("video");
      v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
      v.addEventListener("loadeddata", () => { v.currentTime = Math.min(1, (v.duration || 2) / 4); }, { once: true });
      v.addEventListener("seeked", () => {
        try {
          const c = document.createElement("canvas"); const k = Math.min(1, 1600 / v.videoWidth);
          c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
          c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
          let d = c.toDataURL("image/webp", .8); if (!d.startsWith("data:image/webp")) d = c.toDataURL("image/jpeg", .82);
          resolve(d);
        } catch (e) { resolve(null); }
      }, { once: true });
      v.addEventListener("error", () => resolve(null), { once: true });
      setTimeout(() => resolve(null), 15000);
    });
  }
  function videoControl(f, state, set, changed) {
    const wrap = h("div", { class: "imagen-campo", style: "align-items:flex-start;flex-direction:column;gap:8px" });
    const draw = () => {
      wrap.innerHTML = "";
      const url = state[f.key];
      if (url) wrap.append(h("video", { src: url, muted: true, loop: true, autoplay: true, playsinline: true, style: "width:220px;max-height:160px;border-radius:8px;border:1px solid var(--line2);background:#000;object-fit:cover" }));
      const input = h("input", { type: "file", accept: "video/mp4" });
      const st = h("span", { class: "subiendo" });
      input.onchange = async () => {
        const file = input.files[0]; if (!file) return;
        if (file.type && file.type !== "video/mp4") return toast("El video tiene que ser MP4", true);
        if (file.size > 15 * 1048576) return toast("El video pesa " + (file.size / 1048576).toFixed(1) + " MB. El máximo es 15 MB (ideal: menos de 5 MB).", true);
        if (file.size > 5 * 1048576) toast("Ojo: el video pesa " + (file.size / 1048576).toFixed(1) + " MB. Funciona, pero con menos de 5 MB carga más rápido en el celular.");
        try {
          const r = await subirVideo(file, (p) => { st.textContent = "Subiendo… " + p + "%"; });
          set(r.url);
          if (f.posterKey && !state[f.posterKey]) {
            st.textContent = "Sacando una foto del video para la portada…";
            const d = await fotoDeVideo(r.url);
            if (d) { try { const up = await api("POST", "/api/admin/upload", { data: d, nombre: "Portada de video", biblioteca: true }); state[f.posterKey] = up.url; changed(); } catch (e) { /* sin foto */ } }
          }
          toast("Video subido (" + r.mb + " MB)");
          draw(); if (f.onUpload) f.onUpload();
        } catch (e) { toast(e.message, true); st.textContent = ""; }
      };
      const deBiblio = h("button", { type: "button", class: "btn sm", onclick: async () => {
        const lista = await api("GET", "/api/admin/biblioteca");
        elegirDeBiblioteca((urls) => {
          const x = lista.find((y) => y.url === urls[0]) || {};
          set(urls[0]);
          if (f.posterKey && !state[f.posterKey] && x.poster) { state[f.posterKey] = x.poster; changed(); }
          draw();
        }, true, true);
      } }, "Elegir de mis videos");
      wrap.append(h("div", { style: "display:flex;gap:10px;align-items:center;flex-wrap:wrap" }, deBiblio,
        h("span", { class: "btn outline sm file-btn" }, "Subir desde la compu", input),
        url ? h("button", { type: "button", class: "link rojo", onclick: () => { set(""); draw(); } }, "Quitar") : null, st));
    };
    draw();
    return wrap;
  }

  function imagesControl(f, state, set) {
    const wrap = h("div");
    const draw = () => {
      const fotos = (state[f.key] || []).slice();
      wrap.innerHTML = "";
      const grid = h("div", { class: "fotos" });
      fotos.forEach((u, i) => {
        grid.append(h("div", { class: "foto" },
          h("img", { src: u, alt: "" }),
          i === 0 ? h("span", { class: "principal" }, "Principal") : null,
          h("div", { class: "ctrl" },
            h("button", { type: "button", class: "flecha", title: "Mover a la izquierda", disabled: i === 0, onclick: () => { fotos.splice(i - 1, 0, fotos.splice(i, 1)[0]); set(fotos); draw(); } }, "←"),
            h("button", { type: "button", class: "link rojo", onclick: () => { fotos.splice(i, 1); set(fotos); draw(); } }, "Quitar"),
            h("button", { type: "button", class: "flecha", title: "Mover a la derecha", disabled: i === fotos.length - 1, onclick: () => { fotos.splice(i + 1, 0, fotos.splice(i, 1)[0]); set(fotos); draw(); } }, "→"))));
      });
      const input = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif", multiple: true });
      const st = h("span", { class: "subiendo" });
      input.onchange = async () => {
        const files = Array.from(input.files);
        for (let i = 0; i < files.length; i++) {
          st.textContent = "Subiendo " + (i + 1) + " de " + files.length + "…";
          try { const u = await uploadFile(files[i]); fotos.push(u); set(fotos.slice()); }
          catch (e) { toast(e.message, true); }
        }
        draw();
      };
      const deBiblio = h("button", { type: "button", class: "btn sm", onclick: () => elegirDeBiblioteca((urls) => {
        urls.forEach((u) => { if (!fotos.includes(u)) fotos.push(u); }); set(fotos.slice()); draw();
      }) }, "Elegir de mis fotos");
      wrap.append(grid, h("div", { style: "margin-top:8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap" },
        deBiblio, h("span", { class: "btn outline sm file-btn" }, "Subir desde la compu", input), st));
    };
    draw();
    return wrap;
  }

  // Variantes del producto: cada fila es talle y/o color, con su stock y (opcional) su propio precio.
  function tallesControl(f, state, set) {
    const wrap = h("div", { class: "talles-editor" });
    const SZ = (f.sizes || []).map((x) => x.nombre), CL = (f.colors || []).map((x) => x.nombre);
    const draw = () => {
      const talles = (state[f.key] || []).map((t) => Object.assign({ color: "", precio: null }, t));
      const conStock = !!state.controlStock;
      const commit = () => { state[f.key] = talles; };
      wrap.innerHTML = "";
      if (!talles.length) wrap.append(h("div", { class: "help", style: "margin-bottom:6px" }, "Sin variantes (producto de talle y color únicos, como una gorra). Agregá talles y colores abajo."));
      else wrap.append(h("div", { class: "help" }, "Talle · Color · Cantidad · Precio propio (vacío = el precio del producto)"));
      talles.forEach((t, i) => {
        const sel = (opts, val, on) => { const x = h("select", { class: "sel", onchange: () => on(x.value) }, [h("option", { value: "" }, "—")].concat(Array.from(new Set(opts.concat(val ? [val] : []))).map((o) => h("option", { value: o, selected: o === val }, o)))); return x; };
        const nom = sel(SZ, t.nombre, (v) => { talles[i].nombre = v; set(talles); });
        const col = sel(CL, t.color, (v) => { talles[i].color = v; set(talles); });
        const stk = h("input", { type: "number", class: "stock", min: 0, step: 1, placeholder: "Cant.", title: "Cantidad", value: t.stock || "", oninput: () => { talles[i].stock = Math.max(0, parseInt(stk.value, 10) || 0); commit(); } });
        const pre = h("input", { type: "number", class: "stock", min: 0, step: "any", placeholder: "$", value: t.precio == null ? "" : t.precio, oninput: () => { talles[i].precio = pre.value === "" ? null : Number(pre.value); commit(); } });
        wrap.append(h("div", { class: "fila" }, nom, col, stk, pre,
          h("button", { type: "button", class: "flecha", disabled: i === 0, title: "Subir", onclick: () => { talles.splice(i - 1, 0, talles.splice(i, 1)[0]); set(talles); draw(); } }, "↑"),
          h("button", { type: "button", class: "flecha", disabled: i === talles.length - 1, title: "Bajar", onclick: () => { talles.splice(i + 1, 0, talles.splice(i, 1)[0]); set(talles); draw(); } }, "↓"),
          h("button", { type: "button", class: "link rojo", onclick: () => { talles.splice(i, 1); set(talles); draw(); } }, "Quitar")));
      });
      // Agregar rápido: un color con varios talles de una vez.
      const aC = h("select", null, [h("option", { value: "" }, "Sin color")].concat(CL.map((c) => h("option", { value: c }, c))));
      const checks = SZ.map((t) => { const cb = h("input", { type: "checkbox", value: t }); return { t, cb, el: h("label", { class: "chip", style: "display:inline-flex;gap:4px;align-items:center" }, cb, t) }; });
      const todos = h("button", { type: "button", class: "chip", onclick: () => { const all = !checks.every((x) => x.cb.checked); checks.forEach((x) => { x.cb.checked = all; }); } }, "Todos");
      const aQ = h("input", { type: "number", class: "stock", min: 0, step: 1, placeholder: "Cantidad", title: "Cantidad de cada talle", style: "width:90px" });
      const add = h("button", { type: "button", class: "btn outline sm", onclick: () => {
        const ts = checks.filter((x) => x.cb.checked).map((x) => x.t);
        const lista = ts.length ? ts : [""];
        if (!ts.length && !aC.value) return toast("Elegí al menos un talle o un color", true);
        let n = 0;
        lista.forEach((t) => { if (!talles.some((x) => x.nombre === t && x.color === aC.value)) { talles.push({ nombre: t, color: aC.value, stock: Math.max(0, parseInt(aQ.value, 10) || 0), precio: null }); n++; } });
        set(talles); draw(); toast(n ? n + " variante(s) agregada(s)" : "Ya estaban cargadas");
      } }, "Agregar");
      wrap.append(h("div", { class: "agregar-variantes" }, h("div", { class: "help", style: "margin:10px 0 4px" }, "Agregar variantes: elegí un color, marcá los talles y poné la cantidad de cada uno"),
        h("div", { class: "chips" }, aC, checks.map((x) => x.el), todos, aQ, add)));
    };
    let lastStock = !!state.controlStock;
    wrap.refresh = (st) => { if (!!st.controlStock !== lastStock) { lastStock = !!st.controlStock; draw(); } };
    draw();
    return wrap;
  }

  // Foto de cada color: elegís, entre las fotos del producto, cuál se muestra al tocar ese color en la tienda.
  // Videos del producto: cada uno con su portada y, si querés, el color al que corresponde.
  function videosControl(f, state, set) {
    const wrap = h("div", { class: "videos-prod" });
    const draw = () => {
      const vids = (state[f.key] || []).map((x) => Object.assign({}, x));
      const cols = Array.from(new Set((state.talles || []).map((t) => t.color).filter(Boolean)));
      wrap.innerHTML = "";
      vids.forEach((v, i) => {
        const sel = h("select", { onchange: () => { vids[i].color = sel.value; set(vids); } },
          h("option", { value: "" }, "Todos los colores"), cols.map((c) => h("option", { value: c, selected: v.color === c }, c)));
        wrap.append(h("div", { class: "video-fila" },
          h("video", { src: v.url, poster: v.poster || null, muted: true, loop: true, autoplay: true, playsinline: true }),
          h("div", { style: "display:flex;flex-direction:column;gap:6px" }, h("span", { class: "peq" }, "Color de este video"), sel,
            h("button", { type: "button", class: "link rojo", style: "align-self:flex-start", onclick: () => { vids.splice(i, 1); set(vids); draw(); } }, "Quitar video"))));
      });
      const input = h("input", { type: "file", accept: "video/mp4" });
      const st = h("span", { class: "subiendo" });
      input.onchange = async () => {
        const file = input.files[0]; if (!file) return;
        try { const r = await subirVideoConPortada(file, st); vids.push({ url: r.url, poster: r.poster, color: "" }); set(vids); toast("Video subido (" + r.mb + " MB)"); draw(); }
        catch (e) { toast(e.message, true); st.textContent = ""; }
      };
      const deBiblio = h("button", { type: "button", class: "btn sm", onclick: async () => {
        const lista = await api("GET", "/api/admin/biblioteca");
        elegirDeBiblioteca((urls) => {
          urls.forEach((u) => { if (!vids.some((v) => v.url === u)) { const x = lista.find((y) => y.url === u) || {}; vids.push({ url: u, poster: x.poster || "", color: "" }); } });
          set(vids); draw();
        }, false, true);
      } }, "Elegir de mis videos");
      wrap.append(h("div", { style: "display:flex;gap:10px;align-items:center;margin-top:6px;flex-wrap:wrap" }, deBiblio, h("span", { class: "btn outline sm file-btn" }, "Subir desde la compu", input), st));
    };
    let last = "";
    wrap.refresh = (st) => { const k = JSON.stringify((st.talles || []).map((t) => t.color)); if (k !== last) { last = k; draw(); } };
    draw();
    return wrap;
  }

  function fotosColorControl(f, state, set) {
    const wrap = h("div", { class: "fotos-color" });
    const draw = () => {
      const fotos = state.fotos || [], map = Object.assign({}, state.fotosColor || {});
      const cols = Array.from(new Set((state.talles || []).map((t) => t.color).filter(Boolean)));
      wrap.innerHTML = "";
      if (!cols.length) { wrap.append(h("div", { class: "help" }, "Cuando el producto tenga colores, acá elegís qué foto se muestra al tocar cada uno.")); return; }
      if (!fotos.length) { wrap.append(h("div", { class: "help" }, "Primero agregá las fotos del producto (una de cada color) y después elegí acá cuál corresponde a cada color.")); return; }
      cols.forEach((c) => {
        const row = h("div", { class: "fila", style: "display:flex;gap:8px;align-items:center;margin-bottom:6px;flex-wrap:wrap" }, h("span", { class: "b", style: "min-width:110px" }, c));
        const opts = [h("button", { type: "button", class: "chip" + (!map[c] ? " activo" : ""), onclick: () => { delete map[c]; set(map); draw(); } }, "Sin foto propia")];
        fotos.forEach((u, i) => opts.push(h("button", { type: "button", class: "foto-op" + (map[c] === u ? " activo" : ""), title: "Foto " + (i + 1), onclick: () => { map[c] = u; set(map); draw(); } },
          h("img", { src: u, alt: "Foto " + (i + 1), style: "width:44px;height:44px;object-fit:cover;border-radius:6px;display:block" }))));
        row.append(...opts); wrap.append(row);
      });
    };
    let last = "";
    wrap.refresh = (st) => { const k = JSON.stringify([st.fotos, (st.talles || []).map((t) => t.color)]); if (k !== last) { last = k; draw(); } };
    draw();
    return wrap;
  }

  function formModal({ title, fields, values, onSave, wide, extraFoot, saveLabel }) {
    const form = buildForm(fields, values);
    const err = h("div", { class: "error" });
    const btn = h("button", { class: "btn", type: "button" }, saveLabel || "Guardar");
    const m = modal({ title, wide, body: [form.el, err], foot: [extraFoot ? h("div", { class: "izq" }, extraFoot) : null, h("button", { class: "btn outline", type: "button", onclick: () => m.close() }, "Cancelar"), btn] });
    btn.onclick = async () => {
      err.textContent = ""; btn.disabled = true;
      try { await onSave(form.values()); m.close(); }
      catch (e) { err.textContent = e.message; }
      finally { btn.disabled = false; }
    };
    m.el.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.tagName === "INPUT" && e.target.type !== "file") { e.preventDefault(); btn.click(); } });
    return m;
  }

  // ================================================================ piezas comunes
  function pageHead(title, desc, right) {
    return h("div", { class: "page-head" },
      h("div", null, h("h1", null, title), desc ? h("p", { class: "desc" }, desc) : null),
      right ? h("div", { class: "der" }, right) : null);
  }
  function infoBox(titulo, items) {
    return h("div", { class: "info" }, h("strong", { class: "t" }, titulo), h("ul", null, items.map((i) => h("li", { html: i }))));
  }
  function pill(texto, color) { return h("span", { class: "pill " + (color || "gris") }, texto); }
  function estadoPill(e) {
    const c = { Pendiente: "dorado", Confirmado: "azul", Pagado: "verde", Preparando: "violeta", Despachado: "azul", Entregado: "verde", Cancelado: "rojo", Devuelto: "rojo", "En proceso": "azul", Resuelto: "verde", Rechazado: "rojo" }[e];
    return pill(e, c);
  }
  function tabla(headers, rows, emptyText) {
    return h("div", { class: "tabla-wrap" }, h("table", { class: "tabla" },
      h("thead", null, h("tr", null, headers.map((x) => typeof x === "string" ? h("th", null, x) : h("th", { class: x.cls || "" }, x.label)))),
      h("tbody", null, rows.length ? rows : h("tr", null, h("td", { class: "tabla-vacia", colspan: headers.length }, emptyText || "Todavía no hay nada cargado.")))));
  }
  function paginador(total, state, onChange) {
    const pages = Math.max(1, Math.ceil(total / state.size));
    if (state.page > pages) state.page = pages;
    const from = total ? (state.page - 1) * state.size + 1 : 0, to = Math.min(total, state.page * state.size);
    const sel = h("select", { onchange: () => { state.size = Number(sel.value); state.page = 1; onChange(); } }, [25, 50, 100].map((n) => h("option", { value: n, selected: n === state.size }, n)));
    return h("div", { class: "paginador" },
      h("div", { class: "izq" }, "Mostrar", sel, from + "–" + to + " de " + total),
      h("div", { class: "der" },
        h("button", { class: "btn outline sm", disabled: state.page <= 1, onclick: () => { state.page--; onChange(); } }, "Anterior"),
        "Página " + state.page + " de " + pages,
        h("button", { class: "btn outline sm", disabled: state.page >= pages, onclick: () => { state.page++; onChange(); } }, "Siguiente")));
  }
  function thumb(url) { return url ? h("img", { class: "thumb", src: url, alt: "", loading: "lazy" }) : h("span", { style: "color:#555" }, "—"); }
  function catPath(cats, id) {
    const parts = []; let c = cats.find((x) => x.id === id), g = 0;
    while (c && g++ < 20) { parts.unshift(c.nombre); c = cats.find((x) => x.id === c.parentId); }
    return parts.join(" › ");
  }
  function catTree(cats) {
    const out = [];
    const walk = (pid, depth) => cats.filter((c) => (c.parentId || "") === pid).sort(byOrden).forEach((c) => { out.push({ item: c, depth }); walk(c.id, depth + 1); });
    walk("", 0);
    cats.forEach((c) => { if (!out.some((o) => o.item === c)) out.push({ item: c, depth: 0 }); });
    return out;
  }
  function catOptions(cats, emptyLabel) {
    return [["", emptyLabel || "— Sin categoría —"]].concat(catTree(cats).map(({ item, depth }) => [item.id, "  ".repeat(depth * 2) + (depth ? "└ " : "") + item.nombre]));
  }

  // ---------- listado genérico con alta, edición, orden y borrado
  // cfg: col, fields(items), columns[{label, cell(item, ctx)}], inlineAdd, addLabel, addTitle, newDefaults,
  //      sortable, groupKey, arrange(items), filter(item), toggle{key,on,off}, label(item), afterCreate, extraActions(item, ctx),
  //      editTitle, wide, emptyText, onLoaded(items)
  async function crud(container, cfg) {
    container.innerHTML = "";
    container.append(h("div", { class: "cargando" }, "Cargando…"));
    let items = [];
    const reload = async () => {
      items = await api("GET", "/api/admin/" + cfg.col);
      if (cfg.onLoaded) await cfg.onLoaded(items);
      draw();
    };
    const save = async (item, values) => {
      if (item) await api("PUT", "/api/admin/" + cfg.col + "/" + item.id, values);
      else {
        const created = await api("POST", "/api/admin/" + cfg.col, values);
        if (cfg.afterCreate) await cfg.afterCreate(created, values);
      }
      await reload();
    };
    const editar = (item) => formModal({
      title: item ? (cfg.editTitle || "Editar") : (cfg.addTitle || "Agregar"), wide: cfg.wide,
      fields: cfg.fields(items, item), values: item ? Object.assign({}, item) : Object.assign({}, cfg.newDefaults || {}),
      onSave: async (v) => { await save(item, v); toast("Guardado"); }
    });
    const borrar = async (item) => {
      if (!(await confirmar("¿Eliminar «" + (cfg.label ? cfg.label(item) : item.id) + "»? No se puede deshacer."))) return;
      await intentar(async () => { await api("DELETE", "/api/admin/" + cfg.col + "/" + item.id); await reload(); }, "Eliminado");
    };
    const mover = async (item, dir, siblings) => {
      const ids = siblings.map((s) => s.id);
      const i = ids.indexOf(item.id), j = i + dir;
      if (j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j], ids[i]];
      await intentar(async () => { await api("POST", "/api/admin/" + cfg.col + "/reorder", { ids }); await reload(); });
    };
    const ctx = { reload, editar, borrar, get items() { return items; } };

    function draw() {
      container.innerHTML = "";
      if (cfg.inlineAdd) {
        const form = buildForm(cfg.fields(items, null).filter((f) => !f.editOnly), Object.assign({}, cfg.newDefaults || {}));
        const err = h("div", { class: "error", style: "margin-top:8px" });
        const btn = h("button", { class: "btn", type: "button" }, cfg.addLabel || "Agregar");
        btn.onclick = async () => {
          err.textContent = ""; btn.disabled = true;
          try { await save(null, form.values()); toast("Agregado"); }
          catch (e) { err.textContent = e.message; btn.disabled = false; }
        };
        form.el.append(h("div", { class: "field auto" }, btn));
        container.append(h("div", { class: "card" }, form.el, err));
      }
      let list = items.slice();
      if (cfg.filter) list = list.filter(cfg.filter);
      let arranged = cfg.arrange ? cfg.arrange(list) : list.sort(byOrden).map((item) => ({ item, depth: 0 }));
      const groupOf = (it) => cfg.groupKey ? (it[cfg.groupKey] || "") : "";
      const rows = arranged.map(({ item, depth }) => {
        const siblings = arranged.map((a) => a.item).filter((x) => groupOf(x) === groupOf(item));
        const idx = siblings.indexOf(item);
        const acciones = h("td", { class: "acciones" },
          cfg.sortable ? [h("button", { class: "flecha", title: "Subir", disabled: idx === 0, onclick: () => mover(item, -1, siblings) }, "↑"),
            h("button", { class: "flecha", title: "Bajar", disabled: idx === siblings.length - 1, onclick: () => mover(item, 1, siblings) }, "↓"), " "] : null,
          cfg.extraActions ? cfg.extraActions(item, ctx) : null,
          cfg.toggle ? h("button", { class: "link", onclick: () => intentar(async () => { await api("PUT", "/api/admin/" + cfg.col + "/" + item.id, { [cfg.toggle.key]: !item[cfg.toggle.key] }); await reload(); }) }, item[cfg.toggle.key] ? cfg.toggle.hide || "Ocultar" : cfg.toggle.show || "Mostrar") : null,
          cfg.noEdit ? null : h("button", { class: "link", onclick: () => editar(item) }, "Editar"),
          cfg.noDelete ? null : h("button", { class: "link rojo", onclick: () => borrar(item) }, "Eliminar"));
        return h("tr", null, cfg.columns.map((c) => h("td", { class: c.cls || "" }, c.cell(item, depth, ctx))), acciones);
      });
      container.append(tabla(cfg.columns.map((c) => ({ label: c.label, cls: c.cls })).concat([""]), rows, cfg.emptyText));
    }
    await reload();
    return ctx;
  }

  // ================================================================ login y estructura
  function showLogin(msg) {
    ME = null;
    document.querySelectorAll(".modal-fondo").forEach((m) => m.remove());
    const email = h("input", { type: "email", autocomplete: "username", required: true });
    const pass = h("input", { type: "password", autocomplete: "current-password", required: true });
    const err = h("div", { class: "error" }, msg || "");
    const btn = h("button", { class: "btn", type: "submit" }, "Ingresar");
    const form = h("form", null,
      h("h1", null, "Kiki Calafate — Admin"),
      h("p", { class: "sub" }, "Acceso exclusivo para staff y administradores."),
      h("label", { for: "lg-email" }, "Email"), email,
      h("label", { for: "lg-pass" }, "Contraseña"), pass, btn, err);
    email.id = "lg-email"; pass.id = "lg-pass";
    form.onsubmit = async (e) => {
      e.preventDefault(); err.textContent = ""; btn.disabled = true;
      try {
        const r = await api("POST", "/api/auth/login", { email: email.value, password: pass.value });
        ME = r.user; startApp();
      } catch (er) { err.textContent = er.message; btn.disabled = false; }
    };
    root.innerHTML = "";
    root.append(h("div", { class: "login" }, form));
    if (location.pathname.replace(BASE, "") !== "/login") history.replaceState(null, "", BASE + "/login");
    setTimeout(() => email.focus(), 30);
  }

  const NAV = [
    ["Tienda", [["dashboard", "Dashboard"], ["pedidos", "Pedidos"], ["calendario", "Calendario"], ["arrepentimientos", "Arrepentimientos"], ["cupones", "Cupones"]]],
    ["Catálogo", [["productos", "Productos"], ["stock", "Stock"], ["categorias", "Categorías"], ["talles", "Talles"], ["colores", "Colores"], ["fotos", "Fotos"]]],
    ["Contenido", [["banners", "Banners"], ["portada", "Página principal"], ["beneficios", "Beneficios"], ["navegacion", "Navegación"], ["nosotros", "Nosotros"], ["preguntas", "Preguntas frecuentes"], ["paginas", "Páginas"]]],
    ["Configuración", [["diseno", "Diseño"], ["configuracion", "Configuración"], ["usuarios", "Usuarios"], ["bitacora", "Bitácora"]], true]
  ];
  let sidebar, contenido, badges = {};

  function cambiarPassword(forzado) {
    const v = { actual: "", nueva: "", repetir: "" };
    const m = formModal({
      title: forzado ? "Elegí una contraseña nueva" : "Cambiar contraseña", saveLabel: "Cambiar contraseña",
      fields: [
        { key: "actual", label: "Contraseña actual", type: "password", full: true },
        { key: "nueva", label: "Contraseña nueva (mínimo 8 caracteres)", type: "password", full: true },
        { key: "repetir", label: "Repetir contraseña nueva", type: "password", full: true }
      ],
      values: v,
      onSave: async (x) => {
        if (x.nueva !== x.repetir) throw new Error("Las contraseñas nuevas no coinciden");
        await api("POST", "/api/auth/password", { actual: x.actual, nueva: x.nueva });
        ME.debeCambiar = false; toast("Contraseña cambiada");
      }
    });
    if (forzado) m.el.querySelector(".modal-body").prepend(h("div", { class: "info" }, "Estás usando una contraseña temporal. Cambiala ahora para proteger el panel."));
  }

  function startApp() {
    sidebar = h("nav", { class: "sidebar", "aria-label": "Secciones" });
    sidebar.append(h("a", { class: "marca", href: BASE + "/dashboard", "data-route": "dashboard" }, "Kiki Calafate"));
    for (const [grupo, items, adminOnly] of NAV) {
      if (adminOnly && ME.rol !== "admin") continue;
      sidebar.append(h("h6", null, grupo));
      for (const [route, label] of items) {
        sidebar.append(h("a", { class: "item", href: BASE + "/" + route, "data-route": route }, label, h("span", { class: "badge", "data-badge": route, style: "display:none" })));
      }
    }
    sidebar.append(h("a", { class: "ver-tienda", href: SITE_URL, target: "_blank", rel: "noopener" }, "Ver tienda ↗"));
    contenido = h("div", { class: "contenido" });
    const topbar = h("div", { class: "topbar" },
      h("div", { style: "display:flex;align-items:center;gap:10px" },
        h("button", { class: "btn outline sm menu-btn", type: "button", onclick: () => sidebar.classList.toggle("abierta") }, "☰"),
        h("span", { class: "quien" }, (ME.nombre || ME.email) + " · " + (ME.rol === "admin" ? "ADMIN" : "STAFF"))),
      h("div", { class: "acciones" },
        h("button", { class: "btn outline sm", type: "button", onclick: () => cambiarPassword(false) }, "Cambiar contraseña"),
        h("button", { class: "btn outline sm", type: "button", onclick: async () => { try { await api("POST", "/api/auth/logout", {}); } catch (e) { /* nada */ } showLogin(); } }, "Cerrar sesión")));
    root.innerHTML = "";
    const main = h("div", { class: "main" }, topbar, contenido);
    main.addEventListener("mousedown", (e) => { if (sidebar.classList.contains("abierta") && !e.target.closest(".menu-btn")) sidebar.classList.remove("abierta"); });
    root.append(h("div", { class: "layout" }, sidebar, main));
    sidebar.addEventListener("click", (e) => {
      const a = e.target.closest("a[data-route]");
      if (!a || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); sidebar.classList.remove("abierta"); go(a.dataset.route);
    });
    let route = location.pathname.slice(BASE.length).replace(/^\/+|\/+$/g, "") || "dashboard";
    if (route === "login") route = "dashboard";
    go(route, true);
    if (ME.debeCambiar) cambiarPassword(true);
  }

  async function actualizarBadges() {
    try {
      const s = await api("GET", "/api/admin/summary");
      badges = { pedidos: s.orders.filter((o) => o.estado === "Pendiente").length, arrepentimientos: s.retractionsPendientes };
      document.querySelectorAll("[data-badge]").forEach((b) => {
        const n = badges[b.dataset.badge] || 0;
        b.textContent = n; b.style.display = n ? "" : "none";
      });
      return s;
    } catch (e) { return null; }
  }

  function go(route, replace) {
    const page = PAGES[route] ? route : "dashboard";
    const url = BASE + "/" + page;
    if (replace) history.replaceState(null, "", url); else if (location.pathname !== url) history.pushState(null, "", url);
    sidebar.querySelectorAll("a.item").forEach((a) => a.classList.toggle("activo", a.dataset.route === page));
    contenido.innerHTML = "";
    window.scrollTo(0, 0);
    const label = (NAV.flatMap((g) => g[1]).find((x) => x[0] === page) || [])[1];
    document.title = (label ? label + " · " : "") + "Kiki Calafate — Admin";
    Promise.resolve(PAGES[page](contenido)).catch((e) => {
      if (e.message !== "Tu sesión terminó") contenido.append(h("div", { class: "error" }, "No se pudo cargar: " + e.message));
    });
    actualizarBadges();
  }
  window.addEventListener("popstate", () => {
    if (!ME) return;
    const route = location.pathname.slice(BASE.length).replace(/^\/+|\/+$/g, "") || "dashboard";
    go(route, true);
  });

  // ================================================================ páginas
  const PAGES = {};

  // ---------------------------------------------------------- Dashboard
  PAGES.dashboard = async (c) => {
    c.append(pageHead("Dashboard", "Resumen de ventas y pedidos."));
    const s = await api("GET", "/api/admin/summary");
    const hoy = today(), mes = hoy.slice(0, 7);
    const ventas = s.orders.filter((o) => SALE.includes(o.estado));
    const dia = ventas.filter((o) => arDay(o.fechaVenta || o.fecha) === hoy);
    const delMes = ventas.filter((o) => arDay(o.fechaVenta || o.fecha).slice(0, 7) === mes);
    const unidades = delMes.reduce((n, o) => n + o.items.reduce((m, i) => m + i.cantidad, 0), 0);
    const cuenta = (est) => s.orders.filter((o) => est.includes(o.estado)).length;
    const sinStock = s.products.filter((p) => p.publicado && p.controlStock && (p.talles && p.talles.length ? !p.talles.some((t) => t.stock > 0) : !(p.stock > 0))).length;
    const stat = (l, v, route) => h("div", { class: "stat" + (route ? " link-stat" : ""), onclick: route ? () => go(route) : null }, h("div", { class: "l" }, l), h("div", { class: "v" }, v));
    c.append(h("div", { class: "stats" },
      stat("Ventas del día", money(dia.reduce((n, o) => n + o.total, 0)), "calendario"),
      stat("Ventas del mes", money(delMes.reduce((n, o) => n + o.total, 0)), "calendario"),
      stat("Productos vendidos (mes)", unidades, "calendario"),
      stat("Pedidos pendientes", cuenta(["Pendiente", "Confirmado"]), "pedidos"),
      stat("Pedidos preparando", cuenta(["Pagado", "Preparando"]), "pedidos"),
      stat("Pedidos despachados", cuenta(["Despachado"]), "pedidos"),
      stat("Pedidos entregados", cuenta(["Entregado"]), "pedidos"),
      stat("Pedidos cancelados/devueltos", cuenta(["Cancelado", "Devuelto"]), "pedidos"),
      stat("Productos sin stock", sinStock, "productos"),
      stat("Arrepentimientos pendientes", s.retractionsPendientes, "arrepentimientos")));
    c.append(h("h2", { class: "sub", style: "margin-bottom:10px" }, "Últimos pedidos"));
    const ult = s.orders.slice(0, 8);
    c.append(tabla(["Pedido", "Cliente", "Fecha", { label: "Total", cls: "num" }, "Estado"],
      ult.map((o) => h("tr", { class: "click", onclick: () => verPedido(o.id, () => go("dashboard", true)) },
        h("td", { class: "b" }, o.numero), h("td", null, o.cliente.nombre || "—"), h("td", null, fecha(o.fecha)),
        h("td", { class: "num" }, money(o.total)), h("td", null, estadoPill(o.estado)))),
      "Todavía no llegaron pedidos. Cuando un cliente toque «Enviar pedido por WhatsApp» en la tienda, aparece acá."));
  };

  // ---------------------------------------------------------- Pedidos
  async function verPedido(id, onChange) {
    const orders = await api("GET", "/api/admin/orders");
    const o = orders.find((x) => x.id === id);
    if (!o) return toast("El pedido ya no existe", true);
    const sel = h("select", null, ESTADOS.map((e) => h("option", { value: e, selected: e === o.estado }, e)));
    const notas = h("textarea", { rows: 3, placeholder: "Notas internas (talles confirmados, forma de pago, envío…)" }); notas.value = o.notas || "";
    const nombre = h("input", { type: "text", value: o.cliente.nombre || "" });
    const tel = h("input", { type: "text", value: o.cliente.telefono || "" });
    const telLimpio = (o.cliente.telefono || "").replace(/\D/g, "");
    const body = [
      h("div", { class: "kv" },
        h("span", { class: "k" }, "Fecha"), h("span", null, fechaHora(o.fecha)),
        h("span", { class: "k" }, "Origen"), h("span", null, o.origen === "presencial" ? "Venta presencial" : "Tienda web (WhatsApp)"),
        o.cupon ? [h("span", { class: "k" }, "Cupón"), h("span", null, o.cupon + " (−" + money(o.descuento) + ")")] : null),
      h("div", { class: "form-row" },
        h("div", { class: "field" }, h("label", { class: "lbl" }, "Cliente"), nombre),
        h("div", { class: "field" }, h("label", { class: "lbl" }, "Teléfono"), tel)),
      tabla(["Producto", "Talle", { label: "Cant.", cls: "num" }, { label: "Precio", cls: "num" }, { label: "Subtotal", cls: "num" }],
        o.items.map((i) => h("tr", null, h("td", null, i.nombre, i.codigo ? h("span", { class: "peq" }, i.codigo) : null), h("td", null, [i.talle, i.color].filter(Boolean).join(" / ") || "—"),
          h("td", { class: "num" }, i.cantidad), h("td", { class: "num" }, money(i.precio)), h("td", { class: "num" }, money(i.precio * i.cantidad))))
        .concat(o.descuento ? [h("tr", null, h("td", { colspan: 4, class: "num" }, "Descuento"), h("td", { class: "num" }, "−" + money(o.descuento)))] : [])
        .concat([h("tr", null, h("td", { colspan: 4, class: "num b" }, "Total"), h("td", { class: "num b" }, money(o.total)))])),
      h("div", { class: "form-row" },
        h("div", { class: "field" }, h("label", { class: "lbl" }, "Estado"), sel,
          h("div", { class: "help" }, "Al pasar a Pagado/Preparando/Despachado/Entregado se descuenta el stock de los productos con control de stock. Si se cancela o devuelve, el stock vuelve."))),
      h("div", { class: "field full" }, h("label", { class: "lbl" }, "Notas"), notas),
      o.historial && o.historial.length ? h("div", { class: "help" }, "Historial: " + o.historial.map((x) => fechaHora(x.fecha) + " " + x.estado).join(" · ")) : null
    ];
    const guardar = h("button", { class: "btn", type: "button" }, "Guardar");
    const m = modal({
      title: "Pedido " + o.numero, wide: true, body,
      foot: [h("div", { class: "izq", style: "display:flex;gap:8px" },
        telLimpio ? h("a", { class: "btn outline sm", href: "https://wa.me/" + telLimpio, target: "_blank", rel: "noopener" }, "WhatsApp al cliente") : null,
        ME.rol === "admin" ? h("button", { class: "btn danger sm", type: "button", onclick: async () => {
          if (!(await confirmar("¿Borrar el pedido " + o.numero + "? Si había descontado stock, se devuelve."))) return;
          await intentar(() => api("DELETE", "/api/admin/orders/" + o.id), "Pedido borrado"); m.close(); onChange && onChange();
        } }, "Borrar pedido") : null),
        h("button", { class: "btn outline", type: "button", onclick: () => m.close() }, "Cerrar"), guardar]
    });
    guardar.onclick = async () => {
      guardar.disabled = true;
      try {
        await intentar(() => api("PUT", "/api/admin/orders/" + o.id, { estado: sel.value, notas: notas.value, cliente: { nombre: nombre.value, telefono: tel.value } }), "Pedido actualizado");
        m.close(); onChange && onChange();
      } catch (e) { guardar.disabled = false; }
    };
  }

  async function ventaPresencial(onDone) {
    const products = (await api("GET", "/api/admin/products")).sort((a, b) => a.nombre.localeCompare(b.nombre));
    const lineas = [];
    const cont = h("div");
    const totalEl = h("div", { class: "b", style: "text-align:right;font-size:15px" });
    const descInp = h("input", { type: "number", min: 0, value: 0, oninput: () => calc() });
    const calc = () => {
      const sub = lineas.reduce((s, l) => s + (Number(l.precio) || 0) * (Number(l.cantidad) || 0), 0);
      totalEl.textContent = "Total: " + money(Math.max(0, sub - (Number(descInp.value) || 0)));
    };
    const draw = () => {
      cont.innerHTML = "";
      lineas.forEach((l, i) => {
        const p = products.find((x) => x.id === l.productId);
        const prodSel = h("select", { onchange: () => { l.productId = prodSel.value; const np = products.find((x) => x.id === l.productId); l.precio = np.precio; l.talle = np.talles.length ? np.talles[0].nombre : ""; l.color = np.talles.length ? (np.talles[0].color || "") : ""; l.precio = np.talles.length && np.talles[0].precio != null ? np.talles[0].precio : np.precio; draw(); } },
          products.map((x) => h("option", { value: x.id, selected: x.id === l.productId }, x.nombre + (x.codigo ? " (" + x.codigo + ")" : ""))));
        const talleSel = p && p.talles.length ? h("select", { onchange: () => { const t = p.talles[Number(talleSel.value)]; l.talle = t.nombre; l.color = t.color || ""; if (t.precio != null) l.precio = t.precio; draw(); } }, p.talles.map((t, k) => h("option", { value: k, selected: t.nombre === l.talle && (t.color || "") === (l.color || "") }, ([t.nombre, t.color].filter(Boolean).join(" / ")) + (p.controlStock ? " · " + t.stock + " en stock" : "")))) : h("span", { class: "help" }, "Sin variantes");
        const cant = h("input", { type: "number", min: 1, value: l.cantidad, oninput: () => { l.cantidad = Number(cant.value) || 1; calc(); } });
        const pre = h("input", { type: "number", min: 0, value: l.precio, oninput: () => { l.precio = Number(pre.value) || 0; calc(); } });
        cont.append(h("div", { class: "form-row", style: "margin-bottom:8px" },
          h("div", { class: "field", style: "flex:3 1 220px" }, i === 0 ? h("label", { class: "lbl" }, "Producto") : null, prodSel),
          h("div", { class: "field", style: "flex:1 1 90px" }, i === 0 ? h("label", { class: "lbl" }, "Talle") : null, talleSel),
          h("div", { class: "field", style: "flex:0 0 80px;min-width:0" }, i === 0 ? h("label", { class: "lbl" }, "Cant.") : null, cant),
          h("div", { class: "field", style: "flex:0 0 110px;min-width:0" }, i === 0 ? h("label", { class: "lbl" }, "Precio c/u") : null, pre),
          h("div", { class: "field auto" }, h("button", { class: "link rojo", type: "button", onclick: () => { lineas.splice(i, 1); draw(); } }, "Quitar"))));
      });
      calc();
    };
    const agregarLinea = () => {
      if (!products.length) return toast("Primero cargá productos", true);
      const p = products[0];
      lineas.push({ productId: p.id, talle: p.talles.length ? p.talles[0].nombre : "", color: p.talles.length ? (p.talles[0].color || "") : "", cantidad: 1, precio: p.talles.length && p.talles[0].precio != null ? p.talles[0].precio : p.precio }); draw();
    };
    agregarLinea();
    const form = buildForm([
      { key: "nombre", label: "Cliente (opcional)" },
      { key: "fecha", label: "Fecha", type: "date" },
      { key: "estado", label: "Estado", type: "select", options: ESTADOS.map((e) => [e, e]) }
    ], { nombre: "", fecha: today(), estado: "Entregado" });
    const err = h("div", { class: "error" });
    const btn = h("button", { class: "btn", type: "button" }, "Registrar venta");
    const m = modal({
      title: "Registrar venta presencial", wide: true,
      body: [h("p", { class: "desc" }, "Para ventas en el local o por otros medios. Cuenta en el calendario y en el dashboard, y descuenta stock si el producto lo controla."),
        form.el, cont, h("button", { class: "btn outline sm", type: "button", style: "align-self:flex-start", onclick: agregarLinea }, "+ Agregar producto"),
        h("div", { class: "form-row" }, h("div", { class: "field", style: "flex:0 0 160px" }, h("label", { class: "lbl" }, "Descuento ($)"), descInp), h("div", { class: "field" }, totalEl)), err],
      foot: [h("button", { class: "btn outline", type: "button", onclick: () => m.close() }, "Cancelar"), btn]
    });
    btn.onclick = async () => {
      err.textContent = ""; btn.disabled = true;
      const v = form.values();
      try {
        await api("POST", "/api/admin/orders", { cliente: { nombre: v.nombre }, fecha: v.fecha, estado: v.estado, descuento: Number(descInp.value) || 0, items: lineas });
        toast("Venta registrada"); m.close(); onDone && onDone();
      } catch (e) { err.textContent = e.message; btn.disabled = false; }
    };
  }

  PAGES.pedidos = async (c) => {
    const st = { estado: "", q: "", page: 1, size: 25 };
    const sel = h("select", { style: "width:auto" }, [["", "Todos"]].concat(ESTADOS.map((e) => [e, e])).map(([v, l]) => h("option", { value: v }, l)));
    const q = h("input", { type: "search", placeholder: "Buscar por número o cliente…", style: "max-width:260px" });
    c.append(pageHead("Pedidos", "Los pedidos que los clientes mandan desde la tienda por WhatsApp y las ventas presenciales. Tocá uno para ver el detalle y cambiar su estado.",
      h("button", { class: "btn", type: "button", onclick: () => ventaPresencial(load) }, "Registrar venta presencial")));
    c.append(h("div", { class: "form-row", style: "margin-bottom:14px" }, h("div", { class: "field auto" }, h("label", { class: "lbl" }, "Estado"), sel), h("div", { class: "field" }, h("label", { class: "lbl" }, "Buscar"), q)));
    const lista = h("div");
    c.append(lista);
    let orders = [];
    const draw = () => {
      const t = st.q.toLowerCase();
      const f = orders.filter((o) => (!st.estado || o.estado === st.estado) && (!t || (o.numero + " " + o.cliente.nombre + " " + o.cliente.telefono).toLowerCase().includes(t)));
      const page = f.slice((st.page - 1) * st.size, st.page * st.size);
      lista.innerHTML = "";
      lista.append(tabla(["Pedido", "Cliente", "Fecha", { label: "Total", cls: "num" }, "Estado", ""],
        page.map((o) => h("tr", { class: "click", onclick: () => verPedido(o.id, load) },
          h("td", { class: "b" }, o.numero, o.origen === "presencial" ? h("span", { class: "peq" }, "Venta presencial") : null),
          h("td", null, o.cliente.nombre || "—", o.cliente.telefono ? h("span", { class: "peq" }, o.cliente.telefono) : null),
          h("td", null, fecha(o.fecha)), h("td", { class: "num" }, money(o.total)), h("td", null, estadoPill(o.estado)),
          h("td", { class: "acciones" }, h("button", { class: "link" }, "Ver")))),
        orders.length ? "No hay pedidos con ese filtro." : "Todavía no hay pedidos."));
      lista.append(paginador(f.length, st, draw));
    };
    const load = async () => { orders = await api("GET", "/api/admin/orders"); draw(); actualizarBadges(); };
    sel.onchange = () => { st.estado = sel.value; st.page = 1; draw(); };
    q.oninput = () => { st.q = q.value; st.page = 1; draw(); };
    await load();
  };

  // ---------------------------------------------------------- Calendario
  PAGES.calendario = async (c) => {
    const orders = (await api("GET", "/api/admin/orders")).filter((o) => SALE.includes(o.estado));
    const dayOf = (o) => arDay(o.fechaVenta || o.fecha);
    const hoy = today();
    const st = { modo: "mes", y: Number(hoy.slice(0, 4)), m: Number(hoy.slice(5, 7)) - 1, sel: null };
    const head = h("div", { class: "cal-head" });
    c.append(pageHead("Calendario", "Las ventas de cada día. Tocá un día para ver qué se vendió.", head));
    const stats = h("div", { class: "stats" });
    const body = h("div");
    c.append(stats, body);
    const resumen = (list) => {
      stats.innerHTML = "";
      const st2 = (l, v) => h("div", { class: "stat" }, h("div", { class: "l" }, l), h("div", { class: "v" }, v));
      stats.append(st2(st.modo === "mes" ? "Ventas del mes" : "Ventas del año", list.length),
        st2("Unidades vendidas", list.reduce((n, o) => n + o.items.reduce((m, i) => m + i.cantidad, 0), 0)),
        st2("Facturado", money(list.reduce((n, o) => n + o.total, 0))));
    };
    const draw = () => {
      head.innerHTML = "";
      head.append(h("div", { class: "seg" },
        h("button", { class: st.modo === "mes" ? "activo" : "", onclick: () => { st.modo = "mes"; draw(); } }, "Mes"),
        h("button", { class: st.modo === "anio" ? "activo" : "", onclick: () => { st.modo = "anio"; draw(); } }, "Año")),
        h("button", { class: "cal-nav", "aria-label": "Anterior", onclick: () => { if (st.modo === "mes") { st.m--; if (st.m < 0) { st.m = 11; st.y--; } } else st.y--; st.sel = null; draw(); } }, "‹"),
        h("span", { class: "cal-titulo" }, st.modo === "mes" ? MESES[st.m] + " " + st.y : String(st.y)),
        h("button", { class: "cal-nav", "aria-label": "Siguiente", onclick: () => { if (st.modo === "mes") { st.m++; if (st.m > 11) { st.m = 0; st.y++; } } else st.y++; st.sel = null; draw(); } }, "›"));
      body.innerHTML = "";
      if (st.modo === "anio") {
        const list = orders.filter((o) => dayOf(o).startsWith(st.y + "-"));
        resumen(list);
        body.append(h("div", { class: "cal-anio" }, MESES.map((nm, i) => {
          const key = st.y + "-" + String(i + 1).padStart(2, "0");
          const l = list.filter((o) => dayOf(o).startsWith(key));
          return h("button", { class: "cal-mes", onclick: () => { st.modo = "mes"; st.m = i; draw(); } },
            h("div", { class: "t" }, nm), h("div", { class: "m" }, money(l.reduce((n, o) => n + o.total, 0))), h("div", { class: "peq", style: "color:var(--muted);font-size:12px" }, l.length + " ventas"));
        })));
        return;
      }
      const key = st.y + "-" + String(st.m + 1).padStart(2, "0");
      const list = orders.filter((o) => dayOf(o).startsWith(key));
      resumen(list);
      const grid = h("div", { class: "cal-grid" }, ["LU", "MA", "MI", "JU", "VI", "SÁ", "DO"].map((d) => h("div", { class: "dow" }, d)));
      const first = new Date(Date.UTC(st.y, st.m, 1)).getUTCDay();
      const offset = (first + 6) % 7;
      const dias = new Date(Date.UTC(st.y, st.m + 1, 0)).getUTCDate();
      for (let i = 0; i < offset; i++) grid.append(h("div"));
      for (let d = 1; d <= dias; d++) {
        const dk = key + "-" + String(d).padStart(2, "0");
        const l = list.filter((o) => dayOf(o) === dk);
        grid.append(h("button", { class: "cal-dia" + (dk === hoy ? " hoy" : "") + (l.length ? " con-ventas" : "") + (st.sel === dk ? " sel" : ""), onclick: () => { st.sel = dk; draw(); } },
          h("span", { class: "n" }, d), l.length ? [h("span", { class: "m" }, money(l.reduce((n, o) => n + o.total, 0))), h("span", { class: "c" }, l.length + (l.length === 1 ? " venta" : " ventas"))] : null));
      }
      const panel = h("div", { class: "panel-lateral" });
      if (!st.sel) panel.append("Elegí un día del calendario para ver sus ventas.");
      else {
        const l = list.filter((o) => dayOf(o) === st.sel);
        const [yy, mm, dd] = st.sel.split("-");
        panel.append(h("h3", null, Number(dd) + " de " + MESES[Number(mm) - 1].toLowerCase() + " de " + yy));
        if (!l.length) panel.append(h("div", { class: "venta linea" }, "No hubo ventas este día."));
        l.forEach((o) => panel.append(h("div", { class: "venta" },
          h("div", { style: "display:flex;justify-content:space-between;gap:8px" }, h("button", { class: "link", style: "padding:0", onclick: () => verPedido(o.id, () => go("calendario", true)) }, o.numero), h("strong", null, money(o.total))),
          h("div", { class: "linea" }, o.cliente.nombre || (o.origen === "presencial" ? "Venta presencial" : "")),
          o.items.map((i) => h("div", { class: "linea" }, i.cantidad + " × " + i.nombre + (i.talle || i.color ? " (" + [i.talle, i.color].filter(Boolean).join(" / ") + ")" : ""))))));
        if (l.length) panel.append(h("div", { class: "venta b" }, "Total del día: " + money(l.reduce((n, o) => n + o.total, 0))));
      }
      body.append(h("div", { class: "cal-layout" }, h("div", { class: "cal" }, grid), panel));
    };
    draw();
  };

  // ---------------------------------------------------------- Arrepentimientos
  PAGES.arrepentimientos = async (c) => {
    c.append(pageHead("Arrepentimientos", "Quien compra por internet tiene 10 días corridos para arrepentirse sin dar explicaciones (Res. 424/2020). El reintegro tiene plazo legal, así que estas solicitudes no pueden quedar esperando."));
    const lista = h("div"); c.append(lista);
    const load = async () => {
      const rs = await api("GET", "/api/admin/retractions");
      lista.innerHTML = "";
      if (!rs.length) { lista.append(h("p", { class: "desc" }, "Todavía no hubo ningún arrepentimiento.")); return; }
      lista.append(tabla(["Código", "Fecha", "Cliente", "Pedido", "Estado", ""], rs.map((r) => {
        const dias = Math.floor((Date.now() - new Date(r.fecha).getTime()) / 86400000);
        return h("tr", { class: "click", onclick: () => ver(r) },
          h("td", { class: "b" }, r.codigo), h("td", null, fecha(r.fecha), h("span", { class: "peq" + (r.estado === "Pendiente" && dias >= 3 ? " rojo" : "") }, dias === 0 ? "hoy" : "hace " + dias + (dias === 1 ? " día" : " días"))),
          h("td", null, r.nombre, h("span", { class: "peq" }, [r.email, r.telefono].filter(Boolean).join(" · "))),
          h("td", null, r.pedido || "—"), h("td", null, estadoPill(r.estado)), h("td", { class: "acciones" }, h("button", { class: "link" }, "Ver")));
      })));
      actualizarBadges();
    };
    const ver = (r) => {
      const tel = (r.telefono || "").replace(/\D/g, "");
      const m = formModal({
        title: "Arrepentimiento " + r.codigo,
        fields: [{ key: "estado", label: "Estado", type: "select", options: ["Pendiente", "En proceso", "Resuelto", "Rechazado"].map((e) => [e, e]) },
          { key: "notas", label: "Notas internas", type: "textarea", full: true, placeholder: "Qué se acordó, cuándo se reintegró, etc." }],
        values: { estado: r.estado, notas: r.notas },
        extraFoot: [tel ? h("a", { class: "btn outline sm", href: "https://wa.me/" + tel, target: "_blank", rel: "noopener" }, "WhatsApp") : null, " ",
          r.email ? h("a", { class: "btn outline sm", href: "mailto:" + r.email + "?subject=" + encodeURIComponent("Tu solicitud " + r.codigo) }, "Email") : null, " ",
          h("button", { class: "btn danger sm", type: "button", onclick: async () => { if (await confirmar("¿Borrar esta solicitud?")) { await intentar(() => api("DELETE", "/api/admin/retractions/" + r.id), "Borrada"); m.close(); load(); } } }, "Borrar")],
        onSave: async (v) => { await api("PUT", "/api/admin/retractions/" + r.id, v); toast("Guardado"); load(); }
      });
      m.el.querySelector(".modal-body").prepend(h("div", { class: "kv" },
        h("span", { class: "k" }, "Recibida"), h("span", null, fechaHora(r.fecha)),
        h("span", { class: "k" }, "Nombre"), h("span", null, r.nombre),
        h("span", { class: "k" }, "Email"), h("span", null, r.email || "—"),
        h("span", { class: "k" }, "Teléfono"), h("span", null, r.telefono || "—"),
        h("span", { class: "k" }, "Pedido"), h("span", null, r.pedido || "—"),
        h("span", { class: "k" }, "Comentario"), h("span", { style: "white-space:pre-wrap" }, r.motivo || "—")));
    };
    await load();
  };

  // ---------------------------------------------------------- Cupones
  PAGES.cupones = async (c) => {
    c.append(pageHead("Cupones", "Códigos de descuento que el cliente escribe en el carrito. El descuento aparece en el mensaje de WhatsApp y en el pedido."));
    const box = h("div"); c.append(box);
    await crud(box, {
      col: "coupons", inlineAdd: true, addLabel: "Agregar cupón", newDefaults: { tipo: "porcentaje", activo: true, valor: "" },
      label: (x) => x.codigo,
      fields: (items, item) => [
        { key: "codigo", label: "Código", placeholder: "KIKI10" },
        { key: "tipo", label: "Tipo", type: "select", options: [["porcentaje", "Porcentaje"], ["monto", "Monto fijo"]] },
        { key: "valor", label: "Valor (% o $)", type: "number", min: 0 },
        { key: "minimo", label: "Compra mínima (opcional)", type: "number", nullable: true, min: 0 },
        { key: "usosMax", label: "Usos máximos (opcional)", type: "number", nullable: true, min: 0 },
        { key: "desde", label: "Desde (opcional)", type: "date" },
        { key: "hasta", label: "Hasta (opcional)", type: "date" },
        item ? { key: "usos", label: "Usos hasta ahora", type: "number", min: 0, editOnly: true } : null,
        { key: "activo", label: "Activo", type: "checkbox", auto: true }
      ].filter(Boolean),
      columns: [
        { label: "Código", cell: (x) => h("span", { class: "b" }, x.codigo) },
        { label: "Tipo", cell: (x) => x.tipo === "porcentaje" ? "Porcentaje" : "Monto fijo" },
        { label: "Valor", cell: (x) => h("span", { class: "b" }, x.tipo === "porcentaje" ? x.valor + "%" : money(x.valor)) },
        { label: "Usos", cell: (x) => (x.usos || 0) + (x.usosMax ? " / " + x.usosMax : "") },
        { label: "Vigencia", cell: (x) => (x.desde ? fecha(x.desde + "T12:00:00Z") : "—") + " a " + (x.hasta ? fecha(x.hasta + "T12:00:00Z") : "—") },
        { label: "Estado", cell: (x) => x.activo ? pill("Activo", "verde") : pill("Inactivo") }
      ],
      emptyText: "Todavía no hay cupones."
    });
  };

  // ---------------------------------------------------------- Productos
  PAGES.productos = async (c) => {
    let cats = [], sizes = [], colors = [], products = [];
    const st = { q: "", cat: "", estado: "" };
    const load = async () => {
      [products, cats, sizes, colors] = await Promise.all([api("GET", "/api/admin/products"), api("GET", "/api/admin/categories"), api("GET", "/api/admin/sizes"), api("GET", "/api/admin/colors")]);
      sizes.sort(byOrden); colors.sort(byOrden);
      draw();
    };
    const fields = () => [
      { key: "nombre", label: "Nombre", full: false },
      { key: "codigo", label: "Código (opcional)", placeholder: "CAL-001" },
      { key: "categoriaId", label: "Categoría", type: "select", options: () => catOptions(cats) },
      { key: "precio", label: "Precio", type: "money", min: 0 },
      { key: "precioAnterior", label: "Precio anterior (opcional)", type: "money", nullable: true, min: 0, help: "Si es mayor al precio, se muestra tachado y el producto aparece en Ofertas." },
      { key: "fotos", label: "Fotos (la primera es la principal)", type: "images", full: true, help: "Si no cargás fotos, se muestra la imagen de la categoría." },
      { key: "descripcion", label: "Descripción", type: "textarea", full: true, rows: 4 },
      { key: "controlStock", label: "Controlar stock (descuenta al vender y avisa \"Sin stock\")", type: "checkbox", full: true },
      { key: "talles", label: "Talles y colores", type: "talles", full: true, sizes, colors },
      { key: "fotosColor", label: "Foto de cada color", type: "fotosColor", full: true, help: "Al tocar un color en la tienda, la foto grande cambia a la que elijas acá." },
      { key: "videos", label: "Videos (opcional)", type: "videos", full: true, help: "Ej.: la prenda puesta, en movimiento. Se ven en la tienda junto a las fotos, pasando como un carrusel. Si le ponés un color, aparece después de la foto de ese color. MP4, ideal 10 a 20 segundos y menos de 5 MB." },
      { key: "stock", label: "Cantidad (unidades)", type: "number", min: 0, show: (v) => !(v.talles && v.talles.length) },
      { key: "publicado", label: "Publicado en la tienda", type: "checkbox", auto: true },
      { key: "destacado", label: "Destacado", type: "checkbox", auto: true },
      { key: "nuevo", label: "Etiqueta \"Nuevo\"", type: "checkbox", auto: true }
    ];
    // Si cargaste cantidades, se activa solo "Controlar stock" (así la tienda descuenta las ventas).
    const conCantidad = (v) => {
      const hay = (v.talles || []).length ? v.talles.some((t) => t.stock > 0) : v.stock > 0;
      if (hay) v.controlStock = true;
    };
    const editar = (p) => formModal({
      title: p ? "Editar producto" : "Nuevo producto", wide: true, fields: fields(),
      values: p ? JSON.parse(JSON.stringify(p)) : { publicado: true, talles: [], fotos: [], precio: 0, precioAnterior: null, categoriaId: st.cat || "" },
      onSave: async (v) => {
        conCantidad(v);
        if (p) await api("PUT", "/api/admin/products/" + p.id, v); else await api("POST", "/api/admin/products", v);
        toast("Producto guardado"); await load();
      }
    });
    const precioStock = (p) => {
      const v = JSON.parse(JSON.stringify(p));
      formModal({
        title: "Precio y stock · " + p.nombre,
        fields: [
          { key: "precio", label: "Precio", type: "money", min: 0 },
          { key: "precioAnterior", label: "Precio anterior (opcional)", type: "money", nullable: true, min: 0 },
          { key: "controlStock", label: "Controlar stock", type: "checkbox", full: true },
          { key: "talles", label: "Talles, colores y stock", type: "talles", full: true, sizes, colors },
          { key: "stock", label: "Cantidad (unidades)", type: "number", min: 0, show: (x) => !(x.talles && x.talles.length) }
        ],
        values: v,
        onSave: async (x) => { conCantidad(x); await api("PUT", "/api/admin/products/" + p.id, { precio: x.precio, precioAnterior: x.precioAnterior, controlStock: x.controlStock, talles: x.talles, stock: x.stock }); toast("Guardado"); await load(); }
      });
    };
    const duplicar = async (p) => {
      const copia = JSON.parse(JSON.stringify(p));
      delete copia.id; copia.nombre += " (copia)"; copia.codigo = ""; copia.publicado = false;
      await intentar(async () => { await api("POST", "/api/admin/products", copia); await load(); }, "Producto duplicado (queda oculto hasta que lo publiques)");
    };
    const ajusteMasivo = () => formModal({
      title: "Ajuste masivo de precios", saveLabel: "Aplicar",
      fields: [
        { key: "porcentaje", label: "Porcentaje (+ sube, − baja)", type: "number", placeholder: "10", help: "Ej.: 10 sube un 10%. −15 baja un 15%." },
        { key: "categoriaId", label: "Aplicar a", type: "select", options: () => catOptions(cats, "Todos los productos") },
        { key: "redondeo", label: "Redondear a", type: "select", options: [["1", "Sin redondeo"], ["10", "$10"], ["50", "$50"], ["100", "$100"], ["500", "$500"], ["1000", "$1.000"]] },
        { key: "guardarAnterior", label: "Si baja, mostrar el precio viejo tachado (oferta). Si sube, se borra el precio anterior.", type: "checkbox", full: true }
      ],
      values: { porcentaje: "", categoriaId: "", redondeo: "100", guardarAnterior: false },
      onSave: async (v) => {
        if (!v.porcentaje) throw new Error("Escribí un porcentaje");
        const r = await api("POST", "/api/admin/products/bulk-price", v);
        toast("Precios actualizados en " + r.actualizados + " productos"); await load();
      }
    });
    const importar = () => {
      const input = h("input", { type: "file", accept: ".csv,text/csv" });
      const res = h("div");
      const m = modal({
        title: "Importar productos (CSV)",
        body: [h("p", { class: "desc" }, "Usá el archivo que baja «Exportar CSV» como plantilla: abrilo en Excel, editá o agregá filas y guardalo como CSV. Los productos con el mismo código se actualizan; los demás se crean."),
          h("p", { class: "desc" }, "Columna talles: «S/Negro:3 | M/Negro:5 | L/Gris:0» (talle/color:stock, y opcional :precio). Sin color: «S:3». Columnas sí/no: si o no."), input, res],
        foot: [h("button", { class: "btn outline", type: "button", onclick: () => m.close() }, "Cerrar")]
      });
      input.onchange = async () => {
        const f = input.files[0]; if (!f) return;
        let text = await f.text();
        if (text.includes("�")) { const buf = await f.arrayBuffer(); text = new TextDecoder("windows-1252").decode(buf); }
        res.innerHTML = "Importando…";
        try {
          const r = await api("POST", "/api/admin/products/import", { csv: text });
          res.innerHTML = "";
          res.append(h("p", { class: "ok-text" }, r.creados + " productos nuevos, " + r.actualizados + " actualizados."), r.errores.map((e) => h("div", { class: "error" }, e)));
          await load();
        } catch (e) { res.innerHTML = ""; res.append(h("div", { class: "error" }, e.message)); }
      };
    };

    c.append(pageHead("Productos", null, [
      h("button", { class: "btn outline", type: "button", onclick: ajusteMasivo }, "Ajuste masivo de precios"),
      h("button", { class: "btn", type: "button", onclick: () => editar(null) }, "Nuevo producto")]));
    c.append(h("div", { class: "card", style: "display:flex;gap:8px;flex-wrap:wrap" },
      h("a", { class: "btn outline sm", href: "/api/admin/products/export.csv" }, "Exportar CSV (Excel)"),
      h("button", { class: "btn outline sm", type: "button", onclick: importar }, "Importar CSV")));
    const q = h("input", { type: "search", placeholder: "Buscar por nombre o código…", oninput: () => { st.q = q.value; draw(); } });
    const catSel = h("select", { onchange: () => { st.cat = catSel.value; draw(); } });
    const estSel = h("select", { onchange: () => { st.estado = estSel.value; draw(); } },
      [["", "Todos"], ["pub", "Publicados"], ["ocu", "Ocultos"], ["sin", "Sin stock"], ["ofe", "En oferta"]].map(([v, l]) => h("option", { value: v }, l)));
    c.append(h("div", { class: "form-row", style: "margin-bottom:14px" },
      h("div", { class: "field", style: "flex:2 1 240px" }, q), h("div", { class: "field" }, catSel), h("div", { class: "field" }, estSel)));
    const lista = h("div"); c.append(lista);

    const stockDe = (p) => p.talles && p.talles.length ? p.talles.reduce((s, t) => s + t.stock, 0) : p.stock || 0;
    function draw() {
      const curCat = st.cat;
      catSel.innerHTML = "";
      catOptions(cats, "Todas las categorías").forEach(([v, l]) => catSel.append(h("option", { value: v, selected: v === curCat }, l)));
      const t = st.q.toLowerCase();
      const desc = (id) => { const out = [id]; cats.filter((x) => x.parentId === id).forEach((x) => out.push(...desc(x.id))); return out; };
      const ids = st.cat ? desc(st.cat) : null;
      const list = products.slice().sort(byOrden).filter((p) =>
        (!t || (p.nombre + " " + p.codigo).toLowerCase().includes(t)) && (!ids || ids.includes(p.categoriaId)) &&
        (!st.estado || (st.estado === "pub" && p.publicado) || (st.estado === "ocu" && !p.publicado) ||
          (st.estado === "sin" && p.controlStock && (p.talles.length ? !p.talles.some((x) => x.stock > 0) : !(p.stock > 0))) ||
          (st.estado === "ofe" && p.precioAnterior > p.precio)));
      const ordenados = products.slice().sort(byOrden).map((p) => p.id);
      // Sube o baja el producto respecto del de al lado en la lista que se ve (también con un filtro, ej. «Medias»).
      const mover = async (p, dir) => {
        const vecino = list[list.indexOf(p) + dir]; if (!vecino) return;
        const i = ordenados.indexOf(p.id), j = ordenados.indexOf(vecino.id);
        [ordenados[i], ordenados[j]] = [ordenados[j], ordenados[i]];
        await intentar(async () => { await api("POST", "/api/admin/products/reorder", { ids: ordenados }); await load(); });
      };
      lista.innerHTML = "";
      lista.append(tabla(["", "Producto", "Categoría", "Precio", "Stock", "Estado", ""], list.map((p, i) => {
        const s = stockDe(p);
        return h("tr", null,
          h("td", { style: "width:64px" }, p.fotos && p.fotos[0] ? thumb(p.fotos[0]) : (() => { const cimg = (cats.find((x) => x.id === p.categoriaId) || {}).imagen; const t = thumb(cimg); if (cimg) { t.style.opacity = ".35"; t.title = "Sin foto propia: se usa la de la categoría"; } return t; })()),
          h("td", null, h("span", { class: "b" }, p.nombre), h("span", { class: "peq" }, p.codigo || "")),
          h("td", null, catPath(cats, p.categoriaId) || "—"),
          h("td", { class: "b" }, money(p.precio), p.precioAnterior > p.precio ? h("span", { class: "peq", style: "text-decoration:line-through" }, money(p.precioAnterior)) : null),
          h("td", { class: p.controlStock && s === 0 ? "rojo b" : "b" }, p.controlStock ? s : h("span", { class: "peq", title: "Sin control de stock" }, "—"),
            p.controlStock && p.talles.length ? h("span", { class: "peq" }, p.talles.map((x) => [x.nombre, x.color].filter(Boolean).join("/") + ":" + x.stock).join(" ")) : null),
          h("td", null, p.publicado ? pill("Publicado", "verde") : pill("Oculto"), p.destacado ? [" ", pill("Destacado", "dorado")] : null, p.nuevo ? [" ", pill("Nuevo", "azul")] : null),
          h("td", { class: "acciones" },
            [h("button", { class: "flecha", title: "Subir en el catálogo", disabled: i === 0, onclick: () => mover(p, -1) }, "↑"),
              h("button", { class: "flecha", title: "Bajar en el catálogo", disabled: i === list.length - 1, onclick: () => mover(p, 1) }, "↓"), " "],
            h("button", { class: "link gris", onclick: () => precioStock(p) }, "Precio/Stock"),
            h("button", { class: "link gris", onclick: () => duplicar(p) }, "Duplicar"),
            h("button", { class: "link", onclick: () => editar(p) }, "Editar"),
            h("button", { class: "link rojo", onclick: async () => {
              if (!(await confirmar("¿Eliminar «" + p.nombre + "»? No se puede deshacer. Si solo querés sacarlo de la tienda, mejor desmarcá «Publicado»."))) return;
              await intentar(async () => { await api("DELETE", "/api/admin/products/" + p.id); await load(); }, "Producto eliminado");
            } }, "Eliminar")));
      }), products.length ? "No hay productos con ese filtro." : "Todavía no hay productos."));
      if (list.length > 1) lista.append(h("p", { class: "desc", style: "margin-top:8px" }, "Las flechas ↑ ↓ cambian el orden en que aparecen en la tienda."));
    }
    await load();
  };


  // ---------------------------------------------------------- Fotos (biblioteca)
  PAGES.fotos = async (c) => {
    const input = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif,video/mp4", multiple: true });
    const st = h("span", { class: "subiendo" });
    c.append(pageHead("Fotos y videos", "Tu biblioteca. Subí fotos y videos MP4 todos juntos acá (podés marcar varios a la vez) y después, en productos, categorías o banners, tocá «Elegir de mis fotos» o «Elegir de mis videos» para usarlos sin buscarlos en la compu.",
      h("div", { style: "display:flex;gap:10px;align-items:center" }, st, h("span", { class: "btn file-btn" }, "Subir fotos", input))));
    const q = h("input", { type: "search", placeholder: "Buscar por nombre…", style: "max-width:320px;margin-bottom:12px" });
    const grid = h("div", { class: "biblio-grid" });
    c.append(q, grid);
    let lista = [];
    const pintar = () => {
      const t = q.value.trim().toLowerCase();
      grid.innerHTML = "";
      const vis = lista.filter((x) => !t || (x.nombre || "").toLowerCase().includes(t));
      if (!vis.length) grid.append(h("p", { class: "help" }, lista.length ? "No hay fotos con ese nombre." : "Todavía no subiste fotos. Tocá «Subir fotos» y elegí todas las que quieras de la carpeta de tu compu."));
      vis.forEach((x) => grid.append(h("div", { class: "biblio-item" },
        miniBiblio(x),
        h("small", null, x.nombre || "Sin nombre"),
        h("small", { class: "peq" }, x.usos ? "En " + x.usos + (x.usos === 1 ? " producto" : " productos") : "Sin usar"),
        h("button", { type: "button", class: "link rojo", onclick: async () => {
          if (!(await confirmar(x.usos ? "Esta foto la usa " + x.usos + (x.usos === 1 ? " producto" : " productos") + ". Se quita de la biblioteca, pero el producto la sigue mostrando. ¿Seguro?" : "¿Borrar esta foto de la biblioteca?"))) return;
          await api("DELETE", "/api/admin/biblioteca/" + x.id); await cargar();
        } }, "Borrar"))));
    };
    const cargar = async () => { lista = await api("GET", "/api/admin/biblioteca"); pintar(); };
    q.oninput = pintar;
    input.onchange = async () => {
      const files = Array.from(input.files); input.value = "";
      const vids = files.filter((x) => x.type === "video/mp4" || /\.mp4$/i.test(x.name)), imgs = files.filter((x) => !vids.includes(x));
      let n = (await subirABiblioteca(imgs, st)).length;
      for (let i = 0; i < vids.length; i++) {
        try { await subirVideoConPortada(vids[i], st); n++; } catch (e) { toast(vids[i].name + ": " + e.message, true); }
      }
      st.textContent = "";
      if (n) toast(n === 1 ? "1 archivo subido" : n + " archivos subidos");
      await cargar();
    };
    await cargar();
  };

  // ---------------------------------------------------------- Colores
  PAGES.colores = async (c) => {
    c.append(pageHead("Colores", "La lista de colores para las variantes de los productos. En la tienda se muestran como cuadraditos con este color y en este orden."));
    const box = h("div"); c.append(box);
    await crud(box, {
      col: "colors", inlineAdd: true, addLabel: "Agregar color", sortable: true, label: (x) => x.nombre,
      fields: () => [{ key: "nombre", label: "Color", placeholder: "Ej.: Negro, Gris melange" }, { key: "hex", label: "Código de color (#RRGGBB)", placeholder: "#000000" }],
      columns: [{ label: "", cell: (x) => h("span", { style: "display:inline-block;width:22px;height:22px;border-radius:50%;border:1px solid #555;background:" + (x.hex || "transparent") }) },
        { label: "Color", cell: (x) => h("span", { class: "b" }, x.nombre) }, { label: "Código", cell: (x) => h("span", { class: "peq" }, x.hex || "—") }]
    });
  };

  // ---------------------------------------------------------- Stock (todas las variantes juntas)
  PAGES.stock = async (c) => {
    c.append(pageHead("Stock", "Todas las prendas con sus colores y talles en una sola tabla. Filtrá por color o talle, cambiá las cantidades y tocá «Guardar cambios»."));
    let products = [], sizes = [], colors = [];
    const st = { color: "", talle: "", q: "", soloSin: false };
    const cambios = new Map(); // productId -> talles editados
    const fC = h("select", { onchange: () => { st.color = fC.value; draw(); } });
    const fT = h("select", { onchange: () => { st.talle = fT.value; draw(); } });
    const fQ = h("input", { type: "search", placeholder: "Buscar producto…", oninput: () => { st.q = fQ.value.toLowerCase(); draw(); } });
    const fS = h("input", { type: "checkbox", onchange: () => { st.soloSin = fS.checked; draw(); } });
    const guardar = h("button", { class: "btn", type: "button", disabled: true }, "Guardar cambios");
    const totales = h("div", { class: "stats", style: "margin-bottom:12px" });
    const box = h("div");
    c.append(h("div", { class: "form-row", style: "margin-bottom:12px;align-items:flex-end" },
      h("div", { class: "field", style: "flex:2 1 200px" }, h("label", { class: "lbl" }, "Producto"), fQ),
      h("div", { class: "field" }, h("label", { class: "lbl" }, "Color"), fC), h("div", { class: "field" }, h("label", { class: "lbl" }, "Talle"), fT),
      h("div", { class: "field auto" }, h("label", { class: "check" }, fS, "Solo sin stock")),
      h("div", { class: "field auto" }, guardar)), totales, box);
    const load = async () => {
      [products, sizes, colors] = await Promise.all([api("GET", "/api/admin/products"), api("GET", "/api/admin/sizes"), api("GET", "/api/admin/colors")]);
      sizes.sort(byOrden); colors.sort(byOrden); cambios.clear(); guardar.disabled = true;
      const opt = (sel, list, cur) => { sel.innerHTML = ""; [["", "Todos"]].concat(list.map((x) => [x, x])).forEach(([v, l]) => sel.append(h("option", { value: v, selected: v === cur }, l))); };
      const usados = (k) => Array.from(new Set(products.flatMap((p) => (p.talles || []).map((t) => t[k])).filter(Boolean)));
      const ordC = colors.map((x) => x.nombre), ordT = sizes.map((x) => x.nombre);
      const ord = (arr, o) => arr.sort((a, b) => (o.indexOf(a) < 0 ? 999 : o.indexOf(a)) - (o.indexOf(b) < 0 ? 999 : o.indexOf(b)));
      opt(fC, ord(usados("color"), ordC), st.color); opt(fT, ord(usados("nombre"), ordT), st.talle);
      draw();
    };
    guardar.onclick = async () => {
      guardar.disabled = true;
      try {
        for (const [id, talles] of cambios) await api("PUT", "/api/admin/products/" + id, { talles });
        toast("Stock guardado (" + cambios.size + " producto" + (cambios.size === 1 ? "" : "s") + ")"); await load();
      } catch (e) { toast(e.message, true); guardar.disabled = false; }
    };
    function draw() {
      const filas = [];
      let total = 0, sinStock = 0;
      products.slice().sort(byOrden).forEach((p) => {
        if (!p.controlStock) return;
        if (st.q && !(p.nombre + " " + (p.codigo || "")).toLowerCase().includes(st.q)) return;
        const talles = cambios.get(p.id) || p.talles || [];
        if (!talles.length) {
          if (st.color || st.talle) return;
          total += p.stock || 0; if (!p.stock) sinStock++;
          if (st.soloSin && p.stock) return;
          filas.push({ p, t: null });
          return;
        }
        talles.forEach((t, i) => {
          if ((st.color && t.color !== st.color) || (st.talle && t.nombre !== st.talle)) return;
          total += t.stock; if (!t.stock) sinStock++;
          if (st.soloSin && t.stock) return;
          filas.push({ p, t, i });
        });
      });
      totales.innerHTML = "";
      totales.append(h("div", { class: "stat" }, h("div", { class: "l" }, "Prendas en stock"), h("div", { class: "v" }, total)),
        h("div", { class: "stat" }, h("div", { class: "l" }, "Variantes"), h("div", { class: "v" }, filas.length)),
        h("div", { class: "stat" }, h("div", { class: "l" }, "Sin stock"), h("div", { class: "v" }, sinStock)));
      box.innerHTML = "";
      box.append(tabla(["Producto", "Color", "Talle", { label: "Stock", cls: "num" }], filas.map(({ p, t, i }) => {
        const col = t && t.color ? (colors.find((x) => x.nombre === t.color) || {}).hex : "";
        const inp = h("input", { type: "number", min: 0, step: 1, value: t ? t.stock : (p.stock || 0), style: "max-width:100px;text-align:right" });
        inp.oninput = () => {
          const v = Math.max(0, parseInt(inp.value, 10) || 0);
          if (t) { const arr = (cambios.get(p.id) || p.talles).map((x) => Object.assign({}, x)); arr[i].stock = v; cambios.set(p.id, arr); }
          else { api("PUT", "/api/admin/products/" + p.id, { stock: v }).then(() => { p.stock = v; toast("Guardado"); }).catch((e) => toast(e.message, true)); return; }
          guardar.disabled = false;
        };
        return h("tr", null, h("td", { class: "b" }, p.nombre, p.codigo ? h("span", { class: "peq" }, p.codigo) : null),
          h("td", null, t && t.color ? [col ? h("span", { style: "display:inline-block;width:14px;height:14px;border-radius:50%;border:1px solid #555;vertical-align:middle;margin-right:6px;background:" + col }) : null, t.color] : "—"),
          h("td", null, t && t.nombre ? t.nombre : "—"), h("td", { class: "num" }, inp));
      }), "No hay variantes con ese filtro. Solo aparecen los productos con «Controlar stock» activado."));
    }
    await load();
  };

  // ---------------------------------------------------------- Categorías
  PAGES.categorias = async (c) => {
    c.append(pageHead("Categorías"));
    c.append(h("p", { class: "desc", style: "margin:-10px 0 16px", html: "Una <b>categoría</b> es un cajón principal; una <b>subcategoría</b> vive adentro de otra y se crea eligiendo su categoría madre. En la tienda, entrar a una categoría muestra también los productos de sus subcategorías.<br>Las flechas ↑ ↓ cambian el orden entre hermanas. Una categoría oculta desaparece de los menús y filtros junto con sus subcategorías, pero sus productos siguen publicados. Las marcadas como <b>destacadas</b> aparecen en el bloque «Categorías destacadas» de la portada." }));
    const box = h("div"); c.append(box);
    let products = await api("GET", "/api/admin/products");
    await crud(box, {
      col: "categories", inlineAdd: true, addLabel: "Agregar categoría", sortable: true, groupKey: "parentId",
      newDefaults: { visible: true, destacada: false, parentId: "" },
      toggle: { key: "visible", hide: "Ocultar", show: "Mostrar" },
      label: (x) => x.nombre,
      arrange: (list) => catTree(list),
      fields: (items, item) => [
        { key: "nombre", label: "Nombre" },
        { key: "parentId", label: "Categoría madre (opcional)", type: "select", options: () => catOptions(items.filter((x) => !item || x.id !== item.id), "— Ninguna (categoría principal) —") },
        { key: "imagen", label: "Imagen (opcional)", type: "image" },
        item ? { key: "slug", label: "Dirección (slug)", help: "Se usa en el link: /productos?categoria=" + (item.slug || "") } : null,
        { key: "destacada", label: "Destacada en portada", type: "checkbox", auto: true },
        item ? { key: "visible", label: "Visible", type: "checkbox", auto: true } : null
      ].filter(Boolean),
      columns: [
        { label: "Imagen", cell: (x) => thumb(x.imagen) },
        { label: "Nombre", cell: (x, depth, ctx) => {
          const hijos = ctx.items.filter((y) => y.parentId === x.id).length;
          const n = products.filter((p) => p.categoriaId === x.id).length;
          return h("span", { style: "padding-left:" + depth * 22 + "px" }, depth ? "└ " : "", h("span", { class: "b" }, x.nombre),
            hijos ? [" ", pill(hijos + (hijos === 1 ? " subcategoría" : " subcategorías"), "gris")] : null,
            h("span", { class: "peq", style: "padding-left:" + (depth ? 14 : 0) + "px" }, n + (n === 1 ? " producto" : " productos")));
        } },
        { label: "Tipo", cell: (x, d, ctx) => x.parentId ? h("span", { class: "peq", style: "font-size:12.5px;color:#cfc9b8" }, "Subcategoría de ", h("b", null, (ctx.items.find((y) => y.id === x.parentId) || {}).nombre || "?")) : pill("Categoría", "tipo") },
        { label: "Slug", cell: (x) => h("span", { style: "color:var(--muted)" }, x.slug) },
        { label: "Estado", cell: (x) => [x.visible ? pill("Visible", "verde") : pill("Oculta"), x.destacada ? [" ", pill("Destacada", "dorado")] : null] }
      ],
      emptyText: "Todavía no hay categorías."
    });
  };

  // ---------------------------------------------------------- Talles
  PAGES.talles = async (c) => {
    c.append(pageHead("Talles", "La lista de talles que usás. Al cargar un producto aparecen como botones rápidos (+ S, + M…), en este orden."));
    const box = h("div"); c.append(box);
    await crud(box, {
      col: "sizes", inlineAdd: true, addLabel: "Agregar talle", sortable: true, label: (x) => x.nombre,
      fields: () => [{ key: "nombre", label: "Talle", placeholder: "Ej.: XL, 38, Único" }],
      columns: [{ label: "Talle", cell: (x) => h("span", { class: "b" }, x.nombre) }]
    });
  };

  // ---------------------------------------------------------- Banners
  PAGES.banners = async (c) => {
    c.append(pageHead("Banners"));
    c.append(infoBox("¿Cómo funcionan los banners?", [
      "Un banner es una foto grande con una frase encima (por ejemplo «Nueva colección invierno» o «Envíos a todo el país»).",
      "Para que se vea en la tienda tiene que estar ubicado en <b>Página principal</b>. Al crearlo acá se agrega solo al final de la portada (podés moverlo después).",
      "Podés elegir <b>ancho completo</b> o <b>mitad de ancho</b> en Página principal; dos banners de mitad seguidos se muestran lado a lado.",
      "El <b>Link</b> es a dónde lleva al tocarlo: una parte de tu tienda (/productos?categoria=calzas) o un enlace completo a otro sitio.",
      "Usá «Desde / Hasta» si querés que un banner se vea solo en fechas puntuales (ej. una promo de fin de año)."]));
    const box = h("div"); c.append(box);
    let sections = [];
    const cats = await api("GET", "/api/admin/categories");
    const sugerencias = () => ["/productos", "/productos?oferta=true", "/nosotros", "/contacto"].concat(cats.map((x) => "/productos?categoria=" + x.slug));
    await crud(box, {
      col: "banners", inlineAdd: true, addLabel: "Agregar banner", sortable: false, newDefaults: { activo: true },
      onLoaded: async () => { sections = await api("GET", "/api/admin/homeSections"); },
      toggle: { key: "activo", hide: "Desactivar", show: "Activar" },
      label: (x) => x.titulo || "banner",
      fields: () => [
        { key: "titulo", label: "Título" },
        { key: "subtitulo", label: "Subtítulo (opcional)" },
        { key: "imagen", label: "Imagen", type: "image" },
        { key: "link", label: "Link (opcional)", placeholder: "/productos?categoria=calzas", suggest: sugerencias },
        { key: "desde", label: "Desde (opcional)", type: "date" },
        { key: "hasta", label: "Hasta (opcional)", type: "date" },
        { key: "activo", label: "Activo", type: "checkbox", auto: true }
      ],
      afterCreate: async (b) => { await api("POST", "/api/admin/homeSections", { tipo: "banner", titulo: b.titulo || "Banner", bannerId: b.id, ancho: "completo", activo: true }); },
      columns: [
        { label: "Imagen", cell: (x) => thumb(x.imagen) },
        { label: "Título", cell: (x) => [h("span", { class: "b" }, x.titulo || "—"), x.subtitulo ? h("span", { class: "peq" }, x.subtitulo) : null] },
        { label: "Vigencia", cell: (x) => (x.desde ? fecha(x.desde + "T12:00:00Z") : "—") + " a " + (x.hasta ? fecha(x.hasta + "T12:00:00Z") : "—") },
        { label: "En portada", cell: (x) => sections.some((s) => s.bannerId === x.id && s.activo) ? pill("Sí", "verde") : h("button", { class: "link", onclick: async () => { await intentar(() => api("POST", "/api/admin/homeSections", { tipo: "banner", titulo: x.titulo || "Banner", bannerId: x.id, ancho: "completo", activo: true }), "Agregado a la página principal"); go("banners", true); } }, "Agregar a portada") },
        { label: "Estado", cell: (x) => x.activo ? pill("Activo", "verde") : pill("Inactivo") }
      ],
      emptyText: "Todavía no hay banners."
    });
  };

  // ---------------------------------------------------------- Página principal
  const TIPOS = {
    beneficios: "Beneficios", banner: "Banner", categorias: "Categorías destacadas", catalogo: "Catálogo completo con filtros",
    nuevos: "Productos nuevos", destacados: "Productos destacados", ofertas: "Ofertas", texto: "Texto libre", faq: "Preguntas frecuentes",
    video: "Video de portada"
  };
  PAGES.portada = async (c) => {
    c.append(pageHead("Página principal", "La portada es esta lista, de arriba hacia abajo. Agregá los bloques que quieras y ordenalos con las flechas: podés poner un banner arriba de todo, después las categorías, otro banner más abajo y así. Los banners se cargan en Banners; acá se elige dónde va cada uno."));
    const tipoSel = h("select", { style: "width:auto" }, Object.entries(TIPOS).map(([v, l]) => h("option", { value: v }, l)));
    const lista = h("div", { class: "bloques" });
    let secs = [], banners = [];
    const load = async () => {
      [secs, banners] = await Promise.all([api("GET", "/api/admin/homeSections"), api("GET", "/api/admin/banners")]);
      draw();
    };
    const configurar = (s) => formModal({
      title: "Configurar bloque · " + TIPOS[s.tipo],
      fields: [
        { key: "titulo", label: s.tipo === "banner" ? "Nombre interno" : "Título que se ve en la tienda", full: true },
        { key: "bannerId", label: "Banner", type: "select", full: true, options: [["", "— Elegí un banner —"]].concat(banners.map((b) => [b.id, (b.titulo || "Sin título") + (b.activo ? "" : " (inactivo)")])), show: () => s.tipo === "banner" },
        { key: "ancho", label: "Ancho", type: "select", options: [["completo", "Ancho completo"], ["mitad", "Mitad de ancho"]], show: () => s.tipo === "banner" },
        { key: "limite", label: "Cantidad de productos a mostrar", type: "number", min: 1, show: () => ["nuevos", "destacados", "ofertas"].includes(s.tipo) },
        { key: "texto", label: "Texto", type: "textarea", full: true, rows: 6, show: () => s.tipo === "texto", help: "Una línea en blanco separa párrafos. «- » al principio arma una lista y «## » un subtítulo." },
        { key: "video", label: "Video para computadora (MP4, horizontal)", type: "video", posterKey: "poster", full: true, show: () => s.tipo === "video", help: "Ideal: 10 a 20 segundos, menos de 5 MB, 1280×720. Se reproduce solo, sin sonido y en bucle." },
        { key: "videoCelular", label: "Video para celular (opcional, MP4 vertical)", type: "video", posterKey: "poster", full: true, show: () => s.tipo === "video", help: "Ideal 720×1280. Si no cargás uno, en el celular se usa el de computadora recortado." },
        { key: "poster", label: "Foto de portada (se ve mientras carga el video)", type: "image", full: true, show: () => s.tipo === "video", help: "Se saca sola del video al subirlo. Podés cambiarla por otra." },
        { key: "subtitulo", label: "Subtítulo (opcional)", full: true, show: () => s.tipo === "video" },
        { key: "botonTexto", label: "Texto del botón (opcional)", placeholder: "Ver productos", show: () => s.tipo === "video" },
        { key: "botonLink", label: "Link del botón", placeholder: "/productos", show: () => s.tipo === "video", suggest: ["/productos", "/productos?oferta=true", "/nosotros", "/contacto"] },
        { key: "alto", label: "Alto (% de la pantalla)", type: "number", min: 30, max: 100, show: () => s.tipo === "video" },
        { key: "oscurecer", label: "Oscurecer el video (0 a 80)", type: "number", min: 0, max: 80, show: () => s.tipo === "video", help: "Más alto = el texto se lee mejor." }
      ],
      values: Object.assign({}, s, { limite: s.limite || 6, alto: s.alto || 70, oscurecer: s.oscurecer == null ? 20 : s.oscurecer }),
      onSave: async (v) => { await api("PUT", "/api/admin/homeSections/" + s.id, v); toast("Bloque guardado"); await load(); }
    });
    function draw() {
      secs.sort(byOrden);
      lista.innerHTML = "";
      if (!secs.length) lista.append(h("p", { class: "desc" }, "La portada está vacía. Agregá un bloque."));
      secs.forEach((s, i) => {
        const b = s.tipo === "banner" ? banners.find((x) => x.id === s.bannerId) : null;
        const sub = s.tipo === "video" ? (s.video || s.videoCelular ? "Video de portada · " + (s.alto || 70) + "% de alto" : "Video de portada · ⚠ falta subir el video") : s.tipo === "banner" ? (b ? "Banner · " + (s.ancho === "mitad" ? "mitad de ancho" : "ancho completo") + (b.activo ? "" : " · el banner está inactivo") : "Banner · ⚠ sin banner elegido") : TIPOS[s.tipo];
        const chk = h("input", { type: "checkbox", checked: s.activo, onchange: () => intentar(async () => { await api("PUT", "/api/admin/homeSections/" + s.id, { activo: chk.checked }); await load(); }) });
        const mover = async (dir) => {
          const ids = secs.map((x) => x.id); const j = i + dir;
          [ids[i], ids[j]] = [ids[j], ids[i]];
          await intentar(async () => { await api("POST", "/api/admin/homeSections/reorder", { ids }); await load(); });
        };
        lista.append(h("div", { class: "bloque" + (s.activo ? "" : " inactivo") },
          h("div", { class: "flechas" }, h("button", { class: "flecha", disabled: i === 0, "aria-label": "Subir", onclick: () => mover(-1) }, "↑"), h("button", { class: "flecha", disabled: i === secs.length - 1, "aria-label": "Bajar", onclick: () => mover(1) }, "↓")),
          b && b.imagen ? h("img", { class: "thumb", src: b.imagen, alt: "" }) : (s.tipo === "video" && s.poster ? h("img", { class: "thumb", src: s.poster, alt: "" }) : null),
          h("div", null, h("div", { class: "t" }, (s.tipo === "banner" && b ? b.titulo : s.titulo) || TIPOS[s.tipo]), h("div", { class: "s" }, sub)),
          h("div", { class: "der" },
            h("button", { class: "link", onclick: () => configurar(s) }, "Configurar"),
            h("label", { class: "check" }, chk, "Activo"),
            h("button", { class: "link rojo", onclick: async () => { if (await confirmar("¿Sacar este bloque de la portada? (El banner no se borra.)", "Sacar")) { await intentar(() => api("DELETE", "/api/admin/homeSections/" + s.id), "Bloque sacado"); await load(); } } }, "Sacar"))));
      });
    }
    c.append(h("div", { class: "card", style: "display:flex;gap:12px;align-items:center;flex-wrap:wrap" },
      h("span", { style: "color:var(--muted);font-size:12.5px" }, "Agregar un bloque"), tipoSel,
      h("button", { class: "btn", type: "button", onclick: async () => {
        const tipo = tipoSel.value;
        const created = await intentar(() => api("POST", "/api/admin/homeSections", { tipo, titulo: TIPOS[tipo], activo: true, ancho: "completo", limite: 6, bannerId: tipo === "banner" && banners[0] ? banners[0].id : "" }), "Bloque agregado al final");
        await load();
        if (tipo === "video") {
          // el video va arriba de todo en la portada
          const ids = [created.id].concat(secs.filter((x) => x.id !== created.id).map((x) => x.id));
          await api("POST", "/api/admin/homeSections/reorder", { ids }); await load();
        }
        if (tipo === "banner" || tipo === "texto" || tipo === "video") configurar(secs.find((x) => x.id === created.id));
      } }, "Agregar al final"),
      h("a", { class: "link", href: SITE_URL, target: "_blank", rel: "noopener", style: "margin-left:auto" }, "Ver la portada ↗")));
    c.append(lista);
    await load();
  };

  // ---------------------------------------------------------- Beneficios
  PAGES.beneficios = async (c) => {
    c.append(pageHead("Beneficios", "Los recuadros con ícono de la portada (envíos, formas de pago, probador…). Son botones: al tocarlos pueden abrir WhatsApp con un mensaje ya escrito o llevar a un link. Para el ícono podés pegar un emoji, por ejemplo 🚚 💳 👗 🎁 ⭐ 📍."));
    const box = h("div"); c.append(box);
    await crud(box, {
      col: "benefits", inlineAdd: true, addLabel: "Agregar beneficio", sortable: true, newDefaults: { activo: true, icono: "⭐", accion: "whatsapp", mensaje: "" },
      toggle: { key: "activo", hide: "Desactivar", show: "Activar" }, label: (x) => x.titulo,
      fields: () => [
        { key: "icono", label: "Ícono (emoji)", width: "110px", suggest: ["🚚", "💳", "👗", "🎁", "⭐", "📍", "💪", "🔁", "📦", "🏷️"] },
        { key: "titulo", label: "Título" },
        { key: "texto", label: "Texto" },
        { key: "accion", label: "Al tocarlo", type: "select", options: [["whatsapp", "Abre WhatsApp"], ["link", "Va a un link"], ["ninguna", "No hace nada"]] },
        { key: "mensaje", label: "Mensaje de WhatsApp", placeholder: "Hola! Quiero coordinar un envío.", show: (v) => v.accion === "whatsapp" },
        { key: "link", label: "Link", placeholder: "/p/tabla-de-talles o https://...", show: (v) => v.accion === "link", suggest: ["/productos", "/productos?oferta=true", "/nosotros", "/contacto", "/preguntas-frecuentes"] },
        { key: "activo", label: "Activo", type: "checkbox", auto: true }
      ],
      columns: [
        { label: "Ícono", cell: (x) => h("span", { style: "font-size:20px" }, x.icono) },
        { label: "Título", cell: (x) => h("span", { class: "b" }, x.titulo) },
        { label: "Texto", cell: (x) => x.texto },
        { label: "Al tocarlo", cell: (x) => x.accion === "whatsapp" ? h("span", null, "WhatsApp", h("span", { class: "peq" }, x.mensaje || "")) : x.accion === "link" ? h("span", null, "Link", h("span", { class: "peq" }, x.link || "⚠ falta el link")) : h("span", { class: "peq" }, "Nada") },
        { label: "Estado", cell: (x) => x.activo ? pill("Activo", "verde") : pill("Inactivo") }
      ]
    });
  };

  // ---------------------------------------------------------- Navegación
  PAGES.navegacion = async (c) => {
    c.append(pageHead("Navegación", "Los enlaces del menú (botón ☰) y del pie de página. Para páginas de tu tienda usá direcciones que empiecen con «/», por ejemplo /nosotros o /p/tabla-de-talles."));
    const [cats, pages] = await Promise.all([api("GET", "/api/admin/categories"), api("GET", "/api/admin/pages")]);
    const sug = () => ["/productos", "/productos?oferta=true", "/nosotros", "/contacto", "/preguntas-frecuentes", "/arrepentimiento"]
      .concat(cats.map((x) => "/productos?categoria=" + x.slug), pages.map((p) => "/p/" + p.slug));
    const zonas = [["menu", "Menú (botón ☰)"], ["footer", "Pie de página · Enlaces"], ["legales", "Pie de página · Legales"]];
    for (const [zona, titulo] of zonas) {
      const card = h("div", { class: "card" }, h("h2", { class: "sub", style: "margin:0 0 12px" }, titulo));
      const box = h("div"); card.append(box); c.append(card);
      await crud(box, {
        col: "navLinks", inlineAdd: true, addLabel: "Agregar enlace", sortable: true, filter: (x) => x.zona === zona,
        newDefaults: { zona, activo: true }, label: (x) => x.etiqueta,
        toggle: { key: "activo", hide: "Desactivar", show: "Activar" },
        fields: (items, item) => [
          { key: "etiqueta", label: "Etiqueta" },
          { key: "url", label: "URL", suggest: sug },
          item ? { key: "zona", label: "Ubicación", type: "select", options: zonas } : null,
          { key: "activo", label: "Activo", type: "checkbox", auto: true }
        ].filter(Boolean),
        columns: [
          { label: "Etiqueta", cell: (x) => h("span", { class: "b" }, x.etiqueta) },
          { label: "URL", cell: (x) => h("span", { style: "color:var(--muted)" }, x.url) },
          { label: "Estado", cell: (x) => x.activo ? h("span", { style: "color:#4ade80" }, "Activo") : h("span", { style: "color:var(--muted)" }, "Inactivo") }
        ],
        emptyText: "Sin enlaces."
      });
    }
    // Al recargar una lista, las otras se actualizan cuando volvés a entrar; mover de zona recarga la página.
  };

  // ---------------------------------------------------------- Nosotros
  PAGES.nosotros = async (c) => {
    c.append(pageHead("Nosotros"));
    c.append(infoBox("Cómo se arma la página", [
      "La página /nosotros se arma con los bloques que cargues acá, en el orden de la tabla.",
      "Cada bloque puede tener imagen y texto, o sólo uno de los dos. Los que tienen las dos cosas se muestran lado a lado, alternando la foto a izquierda y derecha.",
      "Un bloque con sólo imagen ocupa el ancho completo — sirve para una foto grande de separación.",
      "Usá las flechas ↑ ↓ para reordenar, y «Activo» para preparar un bloque sin publicarlo."]));
    const box = h("div"); c.append(box);
    await crud(box, {
      col: "about", inlineAdd: true, addLabel: "Agregar bloque", sortable: true, newDefaults: { activo: true },
      toggle: { key: "activo", hide: "Desactivar", show: "Activar" }, label: (x) => x.titulo || "bloque",
      fields: () => [
        { key: "titulo", label: "Título (opcional)" },
        { key: "imagen", label: "Imagen (opcional)", type: "image" },
        { key: "activo", label: "Activo", type: "checkbox", auto: true },
        { key: "texto", label: "Texto (opcional)", type: "textarea", full: true, rows: 4 }
      ],
      columns: [
        { label: "Imagen", cell: (x) => thumb(x.imagen) },
        { label: "Título", cell: (x) => h("span", { class: "b" }, x.titulo || "—") },
        { label: "Texto", cell: (x) => h("div", { class: "trunc" }, x.texto || "—") },
        { label: "Estado", cell: (x) => x.activo ? pill("Activo", "verde") : pill("Inactivo") }
      ]
    });
  };

  // ---------------------------------------------------------- Preguntas frecuentes
  PAGES.preguntas = async (c) => {
    c.append(pageHead("Preguntas frecuentes", "Se muestran en /preguntas-frecuentes y, si agregás el bloque en Página principal, también en la portada."));
    const box = h("div"); c.append(box);
    await crud(box, {
      col: "faqs", inlineAdd: true, addLabel: "Agregar pregunta", sortable: true, newDefaults: { activo: true },
      toggle: { key: "activo", hide: "Desactivar", show: "Activar" }, label: (x) => x.pregunta,
      fields: () => [
        { key: "pregunta", label: "Pregunta", full: true },
        { key: "respuesta", label: "Respuesta", type: "textarea", full: true, rows: 3 },
        { key: "activo", label: "Activa", type: "checkbox", auto: true }
      ],
      columns: [
        { label: "Pregunta", cell: (x) => h("span", { class: "b" }, x.pregunta) },
        { label: "Respuesta", cell: (x) => h("div", { class: "trunc" }, x.respuesta) },
        { label: "Estado", cell: (x) => x.activo ? pill("Activa", "verde") : pill("Inactiva") }
      ]
    });
  };

  // ---------------------------------------------------------- Páginas
  PAGES.paginas = async (c) => {
    const box = h("div");
    let ctx;
    c.append(pageHead("Páginas", "Páginas de texto como Términos y condiciones, Política de privacidad o Tabla de talles. Cada una queda en /p/su-direccion; agregala al pie desde Navegación.",
      h("button", { class: "btn", type: "button", onclick: () => ctx.editar(null) }, "Nueva página")));
    c.append(infoBox("Formato del texto", [
      "Una línea en blanco separa párrafos.",
      "«## Título» arma un subtítulo y «- algo» un ítem de lista.",
      "Para una tabla (ej. talles) escribí filas con barras: <code>| Talle | Cintura | Cadera |</code> y abajo <code>| S | 64 | 90 |</code>. La primera fila es el encabezado."]));
    c.append(box);
    ctx = await crud(box, {
      col: "pages", addTitle: "Nueva página", editTitle: "Editar página", wide: true, newDefaults: { activo: true }, label: (x) => x.titulo,
      toggle: { key: "activo", hide: "Desactivar", show: "Activar" },
      fields: (items, item) => [
        { key: "titulo", label: "Título" },
        { key: "slug", label: "Dirección", placeholder: "se genera sola", help: item ? "Queda en /p/" + item.slug : "Si la dejás vacía se arma con el título." },
        { key: "contenido", label: "Contenido", type: "textarea", full: true, rows: 16 },
        { key: "activo", label: "Publicada", type: "checkbox", auto: true }
      ],
      columns: [
        { label: "Título", cell: (x) => h("span", { class: "b" }, x.titulo) },
        { label: "Dirección", cell: (x) => h("a", { href: (BASE ? "" : SITE_URL) + "/p/" + x.slug, target: "_blank", rel: "noopener" }, "/p/" + x.slug) },
        { label: "Estado", cell: (x) => x.activo ? pill("Publicada", "verde") : pill("Oculta") }
      ]
    });
  };

  // ---------------------------------------------------------- Diseño
  const FUENTES = ["Arial", "Helvetica", "Georgia", "Verdana", "Trebuchet MS", "Inter", "Montserrat", "Poppins", "Roboto", "Open Sans", "Lato", "Oswald", "Bebas Neue", "Anton", "Archivo Black", "Playfair Display", "Raleway", "Nunito", "Rubik", "Space Grotesk", "Sora", "DM Sans", "Barlow", "Barlow Condensed", "Teko", "Russo One"];
  const DISENO_ORIGINAL = { fondo: "#000000", superficie: "#0b0b0b", texto: "#ffffff", textoSecundario: "#b0b0b0", principal: "#d4af37", textoBoton: "#000000", crema: "#f4dec1", borde: "#2a2a2a", acento: "#001a4d", ofertas: "#e0493a", nuevo: "#2dff6b", whatsapp: "#25d366", fuenteTitulos: "Arial", fuenteTexto: "Arial", degradado: true, fondoImagen: "", fondoAnimado: "ninguno", radio: 16, anchoMaximo: 720, columnas: 2 };
  PAGES.diseno = async (c) => {
    const state = Object.assign({}, await api("GET", "/api/admin/design"));
    const loadFont = (f) => {
      if (!f || ["Arial", "Helvetica", "Georgia", "Verdana", "Trebuchet MS"].includes(f) || document.querySelector('link[data-font="' + f + '"]')) return;
      document.head.append(h("link", { rel: "stylesheet", "data-font": f, href: "https://fonts.googleapis.com/css2?family=" + encodeURIComponent(f).replace(/%20/g, "+") + ":wght@400;700&display=swap" }));
    };
    const preview = h("div", { class: "preview" });
    const pint = (v) => {
      loadFont(v.fuenteTitulos); loadFont(v.fuenteTexto);
      const ft = '"' + (v.fuenteTitulos || "Arial") + '", Arial, sans-serif', fx = '"' + (v.fuenteTexto || "Arial") + '", Arial, sans-serif';
      const bg = (v.videoFondo || v.videoFondoCelular) && v.videoFondoPoster ? "linear-gradient(rgba(0,0,0," + ((v.videoFondoOscurecer || 0) / 100) + "),rgba(0,0,0," + ((v.videoFondoOscurecer || 0) / 100) + ")), url(\"" + encodeURI(v.videoFondoPoster) + "\") center/cover" : (v.fondoImagen ? (v.degradado ? "linear-gradient(rgba(0,0,0,.6),rgba(0,0,0,.6)), " : "") + 'url("' + encodeURI(v.fondoImagen) + '") center/cover, ' : "") +
        (v.degradado ? "radial-gradient(circle at top left, " + v.principal + "40, transparent 40%), radial-gradient(circle at bottom right, " + v.acento + ", transparent 50%), " : "") + v.fondo;
      const r = Math.min(30, Number(v.radio) || 0);
      preview.innerHTML = "";
      preview.style.cssText = "background:" + bg + ";color:" + v.texto + ";font-family:" + fx + ";padding:14px";
      preview.append(
        h("div", { style: "display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid " + v.borde + ";padding-bottom:10px;margin-bottom:12px" },
          h("span", { style: "font-family:" + ft + ";font-weight:700;color:" + v.principal }, "KIKI CALAFATE"),
          h("span", { style: "display:flex;gap:6px" }, h("span", { style: "width:24px;height:24px;border-radius:50%;background:" + v.whatsapp }), h("span", { style: "width:24px;height:24px;border-radius:50%;border:1px solid " + v.borde }))),
        h("div", { style: "border:1px solid " + v.borde + ";border-radius:" + r + "px;padding:10px;display:flex;gap:10px;align-items:center;margin-bottom:12px;background:rgba(0,0,0,.5)" },
          h("span", { style: "width:30px;height:30px;border-radius:50%;border:1px solid " + v.principal + ";display:flex;align-items:center;justify-content:center;font-size:14px" }, "🚚"),
          h("span", null, h("b", { style: "display:block;font-size:13px" }, "Envíos a domicilio"), h("span", { style: "font-size:11px;color:" + v.principal }, "Coordiná por WhatsApp"))),
        h("div", { style: "font-family:" + ft + ";font-weight:700;font-size:18px;margin-bottom:8px" }, "Productos"),
        h("div", { style: "display:flex;gap:6px;margin-bottom:10px" },
          h("span", { style: "padding:5px 10px;border-radius:20px;font-size:11px;background:" + v.principal + ";color:" + v.textoBoton }, "Todas"),
          h("span", { style: "padding:5px 10px;border-radius:20px;font-size:11px;border:1px solid " + v.borde }, "Calzas")),
        h("div", { style: "border:1px solid " + v.borde + ";border-radius:" + r + "px;overflow:hidden;background:" + v.superficie + ";position:relative" },
          h("div", { style: "height:90px;background:radial-gradient(circle at 50% 35%, #2c2618, #141414 75%);display:flex;align-items:center;justify-content:center;color:#777;font-size:12px" }, "Foto"),
          h("span", { style: "position:absolute;top:6px;left:6px;display:flex;gap:4px" },
            h("span", { style: "background:" + v.nuevo + ";color:#000;font-size:9px;font-weight:700;padding:2px 5px;border-radius:4px" }, "NUEVO"),
            h("span", { style: "background:" + v.ofertas + ";color:#fff;font-size:9px;font-weight:700;padding:2px 5px;border-radius:4px" }, "-30%")),
          h("div", { style: "padding:10px" },
            h("div", { style: "font-family:" + ft + ";font-weight:700" }, "Calza tiro alto"),
            h("div", { style: "font-size:11px;color:" + v.textoSecundario + ";margin:2px 0 4px" }, "Talles: S, M, L"),
            h("div", { style: "color:" + v.principal + ";font-weight:700;margin-bottom:8px" }, "$18.000 ", h("del", { style: "color:" + v.textoSecundario + ";font-weight:400;font-size:11px" }, "$25.000")),
            h("div", { style: "background:" + v.principal + ";color:" + v.textoBoton + ";text-align:center;border-radius:8px;padding:7px;font-weight:700;font-size:12px" }, "Agregar al pedido"))));
    };
    const colores = [["fondo", "Color de fondo"], ["superficie", "Color de tarjetas / superficies"], ["texto", "Color de texto"], ["textoSecundario", "Color de texto secundario"],
      ["principal", "Color principal (botones, precios, detalles)"], ["textoBoton", "Color del texto de los botones"], ["acento", "Color del degradado de fondo"], ["borde", "Color de bordes"],
      ["ofertas", "Color de ofertas (etiqueta de descuento)"], ["nuevo", "Color de productos nuevos (etiqueta \"Nuevo\")"], ["whatsapp", "Color del botón de WhatsApp"]];
    const render = () => {
      c.innerHTML = "";
      c.append(pageHead("Diseño", "Colores, tipografías y fondo de toda la tienda. La vista previa se actualiza mientras editás; nada cambia en el sitio hasta que guardes."));
      const grupo = (titulo, desc, fields, cls) => {
        const f = buildForm(fields, state, { onChange: (v) => { fields.forEach((x) => { state[x.key] = v[x.key]; }); pint(state); } });
        if (cls) f.el.className = cls;
        return [h("div", { class: "seccion-label" }, titulo), desc ? h("p", { class: "desc" }, desc) : null, f.el];
      };
      const form = h("div", null,
        grupo("Paleta", "Los colores base de la tienda.", colores.map(([k, l]) => ({ key: k, label: l, type: "color" })), "colores"),
        grupo("Tipografía", "Podés elegir de la lista o escribir el nombre de cualquier fuente de Google Fonts.", [
          { key: "fuenteTitulos", label: "Tipografía de títulos", suggest: FUENTES, live: true },
          { key: "fuenteTexto", label: "Tipografía de texto", suggest: FUENTES, live: true }]),
        grupo("Video de fondo", "Un video detrás de toda la tienda, que se reproduce solo, sin sonido y en bucle. Si cargás un video, reemplaza al fondo animado y a la imagen de fondo. Ideal: MP4 de 10 a 20 segundos y menos de 5 MB.", [
          { key: "videoFondo", label: "Video para computadora (MP4 horizontal, ideal 1280×720)", type: "video", posterKey: "videoFondoPoster", full: true },
          { key: "videoFondoCelular", label: "Video para celular (opcional, MP4 vertical, ideal 720×1280)", type: "video", posterKey: "videoFondoPoster", full: true, help: "Si no cargás uno, en el celular se usa el de computadora recortado." },
          { key: "videoFondoPoster", label: "Foto que se ve mientras carga el video", type: "image", full: true, help: "Se saca sola del video al subirlo." },
          { key: "videoFondoOscurecer", label: "Oscurecer el video (0 a 90)", type: "number", min: 0, max: 90, live: true, help: "Más alto = los textos y productos se leen mejor. Recomendado: 50 a 65." }]),
        grupo("Fondo", "Una foto detrás de toda la tienda. Se oscurece para que no compita con los productos.", [
          { key: "fondoAnimado", label: "Fondo animado", type: "select", options: [["ninguno", "Ninguno"], ["patagonia", "Patagonia en movimiento (montañas y red de puntos)"], ["patagonia-hora", "Patagonia según la hora (el cielo cambia: amanecer, día, atardecer y noche)"], ["fitness", "Fitness en movimiento (íconos deportivos que se arman con puntos)"], ["probador", "Probador Kiki (chicas con la ropa de la tienda, perchas y bolsa)"], ["glaciar", "Glaciar Perito Moreno (pared de hielo, lago y desprendimientos)"], ["logo", "Logo de estrellas (tu logo armado con estrellas que brillan)"]], full: true, help: "Patagonia: cordillera tipo Fitz Roy con puntos que se mueven con el viento. Patagonia según la hora: la misma, pero el cielo va cambiando solo con la hora del visitante (amanecer naranja, día azul con sol, atardecer violeta y noche con luna y estrellas). Fitness: los puntos forman una pesa, un corazón, una pesa rusa, una zapatilla y un cronómetro, con una línea de latidos abajo. Probador Kiki: una chica con conjunto en el probador, calza y remera en percha, una chica con campera y la bolsa con la K. Glaciar Perito Moreno: la pared de hielo sobre el lago, témpanos y desprendimientos que caen al agua. Logo de estrellas: tu logo se arma con estrellas, brilla, explota en una lluvia de estrellas y se vuelve a formar, con cielo estrellado y estrellas fugaces. Usan los colores de la paleta. No se ven en esta vista previa: guardá y mirá la tienda." },
          { key: "fondoImagen", label: "Imagen de fondo (opcional)", type: "image" },
          { key: "degradado", label: "Usar el degradado de color en el fondo", type: "checkbox", full: true }]),
        grupo("Forma", null, [
          { key: "radio", label: "Redondeo de esquinas (px)", type: "number", min: 0, max: 40, live: true },
          { key: "anchoMaximo", label: "Ancho máximo de la tienda (px)", type: "number", min: 360, max: 1600, help: "720 = diseño tipo celular centrado. 1200 = más ancho en computadora." },
          { key: "columnas", label: "Productos por fila", type: "select", options: [["1", "1"], ["2", "2"], ["3", "3"], ["4", "4"]] }]));
      form.firstChild.style.marginTop = "0";
      const err = h("span", { class: "error" });
      const btn = h("button", { class: "btn", type: "button" }, "Guardar cambios");
      btn.onclick = async () => {
        err.textContent = ""; btn.disabled = true;
        try { await api("PUT", "/api/admin/design", Object.assign({}, state, { columnas: Number(state.columnas) })); toast("Diseño guardado. Ya se ve en la tienda."); }
        catch (e) { err.textContent = e.message; }
        btn.disabled = false;
      };
      const restaurar = h("button", { class: "btn outline", type: "button", onclick: async () => {
        if (!(await confirmar("¿Volver a los colores originales de Kiki Calafate (negro y dorado)? Se aplica cuando toques «Guardar cambios».", "Restaurar", false))) return;
        Object.assign(state, DISENO_ORIGINAL); render();
      } }, "Restaurar colores originales");
      c.append(h("div", { class: "diseno" }, form, h("div", { class: "preview-wrap" }, h("div", { class: "seccion-label", style: "margin-top:0" }, "Vista previa"), h("p", { class: "desc", style: "margin-bottom:10px" }, "Se actualiza mientras editás. La tienda no cambia hasta que guardes."), preview)));
      c.append(h("div", { class: "barra-guardar" }, btn, restaurar, err));
      pint(state);
    };
    render();
  };

  // ---------------------------------------------------------- Configuración
  PAGES.configuracion = async (c) => {
    const s = await api("GET", "/api/admin/settings");
    c.append(pageHead("Configuración", "Datos de contacto, logos y textos de la tienda.",
      h("a", { class: "btn outline", href: "/api/admin/backup" }, "Descargar copia de seguridad")));
    const state = Object.assign({}, s);
    const forms = [];
    const grupo = (titulo, desc, fields) => { const f = buildForm(fields, state); forms.push(f); return h("div", { class: "card" }, h("div", { class: "seccion-label", style: "margin-top:0" }, titulo), desc ? h("p", { class: "desc" }, desc) : null, f.el); };
    c.append(
      grupo("Datos de la tienda", null, [
        { key: "nombreTienda", label: "Nombre de la tienda" },
        { key: "whatsapp", label: "WhatsApp (con código de país, sin + ni espacios)", placeholder: "5492966526636", help: "A este número llegan los pedidos." },
        { key: "email", label: "Email de contacto", type: "email" },
        { key: "direccion", label: "Dirección / ciudad" },
        { key: "horarios", label: "Horarios / forma de atención" },
        { key: "instagram", label: "Instagram (usuario o link)", placeholder: "@kikicalafate" },
        { key: "facebook", label: "Facebook (usuario o link)" },
        { key: "tiktok", label: "TikTok (usuario o link)" }]),
      grupo("Logos", "Se recomiendan PNG con fondo transparente.", [
        { key: "logo", label: "Logo del encabezado", type: "image" },
        { key: "logoPie", label: "Logo del pie de página", type: "image" },
        { key: "favicon", label: "Ícono de la pestaña (favicon)", type: "image" }]),
      grupo("Pedidos por WhatsApp", "Así se arma el mensaje que le llega al WhatsApp de la tienda cuando un cliente envía su pedido.", [
        { key: "mensajePedido", label: "Inicio del mensaje", type: "textarea", rows: 2 },
        { key: "cierrePedido", label: "Cierre del mensaje", type: "textarea", rows: 2 },
        { key: "pedirNombre", label: "Pedir el nombre del cliente", type: "checkbox", auto: true },
        { key: "pedirTelefono", label: "Pedir el teléfono del cliente", type: "checkbox", auto: true },
        { key: "permitirCupones", label: "Permitir cupones de descuento en el carrito", type: "checkbox", auto: true }]),
      grupo("Textos de la tienda", null, [
        { key: "lema", label: "Frase del pie de página" },
        { key: "copyright", label: "Texto de copyright" },
        { key: "placeholderBuscador", label: "Texto del buscador" },
        { key: "mostrarBuscador", label: "Mostrar el buscador", type: "checkbox", auto: true },
        { key: "textoAgregar", label: "Botón «agregar»" },
        { key: "textoBotonPedido", label: "Botón para enviar el pedido" },
        { key: "textoSinStock", label: "Texto cuando no hay stock" },
        { key: "ocultarSinStock", label: "Ocultar productos sin stock", type: "checkbox", full: true, help: "Los productos agotados no se muestran en la tienda (ni su foto). Vuelven a aparecer solos cuando les cargás stock." },
        { key: "notaPie", label: "Nota al pie (opcional)", type: "textarea", rows: 2, full: true },
        { key: "textoArrepentimiento", label: "Texto de la página Botón de arrepentimiento", type: "textarea", rows: 3, full: true }]),
      grupo("Buscadores (SEO)", "Cómo aparece la tienda en Google y al compartir el link.", [
        { key: "seoTitulo", label: "Título de la página", full: true },
        { key: "seoDescripcion", label: "Descripción", type: "textarea", rows: 2, full: true }]));
    const err = h("span", { class: "error" });
    const btn = h("button", { class: "btn", type: "button" }, "Guardar cambios");
    btn.onclick = async () => {
      err.textContent = ""; btn.disabled = true;
      try { await api("PUT", "/api/admin/settings", Object.assign({}, state, ...forms.map((f) => f.own()))); toast("Configuración guardada"); }
      catch (e) { err.textContent = e.message; }
      btn.disabled = false;
    };
    c.append(h("div", { class: "barra-guardar" }, btn, err));
  };

  // ---------------------------------------------------------- Usuarios
  PAGES.usuarios = async (c) => {
    c.append(pageHead("Usuarios", "Quiénes pueden entrar al panel. Un usuario «staff» maneja pedidos, catálogo y contenido; solo un «admin» puede cambiar diseño, configuración y usuarios.",
      h("button", { class: "btn", type: "button", onclick: () => nuevo() }, "Nuevo usuario")));
    const lista = h("div"); c.append(lista);
    const load = async () => {
      const us = await api("GET", "/api/admin/users");
      lista.innerHTML = "";
      lista.append(tabla(["Nombre", "Email", "Rol", "Estado", "Último ingreso", ""], us.map((u) => h("tr", null,
        h("td", { class: "b" }, u.nombre, u.id === ME.id ? h("span", { class: "peq" }, "(vos)") : null), h("td", null, u.email),
        h("td", null, u.rol === "admin" ? pill("Admin", "dorado") : pill("Staff", "azul")),
        h("td", null, u.activo ? pill("Activo", "verde") : pill("Inactivo")),
        h("td", null, u.ultimoIngreso ? fechaHora(u.ultimoIngreso) : "—"),
        h("td", { class: "acciones" },
          h("button", { class: "link", onclick: () => editar(u) }, "Editar"),
          u.id !== ME.id ? h("button", { class: "link rojo", onclick: async () => {
            if (!(await confirmar("¿Borrar el usuario " + u.email + "?"))) return;
            await intentar(() => api("DELETE", "/api/admin/users/" + u.id), "Usuario borrado"); load();
          } }, "Eliminar") : null)))));
    };
    const nuevo = () => formModal({
      title: "Nuevo usuario",
      fields: [{ key: "nombre", label: "Nombre" }, { key: "email", label: "Email", type: "email" },
        { key: "rol", label: "Rol", type: "select", options: [["staff", "Staff"], ["admin", "Admin"]] },
        { key: "password", label: "Contraseña inicial (mín. 8)", type: "password", help: "Al entrar por primera vez se le pide que la cambie." }],
      values: { rol: "staff" },
      onSave: async (v) => { await api("POST", "/api/admin/users", v); toast("Usuario creado"); load(); }
    });
    const editar = (u) => formModal({
      title: "Editar usuario",
      fields: [{ key: "nombre", label: "Nombre" }, { key: "email", label: "Email", type: "email" },
        { key: "rol", label: "Rol", type: "select", options: [["staff", "Staff"], ["admin", "Admin"]] },
        { key: "activo", label: "Puede ingresar", type: "checkbox", auto: true },
        { key: "password", label: "Nueva contraseña (dejar vacío para no cambiarla)", type: "password", full: true }],
      values: Object.assign({}, u, { password: "" }),
      onSave: async (v) => {
        const body = { nombre: v.nombre, email: v.email, rol: v.rol, activo: v.activo };
        if (v.password) body.password = v.password;
        await api("PUT", "/api/admin/users/" + u.id, body); toast("Usuario guardado"); load();
      }
    });
    await load();
  };

  // ---------------------------------------------------------- Bitácora
  PAGES.bitacora = async (c) => {
    c.append(pageHead("Bitácora", "Registro de quién hizo qué en el panel y de los pedidos y solicitudes que llegaron desde la tienda."));
    const log = await api("GET", "/api/admin/audit");
    const st = { q: "", page: 1, size: 50 };
    const q = h("input", { type: "search", placeholder: "Buscar por usuario, acción o detalle…", style: "max-width:340px;margin-bottom:14px", oninput: () => { st.q = q.value.toLowerCase(); st.page = 1; draw(); } });
    const lista = h("div");
    c.append(q, lista);
    function draw() {
      const f = log.filter((x) => !st.q || (x.usuario + " " + x.accion + " " + x.detalle).toLowerCase().includes(st.q));
      lista.innerHTML = "";
      lista.append(tabla(["Fecha", "Usuario", "Acción", "Detalle"], f.slice((st.page - 1) * st.size, st.page * st.size).map((x) => h("tr", null,
        h("td", { style: "white-space:nowrap" }, fechaHora(x.fecha)), h("td", null, x.usuario), h("td", { class: "b" }, x.accion), h("td", null, h("div", { class: "trunc" }, x.detalle)))), "Sin registros."));
      lista.append(paginador(f.length, st, draw));
    }
    draw();
  };

  // ================================================================ arranque
  (async function init() {
    try {
      const r = await api("GET", "/api/auth/me");
      ME = r.user; startApp();
    } catch (e) { showLogin(); }
  })();
})();
