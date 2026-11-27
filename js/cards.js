// ===== Card layer (pure; no DOM). Uses the helpers in engine.js. =====
// A fight played with cards: each roll both corners play one card (or pass) before the dice,
// and may answer the dice with a reaction card. The dice, modifiers and ending rules are the same as before.

const DECK_SIZE = 12, HAND_START = 4, MAX_REACTIONS = 2;
const SIGNATURE_CAP = { Amateur: 2, Veteran: 4, Warmaid: 6 };

/** Built-in card list. The sheet's Cards tab can rename, retext, revalue or add art to any of these. */
const DEFAULT_CARDS = {
  "Press":   { type: "Basic", effect: "press", value: 1, text: "+1. This roll also carries your style's tag." },
  "Focus":   { type: "Basic", effect: "focus", value: 0, text: "Roll two dice and keep the higher." },
  "Gamble":  { type: "Basic", effect: "gamble", value: 4, text: "Roll two dice and keep the lower, then +4." },
  "Brace":   { type: "Basic", effect: "brace", value: 2, text: "Opponent −2 this roll." },
  "Build":   { type: "Basic", effect: "build", value: 3, text: "No bonus now. +3 on your next roll." },
  "Counter": { type: "Basic", effect: "counter", value: 2, text: "Read her: if the opponent plays a skill card this roll, it does nothing and you get +2. If she doesn't, you get −1." },
  "Push":    { type: "Reaction", effect: "push", value: 2, text: "After the dice: +2." },
  "Reroll":  { type: "Reaction", effect: "reroll", value: 0, text: "After the dice: reroll your die and keep the new result." },
  "Deny":    { type: "Reaction", effect: "deny", value: 0, text: "After the dice: the opponent rerolls her die and keeps the new result." }
};
for (const k of Object.keys(SKILLS)) DEFAULT_CARDS[k] = { type: k === "Finisher" ? "Finisher" : "Skill", effect: "skill", skill: k, value: 0, text: SKILLS[k].text };

/** Each style's four basic cards (dealt in this order to fill the deck) and its reaction card. */
const STYLE_SETS = {
  "Titboxer":   { basics: ["Press", "Build", "Gamble", "Brace"], reaction: "Push" },
  "Titfighter": { basics: ["Press", "Brace", "Focus", "Build"], reaction: "Reroll" },
  "Duelist":    { basics: ["Focus", "Counter", "Press", "Brace"], reaction: "Deny" },
  "Sexfighter": { basics: ["Counter", "Gamble", "Press", "Focus"], reaction: "Reroll" },
  "Amazon":     { basics: ["Press", "Build", "Brace", "Focus"], reaction: "Push" },
  "Harpy":      { basics: ["Press", "Gamble", "Counter", "Build"], reaction: "Push" },
  "Siren":      { basics: ["Focus", "Brace", "Press", "Counter"], reaction: "Reroll" },
  "Nymph":      { basics: ["Counter", "Focus", "Press", "Gamble"], reaction: "Deny" },
  "Champion":   { basics: ["Press", "Focus", "Brace", "Counter"], reaction: "Push" }
};
const STYLE_TAG = s => MATCH_TAG[(STYLES[s] || ["Titboxing"])[0]];

/** Merge the sheet's Cards tab over the defaults. rows: [{key, name, type, effect, value, skill, text, art}] */
function cardLibrary(rows) {
  const lib = JSON.parse(JSON.stringify(DEFAULT_CARDS));
  for (const k of Object.keys(lib)) lib[k].name = k;
  for (const r of rows || []) {
    const key = r.key || r.name; if (!key) continue;
    lib[key] = Object.assign({}, lib[key] || {}, r, { name: r.name || key });
  }
  return lib;
}

/**
 * Build a fighter's deck for one fight.
 * signature: skill names she brings (Finisher among them goes to reserve, still using a slot).
 * changes: [{op:"+"|"-", key}] from the sheet's Deck Changes column.
 */
function buildDeck(lib, styleName, signature, changes) {
  const set = STYLE_SETS[styleName] || STYLE_SETS.Titboxer;
  const notes = [];
  const sig = signature.filter(k => k !== "Finisher");
  const reserve = signature.includes("Finisher") ? ["Finisher"] : [];
  const cards = sig.slice();
  cards.push(set.reaction);
  let i = 0;
  while (cards.length < DECK_SIZE) cards.push(set.basics[i++ % set.basics.length]);
  for (const c of changes || []) {
    const def = lib[c.key];
    if (!def) { notes.push(`Deck change "${c.op}${c.key}" names no card; ignored.`); continue; }
    if (c.op === "-") {
      const at = cards.lastIndexOf(c.key);
      if (at < 0 || sig.includes(c.key)) { notes.push(`Can't remove ${c.key}: not a basic card in this deck.`); continue; }
      cards.splice(at, 1);
    } else {
      if (def.type === "Reaction" && cards.filter(k => lib[k] && lib[k].type === "Reaction").length >= MAX_REACTIONS) { notes.push(`Only ${MAX_REACTIONS} reaction cards per deck; ${c.key} skipped.`); continue; }
      if (def.type === "Skill" || def.type === "Finisher") { notes.push(`${c.key} is a skill card; buy the skill instead.`); continue; }
      // swap out one copy of the most common basic that isn't this card
      const counts = {}; cards.forEach(k => { if (lib[k] && lib[k].type === "Basic" && k !== c.key) counts[k] = (counts[k] || 0) + 1; });
      const out = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
      if (!out) { notes.push(`No basic card left to swap for ${c.key}.`); continue; }
      cards.splice(cards.lastIndexOf(out), 1, c.key);
    }
  }
  return { cards, reserve, notes };
}

function shuffle(arr, rng) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/** Card-fight state on top of the dice state. */
function newCardState(sides, lib, rng) {
  rng = rng || Math.random;
  const st = newFightState(sides);
  st.v = 2; st.phase = "choose"; st.round = null;
  st.deck = [[], []]; st.hand = [[], []]; st.discard = [[], []]; st.reserve = [[], []]; st.build = [0, 0];
  st.reactionsUsed = [0, 0];
  sides.forEach((side, s) => {
    const ids = side.deck.cards.map((key, i) => ({ id: `${s}-${i}`, key }));
    const shuffled = shuffle(ids, rng);
    st.hand[s] = shuffled.slice(0, HAND_START);
    st.deck[s] = shuffled.slice(HAND_START);
    st.reserve[s] = side.deck.reserve.map(k => ({ id: `${s}-r-${k}`, key: k }));
  });
  return st;
}

function chosenStyle(side) { return side.style || stylesOf(side.build)[0] || { name: "Titboxer", tier: 1 }; }
function styleBonusFor(side, match) { const st = chosenStyle(side); return (STYLES[st.name] || []).includes(match) ? styleValue(st) : 0; }
function skillTier(side, name) { return ((side.build.skills || []).find(k => k.name === name) || {}).tier || 1; }

/** Whether a card in hand (or the reserve Finisher) can be played this roll, and why not. */
function cardPlayable(fight, s, inst) {
  const st = fight.state, side = fight.sides[s], def = fight.cards[inst.key] || {};
  if (def.effect !== "skill") return def.type === "Reaction" ? { ok: false, why: "Played after the dice" } : { ok: true };
  const sk = SKILLS[def.skill] || {};
  if (sk.needs === "combo1" && !["Flick", "Rub", "Tease"].includes(st.prev[s])) return { ok: false, why: "Needs Flick, Rub or Tease on your last roll" };
  if (sk.needs === "rubtease" && !["Rub", "Tease"].includes(st.prev[s])) return { ok: false, why: "Needs Rub or Tease on your last roll" };
  if (sk.needs === "oppzero") {
    if (tierOf(side.build) === "Amateur") return { ok: false, why: "Needs Veteran" };
    if (st.bi[1 - s] > 0) return { ok: false, why: "Only when the opponent is at 0" };
  }
  return { ok: true };
}
/** Cards a corner can play before the dice: her hand plus a legal reserve Finisher. */
function playable(fight, s) {
  const st = fight.state;
  return st.hand[s].map(c => Object.assign({}, c, cardPlayable(fight, s, c)))
    .concat(st.reserve[s].map(c => Object.assign({ reserve: true }, c, cardPlayable(fight, s, c))));
}
function reactionsInHand(fight, s) { return fight.state.hand[s].filter(c => (fight.cards[c.key] || {}).type === "Reaction"); }
/** Academy: Corner Call is a one-use reroll from her corner. It counts as a reaction unless her training partner Bond is 3. */
const CORNER_CALL_ID = "corner-call";
function cornerCallReady(fight, s) {
  const cc = fight.sides[s].cornerCall, st = fight.state;
  const slam = st.round && st.round.dice && st.round.dice[s] && st.round.dice[s].mode === "slam";
  return !!(cc && cc.ready && !slam && !(st.ccUsed && st.ccUsed[s]) && (cc.free || st.reactionsUsed[s] < MAX_REACTIONS));
}
/** Skill card tier effects (academy rule): II goes back into the deck once, III rolls two dice and keeps the higher, IV can't be Countered or Denied. */
function riderTier(fight, s, played) {
  if (!fight.rules || !fight.rules.skillRiders || !played) return 0;
  const def = fight.cards[played.key]; if (!def || def.type !== "Skill") return 0;
  return skillTier(fight.sides[s], def.skill);
}

function rollDice(fight, s, mode, rng) {
  const st = fight.state, out = { mode, extra: [] };
  const explode = (nat) => {
    const dice = [nat]; let base = nat;
    if (nat === 10 && st.dt[s] < 2) {
      st.dt[s]++; const r2 = d(10, rng); dice.push(r2); base += r2;
      if (r2 === 10 && st.tt[s] < 1) { st.tt[s]++; const r3 = d(10, rng); dice.push(r3); base += r3; }
    }
    return { dice, base };
  };
  if (mode === "focus" || mode === "gamble") {
    const a = d(10, rng), b = d(10, rng), keep = mode === "focus" ? Math.max(a, b) : Math.min(a, b);
    out.pair = [a, b]; out.nat = keep; Object.assign(out, explode(keep));
  } else { out.nat = d(10, rng); Object.assign(out, explode(out.nat)); }
  return out;
}

/** Step 1: both corners have chosen. Take the cards out of hand, roll the dice, open the reaction window if anyone can react. */
function beginRoll(fight, picks, rng) {
  rng = rng || Math.random;
  const st = fight.state;
  if (st.done || st.pending || st.phase !== "choose") return { lines: [] };
  const played = [null, null];
  for (const s of [0, 1]) {
    const id = picks[s] && picks[s].card;
    if (!id) continue;
    const pool = playable(fight, s), inst = pool.find(c => c.id === id && c.ok);
    if (!inst) continue;
    played[s] = { id: inst.id, key: inst.key, reserve: !!inst.reserve };
    if (inst.reserve) st.reserve[s] = st.reserve[s].filter(c => c.id !== id);
    else st.hand[s] = st.hand[s].filter(c => c.id !== id);
    st.discard[s].push({ id: inst.id, key: inst.key });
  }
  const dice = [0, 1].map(s => {
    const def = played[s] ? fight.cards[played[s].key] : null;
    if (def && def.effect === "skill" && def.skill === "Slam") { const T = skillTier(fight.sides[s], "Slam"); return { mode: "slam", nat: null, dice: [], base: 4 + T, extra: [] }; }
    if (riderTier(fight, s, played[s]) >= 3) return rollDice(fight, s, "focus", rng);
    return rollDice(fight, s, def && (def.effect === "focus" || def.effect === "gamble") ? def.effect : "plain", rng);
  });
  st.round = { played, dice, mods: [0, 1].map(s => +(picks[s] && picks[s].mod) || 0), react: [null, null], reactLog: [] };
  const canReact = [0, 1].map(s => (reactionsInHand(fight, s).length > 0 && st.reactionsUsed[s] < MAX_REACTIONS) || cornerCallReady(fight, s));
  st.round.canReact = canReact;
  if (canReact[0] || canReact[1]) { st.phase = "react"; return { lines: [], waiting: true }; }
  return finishRoll(fight, rng);
}

/** Step 2 (only when a corner holds a reaction card): answer the dice, or pass. */
function react(fight, s, cardId) {
  const st = fight.state; if (st.phase !== "react" || !st.round.canReact[s] || st.round.react[s]) return false;
  if (cardId === CORNER_CALL_ID) {
    if (!cornerCallReady(fight, s)) return false;
    st.ccUsed = st.ccUsed || [false, false]; st.ccUsed[s] = true;
    if (!fight.sides[s].cornerCall.free) st.reactionsUsed[s]++;
    st.round.react[s] = { id: CORNER_CALL_ID, key: null, cornerCall: true };
  } else if (cardId) {
    const inst = reactionsInHand(fight, s).find(c => c.id === cardId);
    if (!inst) return false;
    st.hand[s] = st.hand[s].filter(c => c.id !== cardId);
    st.discard[s].push({ id: inst.id, key: inst.key });
    st.reactionsUsed[s]++;
    st.round.react[s] = { id: inst.id, key: inst.key };
  } else st.round.react[s] = "pass";
  return true;
}
function reactionsDone(fight) { const r = fight.state.round; return r && [0, 1].every(s => !r.canReact[s] || r.react[s]); }

/** Step 3: apply reactions, then every modifier and the ending rules, then draw. */
function finishRoll(fight, rng) {
  rng = rng || Math.random;
  Object.defineProperty(fight, "_rng", { value: rng, enumerable: false, configurable: true, writable: true });
  const st = fight.state, R0 = st.round, match = fight.matchType;
  st.phase = "choose"; st.exchange += 1;
  const lines = [`Roll ${st.exchange} of ${st.maxRolls} · ${match}`];
  const C = i => fight.sides[i].corner;
  const defOf = p => p ? fight.cards[p.key] : null;
  // reactions on the dice
  const push = [0, 0];
  for (const s of [0, 1]) {
    const r = R0.react[s]; if (!r || r === "pass") continue;
    if (r.cornerCall) {
      if (R0.dice[s].mode === "slam") { lines.push(`${C(s)}'s corner calls for a reroll, but Slam has no die.`); continue; }
      const before = R0.dice[s].base; R0.dice[s] = rollDice(fight, s, R0.dice[s].mode, rng); lines.push(`${C(s)}'s corner calls it: rerolls ${before} → ${R0.dice[s].base}.`); continue;
    }
    const def = fight.cards[r.key];
    if (def.effect === "reroll" && R0.dice[s].mode !== "slam") { const before = R0.dice[s].base; R0.dice[s] = rollDice(fight, s, R0.dice[s].mode, rng); lines.push(`${C(s)} plays ${def.name}: rerolls ${before} → ${R0.dice[s].base}.`); }
    else if (def.effect === "deny" && riderTier(fight, 1 - s, R0.played[1 - s]) >= 4) lines.push(`${C(s)} plays ${def.name}, but ${C(1 - s)}'s tier IV skill can't be denied.`);
    else if (def.effect === "deny" && R0.dice[1 - s].mode !== "slam") { const before = R0.dice[1 - s].base; R0.dice[1 - s] = rollDice(fight, 1 - s, R0.dice[1 - s].mode, rng); lines.push(`${C(s)} plays ${def.name}: ${C(1 - s)} rerolls ${before} → ${R0.dice[1 - s].base}.`); }
    else if (def.effect === "push") { push[s] += +def.value || 0; lines.push(`${C(s)} plays ${def.name}: +${def.value}.`); }
    else lines.push(`${C(s)} plays ${def.name}, which has no effect here.`);
  }
  const zeroBefore = [st.bi[0] <= 0, st.bi[1] <= 0];
  const countered = [0, 1].map(s => {
    const mine = defOf(R0.played[s]), theirs = defOf(R0.played[1 - s]);
    return !!(theirs && theirs.effect === "counter" && mine && mine.type === "Skill" && riderTier(fight, s, R0.played[s]) < 4);
  });
  const R = [0, 1].map(s => computeSide(fight, s, R0, countered[s], push[s]));
  // cross effects: Tease to the opponent, Brace
  for (const s of [0, 1]) {
    if (R[s].oppBonus) { R[1 - s].parts.push(["Tease (from opponent)", R[s].oppBonus]); R[1 - s].total += R[s].oppBonus; }
    if (R[s].brace) { R[1 - s].parts.push([`Opp. ${R[s].braceName}`, -R[s].brace]); R[1 - s].total -= R[s].brace; }
  }
  R.forEach(r => lines.push(fmtCardRoll(fight, r)));
  for (const s of [0, 1]) st.sore[s] = Math.max(0, st.sore[s] - 1);
  for (const s of [0, 1]) if (R[s].giveSore) { st.sore[1 - s] += 1; lines.push(`${C(1 - s)} is now Sore ${ROMAN[Math.min(st.sore[1 - s], 4)]}`); }
  for (const s of [0, 1]) { st.prev[s] = R[s].skill; st.lastTags[s] = R[s].tags; st.build[s] = R[s].nextBuild; }
  st.round = null;

  let out;
  if (zeroBefore[0] && zeroBefore[1]) {
    if (R[0].total === R[1].total) { lines.push("Both at 0: roll-off tied, roll again."); out = endOrContinue(fight, lines); }
    else {
      const w = R[0].total > R[1].total ? 0 : 1;
      lines.push(`Both at 0: ${C(w)} wins the roll-off ${R[w].total} to ${R[1 - w].total}.`);
      if (R[w].skill === "Finisher") out = finisherEnd(fight, R, w, 1 - w, lines, "Finisher (roll-off)");
      else {
        let extra = {};
        if (R[w].total >= 5) { const cr = conditionRoll(fight, 1 - w, R[w].tags, rng); extra = { conditionRoll: cr, loserOutcome: cr.out }; lines.push(condLine(fight, 1 - w, cr)); }
        else lines.push("Winning roll under 5: no condition chance.");
        finish(fight, w, "Roll-off", extra); out = { fight, lines };
      }
    }
  } else if (zeroBefore[0] !== zeroBefore[1]) {
    const down = zeroBefore[0] ? 0 : 1, atk = 1 - down;
    if (R[atk].skill === "Finisher") out = finisherEnd(fight, R, atk, down, lines);
    else if (R[atk].total >= 5) {
      const bko = R[atk].nat !== null && R[atk].nat >= fight.rules.bkoNat;
      lines.push(`${C(down)} is at 0 and ${C(atk)} rolled ${R[atk].total}: ${C(down)} is defeated.`);
      let extra;
      if (bko) { extra = { loserOutcome: "B-KO", bkoByDie: true }; lines.push(`Natural ${R[atk].nat} on the deciding roll: B-KO.`); }
      else { const cr = conditionRoll(fight, down, R[atk].tags, rng); extra = { conditionRoll: cr, loserOutcome: cr.out }; lines.push(condLine(fight, down, cr)); }
      finish(fight, atk, "Ending roll", extra); out = { fight, lines };
    } else {
      applyDamage(fight, R, lines);
      st.pending = { side: down };
      lines.push(`${C(atk)} rolled under 5. ${C(down)} may keep fighting or concede to avoid a condition chance.`);
      out = endOrContinue(fight, lines);
    }
  } else {
    applyDamage(fight, R, lines);
    if (fight.bout === "sparring" && (st.bi[0] <= 0 || st.bi[1] <= 0)) {
      const w = st.bi[0] === st.bi[1] ? null : st.bi[0] > st.bi[1] ? 0 : 1;
      lines.push(w === null ? "Both reach 0: the instructors stop the spar, even." : `${C(1 - w)} reaches 0: the instructors stop the spar.`);
      finish(fight, w, "Sparring stop", { loserOutcome: "" }); out = { fight, lines };
    } else out = endOrContinue(fight, lines);
  }
  if (!st.done) drawCards(fight, lines);
  if (!st.done && fight.rules && fight.rules.skillRiders) {
    st.returned = st.returned || [[], []];
    for (const s of [0, 1]) {
      const p = R0.played[s], T = riderTier(fight, s, p); if (!T) continue;
      if (T >= 2 && !st.returned[s].includes(p.id)) {
        st.returned[s].push(p.id);
        st.discard[s] = st.discard[s].filter(c => c.id !== p.id);
        st.deck[s].splice(Math.floor(rng() * (st.deck[s].length + 1)), 0, { id: p.id, key: p.key });
        lines.push(`${C(s)}'s ${fight.cards[p.key].name} goes back into her deck.`);
      }
    }
  }
  return Object.assign(out, { lines });
}

function drawCards(fight, lines) {
  const st = fight.state;
  for (const s of [0, 1]) {
    if (st.deck[s].length) st.hand[s].push(st.deck[s].shift());
  }
}

/** Modifiers for one corner, using the card she played and the dice already rolled. */
function computeSide(fight, s, round, countered, push) {
  const me = fight.sides[s], op = fight.sides[1 - s], st = fight.state, match = fight.matchType;
  const p = round.played[s], def = p ? fight.cards[p.key] : null, dice = round.dice[s];
  const res = { s, card: def ? def.name : null, cardKey: p ? p.key : null, skill: null, nat: dice.nat, dice: dice.dice, pair: dice.pair, mode: dice.mode, base: dice.base, parts: [], giveSore: 0, oppBonus: 0, brace: 0, nextBuild: 0, countered };
  const tags = new Set([MATCH_TAG[match]]);
  const add = (label, v) => { if (v) res.parts.push([label, v]); };
  const nat = dice.nat;
  // carried Build from last roll
  if (st.build[s]) add("Build", st.build[s]);
  const style = chosenStyle(me);
  add(styleLabel(style), styleBonusFor(me, match));
  if (def && def.effect === "skill" && !countered) {
    const skill = def.skill, T = skillTier(me, skill), L = `${def.name}${def.name === skill ? " " + ROMAN[T] : ""}`;
    res.skill = skill; SKILLS[skill].tags.forEach(t => tags.add(t));
    st.used[s].push(skill);
    if (skill === "Bash") { add(L, 2 + T); res.giveSore = 1; }
    else if (skill === "Busted") {
      if (nat === 1) { st.cc[s] += 30; res.parts.push([`${L}: +30% condition chance to you`, 0]); }
      else if (nat <= 5) add(L, 2 + T); else if (nat <= 9) add(L, 3 + T);
      else { add(L, 4 + T); st.cc[1 - s] += 30; res.parts.push([`${L}: opponent +30% condition chance`, 0]); }
    }
    else if (skill === "Flick") add(L, T);
    else if (skill === "Skewer") { add(L, 1 + T); res.giveSore = 1; }
    else if (skill === "Rub") add(L, nat <= 3 ? T - 1 : nat <= 7 ? 2 + T : 3 + T);
    else if (skill === "Submission") add(L, nat <= 6 ? T - 1 : 4 + T);
    else if (skill === "Slam") { res.giveSore = 1; res.parts.push([`${L}`, 0]); }
    else if (skill === "Finisher") res.parts.push(["Finisher", 0]);
    else if (skill === "Tease") {
      const b = 1 + T;
      if (nat <= 3) res.oppBonus = b; else if (nat <= 6) { res.oppBonus = b; add(L, b); }
      else if (nat <= 9) add(L, b); else add(`${L} (doubled)`, 2 * b);
    }
  } else if (def && def.effect === "skill" && countered) {
    if (def.skill === "Finisher") { res.skill = "Finisher"; res.parts.push(["Finisher", 0]); }
    else { res.parts.push([`${def.name} (countered)`, 0]); st.used[s].push(def.skill); }
  } else if (def) {
    const v = +def.value || 0;
    if (def.effect === "press") { add(def.name, v); tags.add(STYLE_TAG(style.name)); }
    else if (def.effect === "focus") res.parts.push([`${def.name}${dice.pair ? ` (kept ${nat} of ${dice.pair.join(" and ")})` : ""}`, 0]);
    else if (def.effect === "gamble") add(`${def.name}${dice.pair ? ` (kept ${nat} of ${dice.pair.join(" and ")})` : ""}`, v);
    else if (def.effect === "brace") { res.brace = v; res.braceName = def.name; res.parts.push([def.name, 0]); }
    else if (def.effect === "build") { res.nextBuild = v; res.parts.push([`${def.name} (+${v} next roll)`, 0]); }
    else if (def.effect === "counter") {
      const theirs = round.played[1 - s] ? fight.cards[round.played[1 - s].key] : null;
      if (theirs && theirs.type === "Skill") add(`${def.name} (read it)`, v); else add(`${def.name} (missed)`, -1);
    }
  }
  // traits: always on
  const traits = me.loadout.traits || [], opTraits = op.loadout.traits || [];
  const bump = name => { if (!st.traitTouched[s].includes(name)) { st.traitTouched[s].push(name); if (name === "Bulging" || name === "Stiff Tips") st.cc[s] += 20; } };
  if (traits.includes("Naturally Firm") && tags.has("Batter") && !st.denseUsed[s]) { add("Naturally Firm", 2); st.denseUsed[s] = true; }
  if (traits.includes("Bulging") && tags.has("Squeeze")) { add("Bulging", 1); bump("Bulging"); }
  if (traits.includes("Stiff Tips") && tags.has("Fence")) { add("Stiff Tips", 1); bump("Stiff Tips"); }
  if (traits.includes("Thirsty") && tags.has("Erotic")) add("Thirsty", 1);
  if (traits.includes("Massive") && (me.build.size || 3) - (op.build.size || 3) >= 2) add("Massive", 1);
  for (const t of opTraits) {
    if ((t === "Naturally Firm" || t === "Supple") && tags.has("Batter")) add(`Opp. ${t}`, -1);
    if (t === "Tough Tits" && tags.has("Squeeze")) add("Opp. Tough Tits", -1);
    if (t === "Thick Nipples" && tags.has("Fence")) add("Opp. Thick Nipples", -1);
    if (t === "Pain Slut" && tags.has("Erotic")) add("Opp. Pain Slut", -1);
  }
  let ling = null;
  if (st.sore[s] > 0) ling = [`Sore ${ROMAN[Math.min(st.sore[s], 4)] || st.sore[s]}`, st.sore[s]];
  for (const c of me.build.conditions || []) {
    const name = c.name || c;
    if (COND_TAG[name] && tags.has(COND_TAG[name]) && (!ling || COND_PENALTY > ling[1])) ling = [name, COND_PENALTY];
  }
  if (ling) add(ling[0], -ling[1]);
  if (push) add("Push", push);
  add("Writer's modifier", round.mods[s]);
  res.tags = [...tags];
  res.total = res.base + res.parts.reduce((a, p) => a + (typeof p[1] === "number" ? p[1] : 0), 0);
  return res;
}

function fmtCardRoll(fight, r) {
  const side = fight.sides[r.s];
  const card = r.card ? `[${r.card}] ` : "[no card] ";
  const head = r.mode === "slam" ? `counts as ${r.base}` : r.dice.length > 1 ? `d10 ${r.dice.join("+")}${r.dice.length === 2 ? " (Double Tap)" : " (Triple Tap)"}` : `d10 ${r.nat}`;
  const mods = r.parts.map(p => p[1] ? `${p[1] > 0 ? "+" : "−"} ${p[0]} ${Math.abs(p[1])}` : `· ${p[0]}`).join(" ");
  return `${side.corner}: ${card}${head} ${mods} = ${r.total}`.replace(/\s+/g, " ");
}

if (typeof module !== "undefined") module.exports = { CORNER_CALL_ID, cornerCallReady, riderTier, DEFAULT_CARDS, STYLE_SETS, DECK_SIZE, HAND_START, MAX_REACTIONS, SIGNATURE_CAP, cardLibrary, buildDeck, newCardState, playable, reactionsInHand, beginRoll, react, reactionsDone, finishRoll, cardPlayable, chosenStyle };
