// Avisos por WhatsApp (CallMeBot) para el dueño de la tienda.
//
// 1) Revisa la casilla de correo (IMAP) cada pocos minutos y manda un WhatsApp con el remitente
//    y el asunto de cada mail nuevo. No marca los mails como leídos.
// 2) Avisa al instante cada pedido nuevo que entra por la tienda.
//
// Variables de entorno (Railway → Variables):
//   CALLMEBOT_PHONE   número con código de país, ej. 5492966123456
//   CALLMEBOT_APIKEY  la clave que te manda el bot de CallMeBot
//   MAIL_USER         casilla a vigilar, ej. ventas@kikicalafate.com
//   MAIL_PASSWORD     contraseña de esa casilla
//   MAIL_IMAP_HOST    opcional (por defecto imap.hostinger.com)
//   MAIL_CHECK_MINUTES opcional (por defecto 3)
//
// Sin dependencias: usa tls de Node para hablar IMAP.
"use strict";
const tls = require("tls");
const fs = require("fs");
const path = require("path");

const PHONE = String(process.env.CALLMEBOT_PHONE || "").replace(/[^\d]/g, "");
const APIKEY = String(process.env.CALLMEBOT_APIKEY || "").trim();
const MAIL_USER = String(process.env.MAIL_USER || "").trim();
const MAIL_PASS = String(process.env.MAIL_PASSWORD || "");
const IMAP_HOST = String(process.env.MAIL_IMAP_HOST || "imap.hostinger.com").trim();
const IMAP_PORT = Number(process.env.MAIL_IMAP_PORT) || 993;
const EVERY_MIN = Math.max(1, Number(process.env.MAIL_CHECK_MINUTES) || 3);

const whatsappOn = () => !!(PHONE && APIKEY);
const log = (...a) => console.log("[avisos]", ...a);

// ---------------------------------------------------------------- WhatsApp (CallMeBot)
// CallMeBot acepta pocos mensajes seguidos: se mandan de a uno, con una pausa entre cada uno.
const queue = [];
let sending = false;
function whatsapp(text) {
  if (!whatsappOn()) return;
  queue.push(String(text).slice(0, 1500));
  if (!sending) drain();
}
async function drain() {
  sending = true;
  while (queue.length) {
    const text = queue.shift();
    const url = "https://api.callmebot.com/whatsapp.php?phone=" + encodeURIComponent("+" + PHONE) +
      "&apikey=" + encodeURIComponent(APIKEY) + "&text=" + encodeURIComponent(text);
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!r.ok) log("CallMeBot respondió", r.status);
    } catch (e) { log("no se pudo mandar el WhatsApp:", e.message); }
    await new Promise((res) => setTimeout(res, 8000));
  }
  sending = false;
}

// ---------------------------------------------------------------- IMAP mínimo
function decodeWords(s) {
  // Encabezados con =?utf-8?B?...?= o =?utf-8?Q?...?=
  return String(s || "").replace(/\?=\s+=\?/g, "?==?").replace(/=\?([^?]+)\?([bqBQ])\?([^?]*)\?=/g, (m, cs, enc, txt) => {
    try {
      const buf = enc.toUpperCase() === "B" ? Buffer.from(txt, "base64")
        : Buffer.from(txt.replace(/_/g, " ").replace(/=([0-9A-Fa-f]{2})/g, (x, h) => String.fromCharCode(parseInt(h, 16))), "binary");
      return new TextDecoder(/^utf-?8$/i.test(cs) ? "utf-8" : cs.toLowerCase().includes("8859") || /1252/.test(cs) ? "windows-1252" : "utf-8").decode(buf);
    } catch { return txt; }
  });
}
function imapSession() {
  return new Promise((resolve, reject) => {
    const sock = tls.connect({ host: IMAP_HOST, port: IMAP_PORT, servername: IMAP_HOST, timeout: 30000 });
    let buf = "", n = 0, pending = null, greeted = false;
    const fail = (e) => { if (pending) { pending.reject(e); pending = null; } else reject(e); sock.destroy(); };
    sock.setEncoding("utf8");
    sock.on("timeout", () => fail(new Error("tiempo de espera agotado")));
    sock.on("error", fail);
    sock.on("data", (d) => {
      buf += d;
      if (!greeted) {
        if (/\r\n/.test(buf)) {
          greeted = true; buf = "";
          resolve({
            cmd: (c) => new Promise((ok, ko) => {
              const tag = "K" + (++n);
              pending = { tag, ok, ko: ko, reject: ko };
              sock.write(tag + " " + c + "\r\n");
            }),
            close: () => { try { sock.write("ZZ LOGOUT\r\n"); } catch {} setTimeout(() => sock.destroy(), 500); }
          });
        }
        return;
      }
      if (!pending) return;
      const m = new RegExp("(^|\\r\\n)" + pending.tag + " (OK|NO|BAD)([^\\r\\n]*)\\r\\n").exec(buf);
      if (!m) return;
      const out = buf.slice(0, m.index + m[1].length);
      buf = buf.slice(m.index + m[0].length);
      const p = pending; pending = null;
      if (m[2] === "OK") p.ok(out); else p.ko(new Error("IMAP " + m[2] + m[3]));
    });
  });
}
const quote = (s) => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';

let stateFile = null;
function readState() { try { return JSON.parse(fs.readFileSync(stateFile, "utf8")); } catch { return {}; } }
function writeState(s) { try { fs.writeFileSync(stateFile, JSON.stringify(s)); } catch (e) { log("no se pudo guardar el estado:", e.message); } }

let checking = false, lastError = "";
async function checkMail() {
  if (checking) return;
  checking = true;
  let s = null;
  try {
    s = await imapSession();
    await s.cmd("LOGIN " + quote(MAIL_USER) + " " + quote(MAIL_PASS));
    const sel = await s.cmd("EXAMINE INBOX"); // solo lectura: no cambia nada en la casilla
    const validity = (/UIDVALIDITY (\d+)/.exec(sel) || [])[1] || "";
    const uidNext = Number((/UIDNEXT (\d+)/.exec(sel) || [])[1] || 0);
    const st = readState();
    if (!st.lastUid || st.validity !== validity) {
      // Primera vez (o la casilla cambió): se toma lo que ya está como visto, sin avisar.
      writeState({ validity, lastUid: Math.max(0, uidNext - 1) });
      log("vigilando " + MAIL_USER + " desde el mail " + Math.max(0, uidNext - 1));
      if (lastError) lastError = "";
      return;
    }
    const found = await s.cmd("UID SEARCH UID " + (st.lastUid + 1) + ":*");
    const uids = ((/\* SEARCH([\d ]*)/.exec(found) || [])[1] || "").trim().split(/\s+/).map(Number).filter((u) => u > st.lastUid);
    if (uids.length) {
      const nuevos = uids.slice(-10);
      const raw = await s.cmd("UID FETCH " + nuevos.join(",") + " (BODY.PEEK[HEADER.FIELDS (FROM SUBJECT)])");
      const blocks = raw.split(/\r\n(?=\* \d+ FETCH)/);
      const mails = blocks.map((b) => {
        const unfold = b.replace(/\r\n[ \t]+/g, " ");
        const from = decodeWords((/^From:\s*(.*)$/im.exec(unfold) || [])[1] || "").replace(/\s+/g, " ").trim();
        const subj = decodeWords((/^Subject:\s*(.*)$/im.exec(unfold) || [])[1] || "").replace(/\s+/g, " ").trim();
        return from || subj ? { from, subj } : null;
      }).filter(Boolean);
      const extra = uids.length - nuevos.length;
      if (mails.length === 1) whatsapp("📩 *Mail nuevo en " + MAIL_USER + "*\nDe: " + mails[0].from + "\nAsunto: " + (mails[0].subj || "(sin asunto)"));
      else if (mails.length) whatsapp("📩 *" + uids.length + " mails nuevos en " + MAIL_USER + "*\n" + mails.map((m) => "• " + m.from + " — " + (m.subj || "(sin asunto)")).join("\n") + (extra > 0 ? "\n…y " + extra + " más" : ""));
      writeState({ validity, lastUid: Math.max(...uids) });
    }
    if (lastError) { log("la casilla vuelve a responder"); lastError = ""; }
  } catch (e) {
    if (e.message !== lastError) log("no se pudo revisar el correo:", e.message);
    lastError = e.message;
  } finally {
    if (s) s.close();
    checking = false;
  }
}

// ---------------------------------------------------------------- API para el servidor de la tienda
function start(dataDir) {
  stateFile = path.join(dataDir, "avisos-correo.json");
  if (!whatsappOn()) { log("desactivados (faltan CALLMEBOT_PHONE y CALLMEBOT_APIKEY)"); return; }
  log("WhatsApp activo para +" + PHONE.slice(0, 4) + "…");
  // La primera vez que arranca con los avisos activos, manda un mensaje de prueba.
  const marca = path.join(dataDir, "avisos-activos.txt");
  if (!fs.existsSync(marca)) { prueba(); try { fs.writeFileSync(marca, new Date().toISOString()); } catch {} }
  if (MAIL_USER && MAIL_PASS) {
    setTimeout(checkMail, 15000);
    setInterval(checkMail, EVERY_MIN * 60000);
  } else log("sin casilla para vigilar (faltan MAIL_USER y MAIL_PASSWORD)");
}
const money = (n) => "$" + Number(n || 0).toLocaleString("es-AR");
function pedidoNuevo(o) {
  whatsapp("🛍️ *Pedido nuevo " + o.numero + "*\n" +
    (o.cliente && (o.cliente.nombre || o.cliente.telefono) ? "Cliente: " + [o.cliente.nombre, o.cliente.telefono].filter(Boolean).join(" · ") + "\n" : "") +
    o.items.map((i) => "• " + i.cantidad + " × " + i.nombre + (i.talle ? " (" + i.talle + ")" : "")).join("\n") +
    "\nTotal: " + money(o.total));
}
function prueba() { whatsapp("✅ Kiki Calafate: los avisos por WhatsApp están funcionando."); return whatsappOn(); }

module.exports = { start, pedidoNuevo, prueba, whatsappOn, _checkMail: checkMail, _decodeWords: decodeWords };
