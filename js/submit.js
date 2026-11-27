// ===== Fighter submissions from the builder (Firebase) =====
// A player sends her finished fighter, with optional pictures, to the league owner's queue in admin.html.
// Pictures are shrunk in the browser and stored in Firestore, so nothing needs Firebase Storage.
const SUBMIT_FB = "10.12.2";
const ART_SLOTS = [["art", "Roster art"], ["fart", "Fight art"], ["zart", "Zero integrity art"], ["bart", "B-KO art"]];

const Submit = {
  enabled: !!(window.DESK_CONFIG && window.DESK_CONFIG.firebase && window.DESK_CONFIG.firebase.apiKey),
  ready: false, error: null, uid: null, db: null, mine: [], busy: false, uploads: {},

  async init(onChange) {
    this.onChange = onChange || (() => {});
    if (!this.enabled) return;
    try {
      for (const lib of ["app", "auth", "firestore"]) await submitLoadScript(`https://www.gstatic.com/firebasejs/${SUBMIT_FB}/firebase-${lib}-compat.js`);
      if (!firebase.apps.length) firebase.initializeApp(window.DESK_CONFIG.firebase);
      const cred = await firebase.auth().signInAnonymously();
      this.uid = cred.user.uid; this.db = firebase.firestore(); this.ready = true;
      await this.loadMine();
    } catch (e) { this.error = "Couldn't connect to the league's database: " + (e.code || e.message || e); }
    this.onChange();
  },

  async loadMine() {
    try {
      const snap = await this.db.collection("submissions").where("uid", "==", this.uid).get();
      this.mine = snap.docs.map(d => Object.assign({ id: d.id }, d.data())).sort((a, b) => b.createdAt - a.createdAt);
    } catch { this.mine = []; }
  },

  /** Shrink a picture to fit 600×800 and return it as a data URL under ~900 KB. */
  async shrink(file) {
    if (!/^image\//.test(file.type)) throw new Error("That file isn't a picture.");
    let bmp;
    try { bmp = await createImageBitmap(file); } catch { throw new Error("This browser can't read that picture. Try a JPG, PNG or WebP."); }
    const scale = Math.min(1, 600 / bmp.width, 800 / bmp.height);
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    for (const q of [0.85, 0.75, 0.65, 0.5]) {
      let url = c.toDataURL("image/webp", q);
      if (!url.startsWith("data:image/webp")) url = c.toDataURL("image/jpeg", q);
      if (url.length < 900000) return url;
    }
    throw new Error("That picture is too detailed to shrink enough. Try a smaller one.");
  },

  /** Send the fighter. rowCells: the roster row as an array. */
  async send({ player, name, stable, rowCells, summary }) {
    if (!this.ready) throw new Error("Not connected to the league's database.");
    const artIds = {};
    for (const [slot] of ART_SLOTS) {
      if (!this.uploads[slot]) continue;
      const ref = await this.db.collection("submissionArt").add({ uid: this.uid, slot, data: this.uploads[slot], createdAt: Date.now() });
      artIds[slot] = ref.id;
    }
    const ref = await this.db.collection("submissions").add({
      uid: this.uid, status: "pending", createdAt: Date.now(), player: player || "", name, stable: stable || "",
      row: rowCells.join("\t"), summary, art: artIds, adults: true, ownArt: true, note: ""
    });
    this.uploads = {};
    await this.loadMine();
    return ref.id;
  }
};

function submitLoadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement("script"); s.src = src; s.async = false;
    s.onload = resolve; s.onerror = () => reject(new Error("Couldn't load " + src));
    document.head.append(s);
  });
}
