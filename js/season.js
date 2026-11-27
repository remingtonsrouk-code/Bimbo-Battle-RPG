// ===== Season record and league art (Firebase) =====
// Finished fights are reported to the "results" collection, one document per fight. The Season tab reads them back
// for standings. The league owner can reject a bad report from admin.html. Approved character art lives in "art".

const Season = {
  results: null, loading: false, error: null, loadedFor: null,

  name() { return String(app.settings.season || "").trim(); },
  label() { return this.name() || "This semester"; },

  /** Build the record for one finished fight. */
  doc(f) {
    const r = f.result, side = i => ({ name: f.sides[i].build.name, stable: f.sides[i].build.stable || "", row: f.sides[i].build.row || null,
      style: f.v === 2 ? styleLabel(chosenStyle(f.sides[i])) : "", final: r.finalIntegrity[i], xp: r.xp[i].total });
    return {
      season: f.season !== undefined ? String(f.season || "") : this.name(),
      at: f.finishedAt || Date.now(), date: new Date(f.finishedAt || Date.now()).toISOString().slice(0, 10),
      red: side(0), blue: side(1), match: f.matchType, kind: f.kind, bout: f.bout || "ladder", phase: f.phase, game: f.v === 2 ? "cards" : "dice",
      winner: r.winner === null || r.winner === undefined ? null : r.winner, how: r.how, loserOutcome: r.loserOutcome || "",
      rolls: f.state.exchange, online: f.code || f.fromOnline || null,
      text: resultText(f), status: "reported", by: Online.uid
    };
  },

  /** Report a finished fight once. Friendlies are never reported. */
  async record(f) {
    if (!f || !f.result || UNRECORDED(f.bout) || f.reported === "ok") return;
    if (!Online.ready) { f.reported = Online.enabled ? "waiting" : "off"; saveFights(); return; }
    const id = (f.fromOnline || f.code) ? "on-" + (f.fromOnline || f.code) : f.id;
    try {
      await Online.db.collection("results").doc(id).set(this.doc(f));
      f.reported = "ok";
    } catch (e) {
      // the other corner (or a spectator) usually got there first for online fights
      f.reported = /permission/i.test(e.code || e.message || "") && (f.fromOnline || f.code) ? "ok" : "failed";
      if (f.reported === "failed") toast("Couldn't add this bout to the academy record. Use the Add to record button on the result to try again.");
    }
    const local = app.fights.find(x => x.id === f.id); if (local && local !== f) local.reported = f.reported;
    saveFights(); this.results = null; render();
  },
  /** Fights that finished while Firebase wasn't connected yet. */
  retryWaiting() { app.fights.filter(f => f.status === "done" && f.reported === "waiting").forEach(f => this.record(f)); },

  async load(force) {
    if (!Online.ready || this.loading) return;
    if (this.results && !force && this.loadedFor === this.name()) return;
    this.loading = true; this.error = null; render();
    try {
      const snap = await Online.db.collection("results").where("season", "==", this.name()).get();
      this.results = snap.docs.map(d => Object.assign({ id: d.id }, d.data())).sort((a, b) => b.at - a.at);
      this.loadedFor = this.name();
    } catch (e) { this.error = friendlyFirebaseError(e); }
    this.loading = false; render();
  },

  standings(list) {
    const stables = new Map(), fighters = new Map();
    const bump = (map, key, init) => { if (!map.has(key)) map.set(key, Object.assign({ w: 0, l: 0, d: 0, bkoFor: 0, bkoAgainst: 0, fights: 0 }, init)); return map.get(key); };
    for (const r of list) {
      [r.red, r.blue].forEach((sd, i) => {
        const won = r.winner === i, drew = r.winner === null, lostBko = !won && !drew && r.loserOutcome === "B-KO";
        for (const row of [bump(stables, sd.stable || "Unassigned", { name: sd.stable || "Unassigned" }), bump(fighters, sd.name, { name: sd.name, stable: sd.stable || "" })]) {
          row.fights++; if (drew) row.d++; else if (won) row.w++; else row.l++;
          if (won && r.loserOutcome === "B-KO") row.bkoFor++; if (lostBko) row.bkoAgainst++;
        }
        const fr = fighters.get(sd.name); fr.last = fr.last || (drew ? "D" : won ? "W" : "L");
      });
    }
    const order = (a, b) => b.w - a.w || a.l - b.l || a.name.localeCompare(b.name, undefined, { numeric: true });
    return { stables: [...stables.values()].sort(order), fighters: [...fighters.values()].sort(order) };
  },

  /** Rows in the Results tab's column order. */
  tsv(list) {
    return list.slice().sort((a, b) => a.at - b.at).map(r => [r.date, r.red.name, r.blue.name, r.match, `${BOUT_LABEL[r.bout] || "Bout"} · ${KIND_LABEL[r.kind] || r.kind}`, r.phase === "playoff" ? "Playoff" : "Regular",
      r.winner === null ? "Draw" : (r.winner === 0 ? r.red : r.blue).name, r.how, r.winner === null ? "" : (r.loserOutcome || "None"),
      r.red.final, r.blue.final, r.red.xp, r.blue.xp, r.rolls].join("\t")).join("\n");
  }
};

function renderSeason() {
  const head = h("div", { class: "toolbar" }, h("h2", {}, Season.label()),
    Online.ready ? h("div", { class: "row" },
      h("button", { class: "btn small", disabled: Season.loading, onclick: () => Season.load(true) }, Season.loading ? "Loading…" : "Refresh"),
      Season.results && Season.results.length ? h("button", { class: "btn small", onclick: () => copyText(Season.tsv(Season.results.filter(r => r.status !== "rejected")), "Results rows") }, "Copy Results-tab rows") : null) : null);
  if (!Online.enabled) return h("div", {}, head, h("div", { class: "empty" }, "The academy record needs the Firebase setup from the README (the same one online bouts use). Until then, the DM records results by hand."));
  if (Online.error) return h("div", {}, head, h("div", { class: "warn-box" }, Online.error));
  if (!Online.ready) return h("div", {}, head, h("div", { class: "empty" }, "Connecting…"));
  if (!Season.results || Season.loadedFor !== Season.name()) { Season.load(); return h("div", {}, head, h("div", { class: "empty" }, Season.error || "Loading the season record…")); }
  const list = Season.results.filter(r => r.status !== "rejected");
  const { stables, fighters } = Season.standings(list);
  const table = (cols, rows) => h("div", { class: "tbl-wrap" }, h("table", { class: "ref" }, h("tr", {}, cols.map(c => h("th", {}, c))), rows));
  return h("div", {}, head,
    h("p", { class: "source-line", style: "margin-top:-4px" }, `${list.length} bout${list.length === 1 ? "" : "s"} recorded. Ladder bouts, capstones and challenges land here when they finish; sparring and summer bouts don't. The sheet is still where the characters change. The ladder goes by wins.`),
    !list.length ? h("div", { class: "empty" }, "No bouts recorded this semester yet.") : h("div", { class: "rules-grid" },
      h("div", { class: "card" }, h("h3", {}, "Houses or groups"),
        table(["#", "Group", "W", "L", "D", "B-KOs dealt", "B-KOs taken"], stables.map((s, i) => h("tr", {}, h("td", { class: "num" }, i + 1), h("td", {}, s.name), ...[s.w, s.l, s.d, s.bkoFor, s.bkoAgainst].map(v => h("td", { class: "num" }, v)))))),
      h("div", { class: "card" }, h("h3", {}, "The ladder"),
        table(["Trainee", "Group", "W", "L", "Last", "B-KO'd"], fighters.map(f => h("tr", {}, h("td", {}, f.name), h("td", {}, f.stable), h("td", { class: "num" }, f.w), h("td", { class: "num" }, f.l), h("td", {}, f.last), h("td", { class: "num" }, f.bkoAgainst || ""))))),
      h("div", { class: "card", style: "grid-column:1/-1" }, h("h3", {}, "Bouts"),
        table(["Date", "Red", "Blue", "Match", "Winner", "How", "Loser"], list.map(r => h("tr", {},
          h("td", { class: "num" }, r.date), h("td", {}, r.red.name), h("td", {}, r.blue.name), h("td", {}, r.match + (r.phase === "playoff" ? " · Playoff" : "")),
          h("td", {}, r.winner === null ? "Draw" : (r.winner === 0 ? r.red : r.blue).name), h("td", {}, r.how), h("td", {}, r.winner === null ? "" : r.loserOutcome || "None")))))));
}

/** Approved art, referenced from the sheet as db:key. Loaded once per page. */
const ArtDb = {
  cache: {}, pending: {},
  get(key) {
    if (key in this.cache) return this.cache[key] || null;
    if (!this.pending[key] && Online.ready) {
      this.pending[key] = true;
      Online.db.collection("art").doc(key).get()
        .then(s => { const d = s.exists ? s.data().data : ""; this.cache[key] = typeof d === "string" && d.startsWith("data:image/") ? d : ""; render(); })
        .catch(() => { this.cache[key] = ""; render(); });
    }
    return null;
  }
};

/** New art for a character who's already on the roster. Goes to the DM's queue on admin.html, like a new character. */
const ArtSend = {
  open: null, uploads: {}, player: "", adults: false, own: false, busy: false, msg: "",
  toggle(f) { this.open = this.open === f.id ? null : f.id; this.uploads = {}; this.msg = ""; render(); },
  async pick(slot, file) {
    try { this.uploads[slot] = await Submit.shrink(file); this.msg = ""; } catch (e) { this.msg = e.message; }
    render();
  },
  async send(f) {
    const slots = Object.keys(this.uploads);
    if (!slots.length) { toast("Add at least one picture."); return; }
    if (!this.adults || !this.own) { toast("Tick both boxes to send."); return; }
    this.busy = true; render();
    try {
      const ids = {};
      for (const slot of slots) {
        const ref = await Online.db.collection("submissionArt").add({ uid: Online.uid, slot, data: this.uploads[slot], createdAt: Date.now() });
        ids[slot] = ref.id;
      }
      const label = Object.fromEntries(ART_SLOTS);
      await Online.db.collection("submissions").add({
        uid: Online.uid, status: "pending", kind: "art", createdAt: Date.now(), player: this.player.trim(),
        name: f.name, stable: f.stable || "", sheetRow: f.row || null, row: "",
        summary: `New art for ${f.name} (sheet row ${f.row || "?"}): ${slots.map(s => label[s]).join(", ")}`,
        art: ids, adults: true, ownArt: true, note: ""
      });
      toast("Sent to the DM for approval."); this.open = null; this.uploads = {}; this.adults = false; this.own = false;
    } catch (e) { toast(/permission/i.test(e.code || e.message || "") ? "Firebase refused it. Check that the rules are published." : (e.message || "Couldn't send it.")); }
    this.busy = false; render();
  }
};
function artSendPanel(f) {
  if (!Online.ready) return null;
  const S = ArtSend;
  if (S.open !== f.id) return h("div", {}, h("button", { class: "btn small", onclick: () => S.toggle(f) }, "Send new art"));
  return h("div", { class: "art-send stack", style: "gap:8px" },
    h("div", { class: "label" }, `New art for ${f.name}`),
    h("p", { class: "muted", style: "margin:0;font-size:13px" }, "Pick a picture for each slot you want to change. Pictures are shrunk to 600×800 and go to the DM; nothing changes on the site until the DM approves them."),
    ART_SLOTS.map(([slot, label]) => h("div", { class: "art-slot" },
      h("span", { class: "art-slot-name" }, label),
      S.uploads[slot] ? h("img", { src: S.uploads[slot], alt: "", class: "art-thumb" }) : null,
      h("input", { type: "file", accept: "image/*", "aria-label": label, onchange: e => { const file = e.target.files[0]; if (file) S.pick(slot, file); } }),
      S.uploads[slot] ? h("button", { class: "btn small", onclick: () => { delete S.uploads[slot]; render(); } }, "Remove") : null)),
    h("label", { class: "field" }, h("span", { class: "label" }, "Your name or handle"),
      h("input", { type: "text", value: S.player, oninput: e => { S.player = e.target.value; } })),
    h("label", { class: "check-line" }, h("input", { type: "checkbox", checked: S.adults, onchange: e => { S.adults = e.target.checked; } }), " Every character in these pictures is an adult (21 or older)."),
    h("label", { class: "check-line" }, h("input", { type: "checkbox", checked: S.own, onchange: e => { S.own = e.target.checked; } }), " I made these pictures or have permission to use them, and they don't depict a real person."),
    S.msg ? h("div", { class: "warn-note" }, S.msg) : null,
    h("div", { class: "row" },
      h("button", { class: "btn small primary", disabled: S.busy, onclick: () => S.send(f) }, S.busy ? "Sending…" : "Send to the DM"),
      h("button", { class: "btn small", onclick: () => S.toggle(f) }, "Cancel")));
}
