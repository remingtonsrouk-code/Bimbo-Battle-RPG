// ===== Online fight rooms (Firebase) =====
// One Firestore document per fight, named by a 6-letter code. The full fight state is stored as JSON text,
// each corner's pick for the next roll sits in its own field, and every roll happens inside a transaction,
// so it happens exactly once no matter who presses the button.
const FB_VERSION = "10.12.2";
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const Online = {
  enabled: !!(window.DESK_CONFIG && window.DESK_CONFIG.firebase && window.DESK_CONFIG.firebase.apiKey),
  ready: false, error: null, uid: null, db: null,
  code: null, fight: null, unsub: null, busy: false, missing: false,
  recent: [],

  async init() {
    try { this.recent = JSON.parse(localStorage.getItem("lqa:online") || "[]"); } catch { this.recent = []; }
    if (!this.enabled) return;
    try {
      for (const lib of ["app", "auth", "firestore"]) await loadScript(`https://www.gstatic.com/firebasejs/${FB_VERSION}/firebase-${lib}-compat.js`);
      if (!firebase.apps.length) firebase.initializeApp(window.DESK_CONFIG.firebase);
      const cred = await firebase.auth().signInAnonymously();
      this.uid = cred.user.uid;
      this.db = firebase.firestore();
      this.ready = true;
    } catch (e) {
      this.error = friendlyFirebaseError(e);
    }
    render();
    if (this.ready) Season.retryWaiting();
    const m = location.hash.match(/^#join-([A-Za-z0-9]{6})$/);
    if (this.ready && m) { app.tab = "fight"; this.open(m[1].toUpperCase()); }
  },

  ref(code) { return this.db.collection("fights").doc(code); },
  saveRecent() { try { localStorage.setItem("lqa:online", JSON.stringify(this.recent.slice(0, 12))); } catch { } },
  remember(code, label) {
    this.recent = [{ code, label, at: Date.now() }].concat(this.recent.filter(r => r.code !== code)).slice(0, 12);
    this.saveRecent();
  },
  forget(code) {
    this.recent = this.recent.filter(r => r.code !== code); this.saveRecent();
    if (this.code === code) this.close();
    render();
  },
  close() {
    if (this.unsub) this.unsub();
    this.unsub = null; this.code = null; this.fight = null; this.missing = false;
    app.onlineCode = null;
    if (/^#join-/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
  },
  inviteLink(code) { return location.origin + location.pathname + "#join-" + code; },

  /** Create the fight document and open it. */
  async create(fight) {
    for (let tries = 0; tries < 6; tries++) {
      const code = Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
      const ref = this.ref(code);
      const snap = await ref.get();
      if (snap.exists) continue;
      fight.status = "waiting";
      await ref.set({
        code, owners: { red: this.uid, blue: null }, status: "waiting", createdAt: Date.now(), updatedAt: Date.now(),
        fight: JSON.stringify(fight), pick0: null, pick1: null
      });
      this.open(code);
      return code;
    }
    throw new Error("Couldn't find a free fight code. Try again.");
  },

  /** Watch a fight by code. */
  open(code) {
    if (!this.ready) { toast("Online fights aren't connected on this page."); return; }
    if (this.unsub) this.unsub();
    this.code = code; this.fight = null; this.missing = false;
    app.onlineCode = code; app.currentId = null; app.setup = null;
    this.unsub = this.ref(code).onSnapshot(snap => {
      if (!snap.exists) { this.fight = null; this.missing = true; render(); return; }
      const d = snap.data();
      let f;
      try { f = JSON.parse(d.fight); } catch { this.missing = true; render(); return; }
      Object.assign(f, { id: "on-" + code, online: true, code, owners: d.owners || {}, docStatus: d.status, picksDoc: [d.pick0, d.pick1] });
      if (d.status === "waiting") f.status = "waiting";
      this.fight = f; this.missing = false;
      this.remember(code, `${f.sides[0].build.name} vs ${f.sides[1].build.name}`);
      if (f.status === "done" && f.result) keepLocalCopy(f);
      render();
    }, e => { toast(friendlyFirebaseError(e)); });
    render();
  },

  corner(f) { return f.owners.red === this.uid ? 0 : f.owners.blue === this.uid ? 1 : null; },

  async setPick(f, s, patch) {
    const next = Object.assign({}, pickFor(f, s), patch, { ex: f.state.exchange + 1 });
    f.picksDoc[s] = next; render();
    try { await this.ref(f.code).update({ ["pick" + s]: next, updatedAt: Date.now() }); }
    catch (e) { toast(friendlyFirebaseError(e)); }
  },

  /** Blue takes her corner, with the loadout she chose. */
  async join(f, loadout) {
    if (this.busy) return; this.busy = true; render();
    try {
      await this.db.runTransaction(async tx => {
        const snap = await tx.get(this.ref(f.code));
        if (!snap.exists) throw new Error("This fight no longer exists.");
        const d = snap.data();
        if (d.owners.blue && d.owners.blue !== this.uid) throw new Error("Someone else already took the Blue corner.");
        if (d.owners.red === this.uid) throw new Error("You're already in the Red corner of this fight.");
        const fight = JSON.parse(d.fight);
        if (fight.v === 2) { cardSide(fight.sides[1], loadout, fight.cards); fight.state = newCardState(fight.sides, fight.cards); }
        else fight.sides[1].loadout = loadout;
        fight.status = "live";
        fight.picks = undefined;
        tx.update(this.ref(f.code), { "owners.blue": this.uid, status: "live", fight: JSON.stringify(fight), updatedAt: Date.now() });
      });
      toast("You're in the Blue corner.");
    } catch (e) { toast(e.message && !/permission/i.test(e.message) ? e.message : friendlyFirebaseError(e)); }
    finally { this.busy = false; render(); }
  },

  async transact(f, fn) {
    if (this.busy) return; this.busy = true; render();
    try {
      await this.db.runTransaction(async tx => {
        const ref = this.ref(f.code);
        const snap = await tx.get(ref);
        if (!snap.exists) throw new Error("This fight no longer exists.");
        const d = snap.data(), fight = JSON.parse(d.fight);
        const ok = fn(fight, [d.pick0, d.pick1]);
        if (!ok) return;
        if (fight.status === "done") fight.finishedAt = fight.finishedAt || Date.now();
        tx.update(ref, { fight: JSON.stringify(fight), status: fight.status === "done" ? "done" : "live", updatedAt: Date.now() });
      });
    } catch (e) { toast(e.message && !/permission/i.test(e.message) ? e.message : friendlyFirebaseError(e)); }
    finally { this.busy = false; render(); }
  },

  roll(f) {
    const expected = f.state.exchange;
    return this.transact(f, (fight, picks) => {
      if (fight.state.exchange !== expected || fight.status === "done" || fight.state.pending) { toast("That roll already happened."); return false; }
      const ex = expected + 1;
      if (!picks.every(p => p && p.ex === ex && p.ready)) { toast("Both corners need to lock in first."); return false; }
      const out = resolveExchange(fight, picks);
      fight.log.push({ n: fight.state.exchange, lines: out.lines });
      return true;
    });
  },

  /** Card fights: play both locked-in cards and roll. Opens the reaction window when someone holds a reaction. */
  cardRoll(f) {
    const expected = f.state.exchange;
    return this.transact(f, (fight, picks) => {
      if (fight.state.exchange !== expected || fight.status === "done" || fight.state.pending || fight.state.phase !== "choose") { toast("That roll already happened."); return false; }
      const ex = expected + 1;
      if (!picks.every(p => p && p.ex === ex && p.ready)) { toast("Both corners need to lock in first."); return false; }
      const r = beginRoll(fight, picks.map(p => ({ card: p.card || null, mod: +p.mod || 0 })));
      if (!r.waiting && r.lines.length) fight.log.push({ n: fight.state.exchange, lines: r.lines });
      return true;
    });
  },
  cardReact(f, s, id) {
    if (this.corner(f) !== s) return;
    return this.transact(f, fight => {
      if (fight.state.phase !== "react") return false;
      if (!react(fight, s, id)) return false;
      if (reactionsDone(fight)) fight.log.push({ n: fight.state.exchange + 1, lines: finishRoll(fight).lines });
      return true;
    });
  },

  answer(f, keep) {
    return this.transact(f, fight => {
      if (!fight.state.pending) return false;
      const lines = answerPending(fight, keep);
      if (fight.log.length) fight.log[fight.log.length - 1].lines = fight.log[fight.log.length - 1].lines.concat(lines);
      else fight.log.push({ n: fight.state.exchange, lines });
      return true;
    });
  },

  async remove(f) {
    try { await this.ref(f.code).delete(); toast("Online fight deleted."); }
    catch (e) { toast(friendlyFirebaseError(e)); }
    this.forget(f.code);
  }
};

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script"); s.src = src; s.async = false;
    s.onload = resolve; s.onerror = () => reject(new Error("Couldn't load " + src));
    document.head.append(s);
  });
}
function friendlyFirebaseError(e) {
  const code = (e && (e.code || e.message)) || "";
  if (/operation-not-allowed|admin-restricted/i.test(code)) return "Online fights need Anonymous sign-in turned on in Firebase (Authentication > Sign-in method).";
  if (/unauthorized-domain/i.test(code)) return "This site's address isn't on Firebase's authorized domains list (Authentication > Settings).";
  if (/permission/i.test(code)) return "Firebase refused that change. Check the security rules in the README, or whether you're in this fight.";
  if (/api-key|invalid-api/i.test(code)) return "The Firebase settings in config.js look wrong. Copy them again from your Firebase project.";
  if (/unavailable|network|Couldn't load/i.test(code)) return "Couldn't reach Firebase. Check your connection and reload.";
  return "Online fights hit an error: " + (e && e.message ? e.message : code);
}
/** Keep finished online fights in this browser's Results tab. */
function keepLocalCopy(f) {
  const id = "on-" + f.code;
  if (app.fights.some(x => x.id === id)) return;
  const copy = JSON.parse(JSON.stringify(f));
  delete copy.online; delete copy.picksDoc; delete copy.owners; delete copy.docStatus;
  copy.id = id; copy.fromOnline = f.code; copy.picks = [{}, {}];
  app.fights.push(copy); saveFights();
  Season.record(copy);
}
