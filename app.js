// ===== EDIT THIS =====
const CONFIG = { name1: "Abdul Moiz", name2: "Nimra Ali", monogram: "M&N" };
// =====================
const $ = id => document.getElementById(id) || (console.warn("Missing element #" + id + " in index.html"), document.createElement("div"));
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const norm = c => c.toUpperCase().replace(/[^A-Z0-9]/g, "");

$("monogram").textContent = CONFIG.monogram;
$("lt1").textContent = `${CONFIG.name1} & ${CONFIG.name2}`;
document.title = `${CONFIG.name1} & ${CONFIG.name2} | Wedding`;

function show(id){
  const cur = document.querySelector(".view.active");
  const next = $(id);
  cur.classList.remove("show");
  setTimeout(() => {
    cur.classList.remove("active"); next.classList.add("active");
    requestAnimationFrame(() => requestAnimationFrame(() => next.classList.add("show")));
    const f = next.querySelector("input"); if (f) f.focus();
  }, 800);
}
function toast(msg){
  const t = $("toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 4000);
}

// Show envelope on load
requestAnimationFrame(() => $("v-envelope").classList.add("show"));
$("openBtn").addEventListener("click", () => { $("env").classList.add("open"); setTimeout(() => show("v-code"), 6000); });

// Decrypt the invitation file that matches the code
async function unlock(raw){
  const code = norm(raw);
  if (code.length !== 8) throw new Error("notfound");
  if (!window.crypto || !crypto.subtle) throw new Error("insecure");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  const name = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
  const r = await fetch(`data/${name}.json`, { cache: "no-store" });
  if (!r.ok) { console.warn("No file at", r.url, "status", r.status); throw new Error("notfound"); }
  const p = await r.json();
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(code), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: b64(p.salt), iterations: 200000, hash: "SHA-256" },
    base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(p.iv) }, key, b64(p.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}

$("codeInput").addEventListener("input", e => {
  const c = norm(e.target.value).slice(0, 8);
  e.target.value = c.length > 4 ? c.slice(0, 4) + "-" + c.slice(4) : c;
});

$("codeForm").addEventListener("submit", async e => {
  e.preventDefault();
  const btn = $("codeBtn"); btn.disabled = true; btn.textContent = "Checking...";
  const reset = () => { btn.disabled = false; btn.textContent = "View my invitation"; };
  let data;
  try { data = await unlock($("codeInput").value); }
  catch (err) {
    console.error(err);
    toast(err.message === "notfound" ? "That invitation code was not found. Please check your card and try again."
        : err.message === "insecure" ? "This page must be opened from the https website or http://localhost, not as a file."
        : "The invitation was found but could not be opened. The data files may be out of date.");
    return reset();
  }
  try { render(data); show("v-event"); }
  catch (err) { console.error(err); toast("The page files are out of sync. Please upload index.html and app.js from the same version."); }
  reset();
});


const FULLMON=["JANUARY","FEBRUARY","MARCH","APRIL","MAY","JUNE","JULY","AUGUST","SEPTEMBER","OCTOBER","NOVEMBER","DECEMBER"], FULLDAY=["SUNDAY","MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY"];
const ordinal = n => { const t = n % 100; if (t >= 11 && t <= 13) return "TH"; return ({1:"ST",2:"ND",3:"RD"})[n % 10] || "TH"; };
function renderDate(ev){
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ev.dateISO || "");
  if (!m) { $("datebar").textContent = ev.date; $("yearline").textContent = ""; return; }
  const d = new Date(+m[1], +m[2]-1, +m[3]);
  $("datebar").innerHTML = `<span class="dw">${FULLDAY[d.getDay()]}</span><span class="dnum">${d.getDate()}<sup>${ordinal(d.getDate())}</sup></span><span class="dm">${FULLMON[d.getMonth()]}</span>`;
  $("yearline").textContent = m[1];
}
function timeDigits(t){
  const m = /(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i.exec(t || "");
  if (!m) return t || "";
  let h = +m[1]; let ap = (m[3] || "").toUpperCase();
  if (!ap) ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m[2]} ${ap}`;
}
// Programme rows. EventTime can be one time ("7:30 PM") or several: "Gathering: 1:45 PM; Lunch: 2:30 PM"
function renderProgramme(t){
  const rows = String(t || "").split(/[;\n|]+/).map(p => {
    const m = /(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i.exec(p);
    if (!m) return null;
    const label = p.replace(m[0], "").replace(/[\s:.\-\u2013]+$/g, "").trim() || "Time";
    return `<li><span>${esc(label)}</span><i class="dots"></i><span>${timeDigits(m[0])}</span></li>`;
  }).filter(Boolean);
  $("progList").innerHTML = rows.join("");
  $("progList").parentElement.hidden = !rows.length;
}


// ===== Add to calendar =====
const CAL = { tzOffset: "+05:00", hours: 3 };   // Pakistan time; event length in hours
function eventTimes(ev){
  const m = /(\d{1,2}):(\d{2})/.exec(ev.time || ""), ap = /(AM|PM)/i.exec(ev.time || "");
  if (!ev.dateISO || !m) return null;
  let h = +m[1];
  if (ap) { const p = ap[1].toUpperCase(); if (p === "PM" && h < 12) h += 12; if (p === "AM" && h === 12) h = 0; }
  const start = new Date(`${ev.dateISO}T${String(h).padStart(2, "0")}:${m[2]}:00${CAL.tzOffset}`);
  return isNaN(start) ? null : [start, new Date(start.getTime() + CAL.hours * 36e5)];
}
const utc = d => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
const icsEsc = s => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const fold = l => { const o = []; while (l.length > 60) { o.push(l.slice(0, 60)); l = " " + l.slice(60); } o.push(l); return o.join("\r\n"); };
let icsUrl;
function setupCalendar(ev){
  const box = $("calBtn").parentElement, t = eventTimes(ev);
  if (!t) { box.hidden = true; return; }
  box.hidden = false;
  const title = `${ev.name} - ${CONFIG.name1} & ${CONFIG.name2}`;
  const where = [ev.venue, ev.address].filter(Boolean).join(", ");
  const note = `You are invited to the ${ev.name}.` + (ev.mapUrl ? `\nMap: ${ev.mapUrl}` : "");
  const lines = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Wedding Invitation//EN","CALSCALE:GREGORIAN","METHOD:PUBLISH","BEGIN:VEVENT",
    `UID:${utc(t[0])}-${Math.random().toString(36).slice(2)}@wedding-invitation`,`DTSTAMP:${utc(new Date())}`,
    `DTSTART:${utc(t[0])}`,`DTEND:${utc(t[1])}`,`SUMMARY:${icsEsc(title)}`,`LOCATION:${icsEsc(where)}`,`DESCRIPTION:${icsEsc(note)}`,
    "BEGIN:VALARM","TRIGGER:-P1D","ACTION:DISPLAY","DESCRIPTION:Tomorrow: wedding event","END:VALARM",
    "BEGIN:VALARM","TRIGGER:-PT3H","ACTION:DISPLAY","DESCRIPTION:Wedding event starts in 3 hours","END:VALARM",
    "END:VEVENT","END:VCALENDAR"];
  if (icsUrl) URL.revokeObjectURL(icsUrl);
  icsUrl = URL.createObjectURL(new Blob([lines.map(fold).join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" }));
  $("calIcs").href = icsUrl;
  $("calGoogle").href = "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" + encodeURIComponent(title) +
    "&dates=" + utc(t[0]) + "/" + utc(t[1]) + "&location=" + encodeURIComponent(where) + "&details=" + encodeURIComponent(note);
  $("calOutlook").href = "https://outlook.live.com/calendar/0/deeplink/compose?path=/calendar/action/compose&rru=addevent&subject=" + encodeURIComponent(title) +
    "&startdt=" + encodeURIComponent(t[0].toISOString()) + "&enddt=" + encodeURIComponent(t[1].toISOString()) +
    "&location=" + encodeURIComponent(where) + "&body=" + encodeURIComponent(note);
  $("calBtn").onclick = () => { const o = $("calMenu").hidden; $("calMenu").hidden = !o; $("calBtn").setAttribute("aria-expanded", o); };
}
// ===== Card download (event 1 -> Wedding, event 2 -> Walima) =====
const CARDS = {
  "1": { file: "cards/Wedding_Ceremony.jpg", save: "Wedding-Ceremony.jpg" },
  "2": { file: "cards/Walima.jpg",           save: "Walima-Ceremony.jpg" }
};
function setupCardDownload(ev){
  const a = $("cardDl"); if (!a) return;
  let card = CARDS[String(ev.eventId || "")];
  if (!card) card = /walima/i.test(ev.name || "") ? CARDS["2"] : /wedding/i.test(ev.name || "") ? CARDS["1"] : null;
  if (!card){ a.hidden = true; return; }
  a.href = card.file; a.setAttribute("download", card.save); a.hidden = false;
}
function render(d){
  const ev = d.event, n = d.guests.length;
  $("family").textContent = d.family;
  $("p1").textContent = ev.p1;
  $("pp1").textContent = ev.pp1;
  $("p2").textContent = ev.p2;
  $("pp2").textContent = ev.pp2;
  $("evName").textContent = ev.name;
  renderDate(ev);
  renderProgramme(ev.time);
  $("evVenue").innerHTML = `<strong>${esc(ev.venue)}</strong>` + (ev.address ? `<span>${esc(ev.address)}</span>` : "");
  if (ev.mapUrl) $("evMap").href = ev.mapUrl; else $("evMap").hidden = true;
  $("guestHead").textContent = n === 1 ? "This invitation is for 1 guest" : `This invitation is for ${n} guests`;
  $("guestList").innerHTML = d.guests.map(g => `<li>${esc(g)}</li>`).join("");
  setupCalendar(ev);
  setupCardDownload(ev);
}
