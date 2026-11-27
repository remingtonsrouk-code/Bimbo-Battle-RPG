// ===== League admin: approve fighters and art, police the season record =====
// Sign in with the Google account named in the Firestore rules. Everyone else gets "permission denied".
const $ = s => document.querySelector(s);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v; else if (v === true) el.setAttribute(k, ""); else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}
let toastTimer;
function toast(m) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.hidden = true, 4000); }
async function copyText(text, what) { try { await navigator.clipboard.writeText(text); toast(what + " copied"); } catch { toast("Copy didn't work here. Select the text and copy it by hand."); } }
const safeImg = d => typeof d === "string" && d.startsWith("data:image/") ? d : "";
const slugify = s => String(s || "fighter").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "fighter";
// Roster columns 17–20 (Art, Fight Art, Zero Art, B-KO Art) in the builder's row
const SLOT_COL = { art: 16, fart: 17, zart: 18, bart: 19 }, SLOT_SUFFIX = { art: "", fart: "-fight", zart: "-zero", bart: "-bko" };
const SLOT_LABEL = { art: "Roster", fart: "Fight", zart: "Zero", bart: "B-KO" };

const A = {
  tab: "subs", user: null, db: null, error: null, denied: false,
  subs: null, subFilter: "pending", artCache: {}, prefix: {}, notes: {},
  results: null, season: "", art: null, fights: null, busy: false
};
function adminError(e) {
  const c = (e && (e.code || e.message)) || "";
  if (/permission/i.test(c)) { A.denied = true; return "Firebase refused that. Check that the email in the Firestore rules matches the Google account you signed in with."; }
  if (/popup|cancelled/i.test(c)) return "Sign-in window closed before finishing.";
  if (/operation-not-allowed/i.test(c)) return "Turn on Google sign-in in Firebase (Authentication > Sign-in method > Google).";
  if (/unauthorized-domain/i.test(c)) return "Add this site's address under Authentication > Settings > Authorized domains.";
  return "Error: " + (e && e.message ? e.message : c);
}

async function init() {
  if (!Submit.enabled) { A.error = "Firebase isn't set up in config.js yet. See the README."; return render(); }
  try {
    for (const lib of ["app", "auth", "firestore"]) await submitLoadScript(`https://www.gstatic.com/firebasejs/${SUBMIT_FB}/firebase-${lib}-compat.js`);
    if (!firebase.apps.length) firebase.initializeApp(window.DESK_CONFIG.firebase);
    A.db = firebase.firestore();
    firebase.auth().onAuthStateChanged(u => { A.user = u && !u.isAnonymous ? u : null; A.denied = false; A.subs = null; render(); if (A.user) loadTab(); });
  } catch (e) { A.error = adminError(e); }
  render();
}
function signIn() { firebase.auth().signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(e => { toast(adminError(e)); }); }
function signOut() { firebase.auth().signOut(); }

function loadTab() {
  if (A.tab === "subs" && !A.subs) loadSubs();
  if (A.tab === "results" && !A.results) loadResults();
}

// ----- submissions -----
async function loadSubs() {
  try {
    const snap = await A.db.collection("submissions").get();
    A.subs = snap.docs.map(d => Object.assign({ id: d.id }, d.data())).sort((a, b) => b.createdAt - a.createdAt);
  } catch (e) { A.subs = []; toast(adminError(e)); }
  render();
}
function artFor(id) {
  if (!id) return null;
  if (!(id in A.artCache)) {
    A.artCache[id] = undefined;
    A.db.collection("submissionArt").doc(id).get().then(s => { A.artCache[id] = s.exists ? safeImg(s.data().data) : ""; render(); }).catch(() => { A.artCache[id] = ""; render(); });
  }
  return A.artCache[id];
}
function rowWithKeys(sub, keys) {
  const cells = String(sub.row || "").split("\t");
  for (const [slot, key] of Object.entries(keys || {})) if (SLOT_COL[slot] !== undefined) cells[SLOT_COL[slot]] = "db:" + key;
  return cells.join("\t");
}
async function approve(sub) {
  const prefix = slugify(A.prefix[sub.id] || sub.name), keys = {}, datas = {};
  A.busy = true; render();
  try {
    for (const [slot, id] of Object.entries(sub.art || {})) {
      const key = prefix + SLOT_SUFFIX[slot];
      const existing = await A.db.collection("art").doc(key).get();
      if (existing.exists && sub.kind !== "art") throw new Error(`Art "${key}" already exists. Change the art name and approve again.`);
      const src = await A.db.collection("submissionArt").doc(id).get();
      const data = src.exists ? safeImg(src.data().data) : "";
      if (data) { keys[slot] = key; datas[slot] = data; }
    }
    for (const [slot, key] of Object.entries(keys))
      await A.db.collection("art").doc(key).set({ data: datas[slot], name: sub.name, slot, from: sub.id, approvedAt: Date.now() });
    await A.db.collection("submissions").doc(sub.id).update({ status: "approved", artKeys: keys, note: A.notes[sub.id] || "", decidedAt: Date.now() });
    Object.assign(sub, { status: "approved", artKeys: keys, note: A.notes[sub.id] || "" });
    toast(sub.kind === "art" ? `Approved new art for ${sub.name}: ${Object.values(keys).map(k => "db:" + k).join(", ")}. Show Approved to copy them.` : `Approved ${sub.name}. Copy her roster row into the sheet.`);
  } catch (e) { toast(e.message && !/permission/i.test(e.message) ? e.message : adminError(e)); }
  A.busy = false; render();
}
async function reject(sub) {
  try {
    await A.db.collection("submissions").doc(sub.id).update({ status: "rejected", note: A.notes[sub.id] || "", decidedAt: Date.now() });
    Object.assign(sub, { status: "rejected", note: A.notes[sub.id] || "" }); toast(`Rejected ${sub.name}.`);
  } catch (e) { toast(adminError(e)); }
  render();
}
async function removeSub(sub) {
  try {
    for (const id of Object.values(sub.art || {})) await A.db.collection("submissionArt").doc(id).delete();
    await A.db.collection("submissions").doc(sub.id).delete();
    A.subs = A.subs.filter(x => x.id !== sub.id); toast("Submission deleted. Approved art stays in the Art tab.");
  } catch (e) { toast(adminError(e)); }
  render();
}
function renderSubs() {
  if (!A.subs) return h("div", { class: "empty" }, "Loading submissions…");
  const list = A.subs.filter(s => A.subFilter === "all" || s.status === A.subFilter);
  return h("div", { class: "stack" },
    h("div", { class: "toolbar" }, h("h2", {}, "Submissions"),
      h("div", { class: "row" },
        h("select", { "aria-label": "Show", onchange: e => { A.subFilter = e.target.value; render(); } },
          ["pending", "approved", "rejected", "all"].map(v => h("option", { value: v, selected: A.subFilter === v }, v === "all" ? "All" : v[0].toUpperCase() + v.slice(1)))),
        h("button", { class: "btn small", onclick: () => { A.subs = null; render(); loadSubs(); } }, "Refresh"))),
    h("p", { class: "source-line", style: "margin:0" }, "New characters: approving copies her pictures into the Art library under the art name below and gives you her roster row with db: art names filled in. New art for an existing character: approving saves the pictures under the art name, replacing any pictures already saved under those names. If her art cells already use those db: names, the site shows the new pictures straight away; if not, paste the db: names into her art cells."),
    list.length ? list.map(sub => {
      const keys = sub.artKeys || {}, slots = Object.keys(sub.art || {});
      return h("div", { class: "adm-item" },
        h("div", { class: "row", style: "justify-content:space-between" },
          h("h3", {}, sub.kind === "art" ? `New art: ${sub.name || "(no name)"}` : (sub.name || "(no name)")),
          h("span", { class: "label st-" + sub.status }, sub.status)),
        h("div", { class: "muted", style: "font-size:13px" }, `${sub.kind === "art" ? `Existing character, sheet row ${sub.sheetRow || "?"}` : (sub.stable || "No stable")} · from ${sub.player || "unnamed player"} · ${new Date(sub.createdAt).toLocaleString()} · confirmed adults and art rights: ${sub.adults && sub.ownArt ? "yes" : "no"}`),
        h("pre", { class: "out", style: "white-space:pre-wrap;margin:0" }, sub.summary || ""),
        slots.length ? h("div", { class: "thumbs" }, slots.map(slot => {
          const d = artFor(sub.art[slot]);
          return h("div", { class: "thumb" }, d ? h("img", { src: d, alt: `${sub.name}, ${SLOT_LABEL[slot]} art` }) : h("div", { class: "art-ph", style: "width:120px;height:160px;display:grid;place-items:center" }, d === "" ? "missing" : "…"),
            `${SLOT_LABEL[slot]}${keys[slot] ? " · db:" + keys[slot] : ""}`);
        })) : h("div", { class: "muted" }, "No pictures uploaded."),
        sub.status === "pending" ? h("div", { class: "row" },
          slots.length ? h("label", { class: "field" }, h("span", { class: "label" }, "Art name"),
            h("input", { type: "text", value: A.prefix[sub.id] ?? slugify(sub.name), oninput: e => { A.prefix[sub.id] = e.target.value; } })) : null,
          h("label", { class: "field", style: "flex:1;min-width:200px" }, h("span", { class: "label" }, "Note to the player (optional)"),
            h("input", { type: "text", value: A.notes[sub.id] || "", oninput: e => { A.notes[sub.id] = e.target.value; } }))) : sub.note ? h("div", { class: "muted" }, "Note: " + sub.note) : null,
        h("div", { class: "row" },
          sub.status === "pending" ? [h("button", { class: "btn primary small", disabled: A.busy, onclick: () => approve(sub) }, "Approve"), h("button", { class: "btn small danger", disabled: A.busy, onclick: () => reject(sub) }, "Reject")] : null,
          sub.kind === "art" ? (sub.status === "approved" ? Object.entries(keys).map(([slot, key]) => h("button", { class: "btn small", onclick: () => copyText("db:" + key, SLOT_LABEL[slot] + " art name") }, `Copy ${SLOT_LABEL[slot]} cell: db:${key}`)) : null)
            : h("button", { class: "btn small", onclick: () => copyText(rowWithKeys(sub, keys), "Roster row") }, sub.status === "approved" ? "Copy roster row" : "Copy roster row (no art keys yet)"),
          h("button", { class: "btn small danger", onclick: () => removeSub(sub) }, "Delete")));
    }) : h("div", { class: "empty" }, "Nothing here."));
}

// ----- season record -----
async function loadResults() {
  try {
    const snap = await A.db.collection("results").where("season", "==", A.season).get();
    A.results = snap.docs.map(d => Object.assign({ id: d.id }, d.data())).sort((a, b) => b.at - a.at);
  } catch (e) { A.results = []; toast(adminError(e)); }
  render();
}
async function setResult(r, status) {
  try { await A.db.collection("results").doc(r.id).update({ status }); r.status = status; } catch (e) { toast(adminError(e)); }
  render();
}
async function deleteResult(r) {
  try { await A.db.collection("results").doc(r.id).delete(); A.results = A.results.filter(x => x !== r); } catch (e) { toast(adminError(e)); }
  render();
}
function renderResultsTab() {
  return h("div", { class: "stack" },
    h("div", { class: "toolbar" }, h("h2", {}, "Academy record"),
      h("form", { class: "row", onsubmit: e => { e.preventDefault(); A.results = null; render(); loadResults(); } },
        h("input", { type: "text", "aria-label": "Season", placeholder: "Season (blank = no name)", value: A.season, oninput: e => { A.season = e.target.value.trim(); } }),
        h("button", { class: "btn small", type: "submit" }, "Load"))),
    h("p", { class: "source-line", style: "margin:0" }, "Every finished fight that wasn't a friendly is reported here. Reject a report to take it out of the standings; Restore puts it back. The Season name matches the Season setting on your Settings tab."),
    !A.results ? h("div", { class: "empty" }, "Loading…") : !A.results.length ? h("div", { class: "empty" }, "No fights reported for this season name.") :
      A.results.map(r => h("div", { class: "adm-item" },
        h("div", { class: "row", style: "justify-content:space-between" },
          h("strong", {}, `${r.red.name} vs ${r.blue.name} · ${r.match}`), h("span", { class: "label " + (r.status === "rejected" ? "st-rejected" : "st-approved") }, r.status)),
        h("pre", { class: "out", style: "white-space:pre-wrap;margin:0" }, r.text || ""),
        h("div", { class: "row" },
          r.status === "rejected" ? h("button", { class: "btn small", onclick: () => setResult(r, "reported") }, "Restore") : h("button", { class: "btn small danger", onclick: () => setResult(r, "rejected") }, "Reject"),
          h("button", { class: "btn small danger", onclick: () => deleteResult(r) }, "Delete")))));
}

// ----- art library -----
async function loadArt() {
  A.art = "loading"; render();
  try { const snap = await A.db.collection("art").get(); A.art = snap.docs.map(d => Object.assign({ key: d.id }, d.data())).sort((a, b) => a.key.localeCompare(b.key)); }
  catch (e) { A.art = null; toast(adminError(e)); }
  render();
}
const upload = { key: "", data: "", who: "", slot: "fart" };
const uploadKey = () => upload.who.trim() ? slugify(upload.who) + SLOT_SUFFIX[upload.slot] : slugify(upload.key);
async function saveUpload() {
  const key = uploadKey();
  if (!upload.data || !(upload.who.trim() || upload.key.trim())) { toast("Choose a picture, and a character or an art name."); return; }
  try {
    await A.db.collection("art").doc(key).set({ data: upload.data, name: key, slot: "", from: "admin", approvedAt: Date.now() });
    toast(`Saved as db:${key}. If her art cell already says that, the site shows it now.`); upload.key = ""; upload.data = ""; loadArt();
  } catch (e) { toast(adminError(e)); }
}
function renderArt() {
  return h("div", { class: "stack" },
    h("div", { class: "toolbar" }, h("h2", {}, "Art library"), h("button", { class: "btn small", onclick: loadArt }, A.art ? "Reload" : "Load the library")),
    h("p", { class: "source-line", style: "margin:0" }, "Pictures here show on the site when an art column says db: and the name, for example db:velvet-fight. Loading the library downloads every picture, so it can take a moment."),
    h("div", { class: "adm-item" }, h("h3", {}, "Add your own picture"),
      h("div", { class: "row" },
        h("input", { type: "file", accept: "image/*", onchange: async e => { const f = e.target.files[0]; if (!f) return; try { upload.data = await Submit.shrink(f); render(); } catch (err) { toast(err.message); } } }),
        upload.data ? h("img", { src: upload.data, alt: "", style: "width:45px;height:60px;object-fit:cover;border-radius:4px" }) : null,
        h("label", { class: "field" }, h("span", { class: "label" }, "Character"), h("input", { type: "text", value: upload.who, placeholder: "e.g. Ava", oninput: e => { upload.who = e.target.value; } })),
        h("label", { class: "field" }, h("span", { class: "label" }, "Slot"), h("select", { onchange: e => { upload.slot = e.target.value; render(); } }, Object.entries(SLOT_LABEL).map(([k, v]) => h("option", { value: k, selected: upload.slot === k }, v)))),
        h("label", { class: "field" }, h("span", { class: "label" }, "Or an art name"), h("input", { type: "text", value: upload.key, placeholder: "e.g. n07-fight", oninput: e => { upload.key = e.target.value; } })),
        h("button", { class: "btn small primary", onclick: saveUpload }, "Save")),
      h("p", { class: "muted", style: "margin:0;font-size:13px" }, "With a character, the art name is made for you: Ava + Fight saves as db:ava-fight. Saving over a name that already exists replaces that picture everywhere it's used.")),
    A.art === "loading" ? h("div", { class: "empty" }, "Loading…") : Array.isArray(A.art) ? (A.art.length ? h("div", { class: "art-grid" }, A.art.map(a => h("div", { class: "thumb" },
      h("img", { src: safeImg(a.data), alt: a.key }), h("span", { class: "num" }, "db:" + a.key),
      h("div", { class: "row" }, h("button", { class: "btn small", onclick: () => copyText("db:" + a.key, "Art name") }, "Copy"),
        h("button", { class: "btn small danger", onclick: async () => { try { await A.db.collection("art").doc(a.key).delete(); A.art = A.art.filter(x => x !== a); render(); } catch (e) { toast(adminError(e)); } } }, "Delete"))))) : h("div", { class: "empty" }, "No art yet.")) : null);
}

// ----- old online fights -----
async function loadFights() {
  try { const snap = await A.db.collection("fights").get(); A.fights = snap.docs.map(d => ({ id: d.id, status: d.data().status, updatedAt: d.data().updatedAt })).sort((a, b) => b.updatedAt - a.updatedAt); }
  catch (e) { toast(adminError(e)); }
  render();
}
async function clearFights(which) {
  const list = A.fights.filter(which); let n = 0;
  for (const f of list) { try { await A.db.collection("fights").doc(f.id).delete(); n++; } catch { } }
  toast(`Deleted ${n} fight${n === 1 ? "" : "s"}.`); loadFights();
}
function renderFights() {
  const week = Date.now() - 7 * 864e5;
  return h("div", { class: "stack" },
    h("div", { class: "toolbar" }, h("h2", {}, "Online fights"), h("button", { class: "btn small", onclick: loadFights }, A.fights ? "Reload" : "Load")),
    h("p", { class: "source-line", style: "margin:0" }, "Finished online fights are already in the academy record and in each player's Results tab, so clearing them only tidies the database."),
    A.fights ? [h("div", { class: "row" },
      h("span", {}, `${A.fights.length} fights: ${A.fights.filter(f => f.status === "done").length} finished, ${A.fights.filter(f => f.status !== "done").length} unfinished.`),
      h("button", { class: "btn small danger", onclick: () => clearFights(f => f.status === "done") }, "Delete finished fights"),
      h("button", { class: "btn small danger", onclick: () => clearFights(f => f.status !== "done" && (f.updatedAt || 0) < week) }, "Delete unfinished fights idle for a week"))] : null);
}

function render() {
  document.querySelectorAll("nav.tabs button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === A.tab)));
  const main = $("#main");
  const a = document.activeElement; if (a && main.contains(a) && a.matches("input[type=text]")) { setTimeout(() => { if (!main.contains(document.activeElement) || !document.activeElement.matches("input[type=text]")) render(); }, 400); return; }
  if (A.error) return main.replaceChildren(h("div", { class: "warn-box" }, A.error));
  if (!A.db) return main.replaceChildren(h("div", { class: "empty" }, "Connecting…"));
  if (!A.user) return main.replaceChildren(h("div", { class: "card stack", style: "max-width:520px" }, h("h2", {}, "League owner sign-in"),
    h("p", { class: "muted", style: "margin:0" }, "Sign in with the Google account named in your Firestore rules. Players don't need this page."),
    h("div", {}, h("button", { class: "btn primary", onclick: signIn }, "Sign in with Google"))));
  const bar = h("div", { class: "row", style: "justify-content:flex-end;margin-bottom:8px" }, h("span", { class: "muted", style: "font-size:13px" }, `Signed in as ${A.user.email}`), h("button", { class: "btn small", onclick: signOut }, "Sign out"));
  const view = { subs: renderSubs, results: renderResultsTab, art: renderArt, fights: renderFights }[A.tab]();
  main.replaceChildren(...[bar, A.denied ? h("div", { class: "warn-box", style: "margin-bottom:12px" }, "This account isn't the league owner in the Firestore rules, so Firebase refuses its changes. Put this account's email in the rules (see the README) and publish them.") : null, view].filter(Boolean));
}
document.querySelectorAll("nav.tabs button").forEach(b => b.addEventListener("click", () => { A.tab = b.dataset.tab; render(); if (A.user) loadTab(); }));
init();
