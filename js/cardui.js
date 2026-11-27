// ===== Card fights: setup and fight screens. Rules live in cards.js; app.js calls in here for fights with v === 2. =====

const CARD_TYPE_LABEL = { Basic: "Basic", Skill: "Skill", Finisher: "Finisher", Reaction: "Reaction" };

/** What a fighter brings into a card fight, before anyone changes it. */
function defaultCardLoad(f, match) {
  const tier = tierOf(f), cap = SIGNATURE_CAP[tier], nTr = TIER_LIMITS[tier][1];
  const style = bestStyle(f, match) || stylesOf(f)[0] || { name: "Titboxer", tier: 1 };
  const sig = f.skills.map(k => k.name).filter(n => n !== "Finisher" || tier !== "Amateur").sort((a, b) => (b === "Finisher") - (a === "Finisher")).slice(0, cap);
  return { style: style.name, sig, traits: f.traits.map(t => t.name).slice(0, nTr), cc: 0 };
}
/** Fill in a side's chosen style, loadout and deck from a card load. */
function cardSide(side, load, lib, changes) {
  const st = stylesOf(side.build).find(x => x.name === load.style) || stylesOf(side.build)[0] || { name: "Titboxer", tier: 1 };
  side.style = clone(st);
  side.loadout = { skills: [st.name, ...load.sig], traits: load.traits.slice() };
  side.deck = buildDeck(lib, st.name, load.sig, changes || side.build.deckChanges || []);
  side.cornerCall = load.cc ? { ready: true, free: load.cc === 2 } : null;
  return side;
}
function deckSummary(lib, cards) {
  const n = {}; cards.forEach(k => n[k] = (n[k] || 0) + 1);
  const order = { Skill: 0, Reaction: 1, Basic: 2 };
  return Object.keys(n).sort((a, b) => (order[(lib[a] || {}).type] ?? 3) - (order[(lib[b] || {}).type] ?? 3) || a.localeCompare(b))
    .map(k => `${(lib[k] || {}).name || k}${n[k] > 1 ? " ×" + n[k] : ""}`).join(", ");
}

/** The setup box for one corner of a card fight. L = {style, sig, traits}. */
function cardLoadBox(f, L, match) {
  const tier = tierOf(f), cap = SIGNATURE_CAP[tier], nTr = TIER_LIMITS[tier][1];
  const toggle = (list, name, max) => { const i = list.indexOf(name); if (i >= 0) list.splice(i, 1); else if (list.length < max) list.push(name); render(); };
  const lib = app.cardLib, deck = buildDeck(lib, L.style, L.sig, f.deckChanges || []);
  const styles = stylesOf(f);
  return h("div", { class: "stack", style: "gap:8px" },
    h("div", { class: "corner-head" }, artEl(f, "sm", "fight"), h("div", { class: "label" }, `${tier}: one style, up to ${cap} skill card${cap > 1 ? "s" : ""} and ${nTr} trait${nTr > 1 ? "s" : ""}. Traits are always on.`)),
    h("div", { class: "label" }, "Style for this fight"),
    h("div", { class: "opt-grid" }, styles.map(st => {
      const covers = (STYLES[st.name] || []).includes(match);
      return h("button", { class: "opt", "aria-pressed": String(L.style === st.name), title: `Covers ${(STYLES[st.name] || []).join(", ")}`, onclick: () => { L.style = st.name; render(); } },
        `${styleLabel(st)} · ${covers ? "+" + styleValue(st) + " here" : "no bonus here"}`);
    })),
    f.skills.length ? [h("div", { class: "label" }, "Skill cards"), h("div", { class: "checks" }, f.skills.map(k => {
      const n = k.name, on = L.sig.includes(n), locked = n === "Finisher" && tier === "Amateur";
      return h("label", { class: "check", title: locked ? "Finisher needs Veteran (16 lifetime XP)" : "" },
        h("input", { type: "checkbox", checked: on, disabled: locked || (!on && L.sig.length >= cap), onchange: () => toggle(L.sig, n, cap) }),
        n === "Finisher" ? `Finisher (reserve)${locked ? ", needs Veteran" : ""}` : `${n} ${ROMAN[k.tier || 1]}`);
    }))] : null,
    f.traits.length ? [h("div", { class: "label" }, "Traits"), h("div", { class: "checks" }, f.traits.map(t => {
      const on = L.traits.includes(t.name);
      return h("label", { class: "check" }, h("input", { type: "checkbox", checked: on, disabled: !on && L.traits.length >= nTr, onchange: () => toggle(L.traits, t.name, nTr) }), `${t.name}${t.name === "Conditioning" ? " " + ROMAN[t.tier] : ""}`);
    }))] : null,
    h("div", { class: "label" }, "Corner Call"),
    h("div", { class: "opt-grid" }, [[0, "None"], [1, "Partner Bond 2: counts as a reaction"], [2, "Partner Bond 3: free"]].map(([v, t]) =>
      h("button", { class: "opt", "aria-pressed": String((L.cc || 0) === v), title: "A one-use reroll of her own die after the dice, from her training partner in her corner", onclick: () => { L.cc = v; render(); } }, t))),
    h("div", { class: "deck-preview" }, h("span", { class: "label" }, `Deck · ${deck.cards.length} cards`), h("div", {}, deckSummary(lib, deck.cards)),
      deck.reserve.length ? h("div", { class: "muted" }, "In reserve: Finisher") : null,
      deck.notes.map(n => h("div", { class: "warn-note" }, n))),
    f.conditions.length ? h("div", { class: "chips" }, f.conditions.map(c => h("span", { class: "chip warn" }, c.name)), h("span", { class: "muted", style: "font-size:12px" }, "Conditions always come along.")) : null);
}

function startCardFight() {
  const S = app.setup, fr = fighterById(S.red), fb = fighterById(S.blue); if (!fr || !fb) return;
  const snap = f => ({ name: f.name, stable: f.stable, style: f.style, styleTier: f.styleTier, styles: clone(stylesOf(f)), preferredMatch: f.preferredMatch || "", traits: clone(f.traits), skills: clone(f.skills), size: f.size,
    conditions: clone(f.conditions), integrity: Math.min(f.integrity, maxIntegrity(f)), maxIntegrity: maxIntegrity(f), lifetimeXp: f.lifetimeXp, art: f.art, fightArt: f.fightArt, zeroArt: f.zeroArt, bkoArt: f.bkoArt, row: f.row, deckChanges: clone(f.deckChanges || []) });
  const lib = clone(app.cardLib);
  const sides = [cardSide({ corner: "Red", build: snap(fr) }, S.cload.red, lib), cardSide({ corner: "Blue", build: snap(fb) }, S.cload.blue, lib)];
  const r = rulesFor(S.phase);
  const fight = { id: "f" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), v: 2, createdAt: Date.now(), status: "live", matchType: S.match, kind: S.kind, bout: S.bout || "ladder", phase: "regular",
    hands: S.where === "online" ? "online" : (S.hands || "open"), season: app.settings.season || "",
    rules: { baseCondition: +app.settings.baseCondition || 10, bkoNat: r.bkoNat, bkoCond: r.bkoCond, skillRiders: true }, cards: lib, sides, state: newCardState(sides, lib), log: [], result: null,
    picks: [0, 1].map(() => ({ card: null, mod: 0, ready: false })) };
  if (S.where === "online") {
    Online.busy = true; render();
    Online.create(fight).catch(e => toast(friendlyFirebaseError(e))).finally(() => { Online.busy = false; render(); });
    return;
  }
  app.fights.push(fight); app.currentId = fight.id; ls.set("current", fight.id); app.setup = null; app.peek = null; saveFights(); render();
}

// ----- who can see what -----
function handVisible(f, s) {
  if (f.status === "done") return false;
  if (f.online) return Online.corner(f) === s;
  if (f.hands === "hidden") return !!(app.peek && app.peek.id === f.id && app.peek.s === s);
  return true;
}
function setPeek(f, s) { app.peek = s === null ? null : { id: f.id, s }; render(); }

// ----- fight screen -----
function renderCardFight(f) {
  if (f.online && f.status === "waiting") return renderWaiting(f);
  const st = f.state, done = f.status === "done";
  return h("div", { class: "card" },
    h("div", { class: "fight-head" },
      h("div", { class: "stack", style: "gap:6px" },
        h("h2", {}, `${f.sides[0].build.name} vs ${f.sides[1].build.name}`),
        h("div", { class: "fight-meta" }, h("span", { class: "chip" }, f.matchType), h("span", { class: "chip" }, KIND_LABEL[f.kind]),
          h("span", { class: "chip num" }, `Roll ${st.exchange} / ${st.maxRolls}`),
          h("span", { class: "chip" }, f.online || f.hands === "hidden" ? "Hidden hands" : "Open hands"),
          f.online ? h("span", { class: "chip online" }, `Online · ${f.code}`) : null)),
      f.online ? renderSeat(f) : null),
    h("div", { class: "corners" }, [0, 1].map(s => renderCardCorner(f, s))),
    renderCardActionBar(f), done ? renderResultBox(f) : null, renderLog(f),
    fightFooter(f, done));
}

function cardName(f, s, key) {
  const def = f.cards[key] || { name: key };
  if (def.effect === "skill" && def.skill !== "Finisher" && def.name === def.skill) return `${def.name} ${ROMAN[skillTier(f.sides[s], def.skill)]}`;
  return def.name;
}
function cardTile(f, s, inst, o) {
  const def = f.cards[inst.key] || { name: inst.key, type: "Basic", text: "" };
  const art = def.art ? artUrl(def.art) : null;
  return h("button", { class: "ctile t-" + String(def.type || "Basic").toLowerCase(), "aria-pressed": o.pressed === undefined ? false : String(!!o.pressed), disabled: !!o.disabled,
    title: o.why || def.text || "", onclick: o.onclick || null },
    art ? h("img", { class: "ct-art", src: art, alt: "", loading: "lazy" }) : null,
    h("span", { class: "ct-type" }, inst.reserve ? "Reserve" : CARD_TYPE_LABEL[def.type] || def.type),
    h("span", { class: "ct-name" }, cardName(f, s, inst.key)),
    h("span", { class: "ct-text" }, o.why || def.text || ""),
    tierNote(f, s, def) ? h("span", { class: "ct-tier" }, tierNote(f, s, def)) : null);
}

const TIER_NOTE = { 2: "Tier II: goes back into the deck once.", 3: "Tier III: also rolls two dice, keeps the higher.", 4: "Tier IV: also can't be Countered or Denied." };
function tierNote(f, s, def) {
  if (!f.rules || !f.rules.skillRiders || def.type !== "Skill") return "";
  const T = skillTier(f.sides[s], def.skill);
  return [2, 3, 4].filter(t => t <= T).map(t => TIER_NOTE[t]).join(" ");
}
function renderCardCorner(f, s) {
  const side = f.sides[s], b = side.build, st = f.state, live = f.status !== "done";
  const style = chosenStyle(side), bonus = styleBonusFor(side, f.matchType);
  return h("div", { class: "corner " + (s === 0 ? "red" : "blue") },
    h("div", { class: "corner-head" }, artEl(b, "fight", cornerArtState(f, s)),
      h("div", { class: "corner-name" }, h("span", { class: "tag" }, side.corner), h("span", { class: "who" }, b.name), b.stable ? h("span", { class: "muted" }, b.stable) : null)),
    meter(st.bi[s], st.max[s]),
    h("div", { class: "chips" },
      h("span", { class: "chip" }, `${styleLabel(style)} · ${bonus ? "+" + bonus + " every roll" : "no bonus in this match"}`),
      side.loadout.traits.map(t => h("span", { class: "chip", title: (TRAITS[t] || {}).text || "" }, t)),
      st.sore[s] ? h("span", { class: "chip bad" }, `Sore ${ROMAN[Math.min(st.sore[s], 4)]}`) : null,
      st.build[s] ? h("span", { class: "chip gold" }, `Build +${st.build[s]} next roll`) : null,
      condNames(b.conditions).map(c => h("span", { class: "chip warn", title: c === "Humiliated" ? "−5 only in an unavoidable rematch; use the writer's modifier" : "−2 on matching rolls" }, c)),
      h("span", { class: "chip num" }, `Double Taps ${2 - st.dt[s]}`), h("span", { class: "chip num" }, `Triple ${st.tt[s] ? "used" : "ready"}`)),
    h("div", { class: "pile-row num" },
      h("span", {}, `Hand ${st.hand[s].length}`), h("span", {}, `Deck ${st.deck[s].length}`), h("span", {}, `Played ${st.discard[s].length}`),
      h("span", {}, `Reactions ${st.reactionsUsed[s]}/${MAX_REACTIONS}`), st.reserve[s].length ? h("span", { class: "gold-text" }, "Finisher in reserve") : null,
      side.cornerCall ? h("span", { class: (st.ccUsed && st.ccUsed[s]) ? "" : "gold-text" }, (st.ccUsed && st.ccUsed[s]) ? "Corner Call used" : "Corner Call ready") : null),
    live && !st.pending ? renderHandPanel(f, s) : null);
}

/** The private part of a corner: her hand and her choice for the roll (or her reaction). */
function renderHandPanel(f, s) {
  const st = f.state, side = f.sides[s], vis = handVisible(f, s), p = pickFor(f, s);
  const mine = f.online ? Online.corner(f) === s : true;
  const hidden = f.online || f.hands === "hidden";
  // reaction window
  if (st.phase === "react") {
    const r = st.round, waiting = r.canReact[s] && !r.react[s];
    if (!r.canReact[s]) return h("div", { class: "pick" }, h("div", { class: "status-line" }, "No reaction this roll."));
    if (!waiting) return h("div", { class: "pick" }, h("div", { class: "status-line locked" }, r.react[s] === "pass" ? `${side.corner} passed.` : `${side.corner} answered.`));
    if (!vis) {
      if (!mine) return h("div", { class: "pick" }, h("div", { class: "status-line" }, `${side.corner} is deciding whether to react.`));
      return h("div", { class: "pick" }, h("div", { class: "status-line" }, `${side.corner} can react.`), h("div", {}, h("button", { class: "btn small primary", onclick: () => setPeek(f, s) }, `Show ${side.corner}'s reactions`)));
    }
    const busy = f.online && Online.busy;
    return h("div", { class: "pick" },
      h("div", { class: "label" }, "React to the dice, or pass"),
      h("div", { class: "hand" }, reactionsInHand(f, s).filter(() => st.reactionsUsed[s] < MAX_REACTIONS).map(c => cardTile(f, s, c, { onclick: busy ? null : () => cardReact(f, s, c.id), disabled: busy })),
        cornerCallReady(f, s) ? h("button", { class: "ctile t-reaction", disabled: busy, onclick: busy ? null : () => cardReact(f, s, CORNER_CALL_ID) },
          h("span", { class: "ct-type" }, "Corner"), h("span", { class: "ct-name" }, "Corner Call"), h("span", { class: "ct-text" }, side.cornerCall.free ? "Reroll your die. Doesn't use a reaction." : "Reroll your die. Uses one of your 2 reactions.")) : null),
      h("div", { class: "row" }, h("button", { class: "btn small", disabled: busy, onclick: () => cardReact(f, s, null) }, "Pass")));
  }
  // choosing
  if (!vis) {
    if (!mine) return h("div", { class: "pick" }, h("div", { class: "status-line" + (p.ready ? " locked" : "") }, p.ready ? `${side.corner} is locked in.` : `${side.corner} is choosing.`));
    return h("div", { class: "pick" },
      h("div", { class: "card-backs", "aria-label": `${st.hand[s].length} cards in hand` }, st.hand[s].map(() => h("span", { class: "cback" }))),
      p.ready ? h("div", { class: "row" }, h("span", { class: "status-line locked" }, `${side.corner} is locked in.`), h("button", { class: "btn small", onclick: () => { setPick(f, s, { ready: false }); setPeek(f, s); } }, "Change"))
        : h("div", {}, h("button", { class: "btn small primary", onclick: () => setPeek(f, s) }, `Show ${side.corner}'s hand`)));
  }
  const locked = hidden && !!p.ready;
  const pool = playable(f, s);
  const chosen = pool.find(c => c.id === p.card && c.ok);
  return h("div", { class: "pick" },
    h("div", { class: "label" }, `Roll ${st.exchange + 1}: play a card`),
    h("div", { class: "hand" },
      pool.map(c => cardTile(f, s, c, { pressed: p.card === c.id, disabled: locked || !c.ok, why: c.ok ? null : c.why, onclick: () => setPick(f, s, { card: p.card === c.id ? null : c.id }) })),
      h("button", { class: "ctile t-none", "aria-pressed": String(!chosen), disabled: locked, onclick: () => setPick(f, s, { card: null }) },
        h("span", { class: "ct-type" }, "Pass"), h("span", { class: "ct-name" }, "No card"), h("span", { class: "ct-text" }, "Keep your hand. Style, traits and conditions still apply."))),
    h("div", { class: "row" }, h("span", { class: "label" }, "Writer's modifier"),
      h("div", { class: "stepper" },
        h("button", { "aria-label": "Lower modifier", disabled: locked, onclick: () => setPick(f, s, { mod: (+p.mod || 0) - 1 }) }, "−"),
        h("output", {}, (p.mod > 0 ? "+" : "") + (p.mod || 0)),
        h("button", { "aria-label": "Raise modifier", disabled: locked, onclick: () => setPick(f, s, { mod: (+p.mod || 0) + 1 }) }, "+")),
      hidden ? (locked ? h("button", { class: "btn small", onclick: () => setPick(f, s, { ready: false }) }, "Change")
        : h("button", { class: "btn small primary", onclick: () => { setPick(f, s, { ready: true }); if (!f.online) setPeek(f, null); } }, f.online ? "Lock in" : "Lock in and hide")) : null),
    leftInDeck(f, s),
    locked ? h("div", { class: "status-line locked" }, "Locked in. Waiting for the roll.") : null);
}
function leftInDeck(f, s) {
  const st = f.state; if (!st.deck[s].length) return h("div", { class: "muted", style: "font-size:13px" }, "Deck empty: no more draws.");
  return h("details", { class: "deck-left" }, h("summary", {}, `Left in deck (${st.deck[s].length})`), h("div", {}, deckSummary(f.cards, st.deck[s].map(c => c.key))));
}

function diceText(f, s) {
  const r = f.state.round, d = r.dice[s], p = r.played[s];
  const card = p ? cardName(f, s, p.key) : "no card";
  if (d.mode === "slam") return `${f.sides[s].corner} [${card}]: counts as ${d.base}`;
  const pair = d.pair ? ` (kept ${d.nat} of ${d.pair.join(" and ")})` : "";
  return `${f.sides[s].corner} [${card}]: d10 ${d.dice.join("+")}${pair}`;
}
function renderCardActionBar(f) {
  const st = f.state; if (f.status === "done") return null;
  if (st.pending) return renderActionBar(f);
  const busy = f.online && Online.busy;
  if (st.phase === "react") {
    const r = st.round, left = [0, 1].filter(s => r.canReact[s] && !r.react[s]).map(s => f.sides[s].corner);
    return h("div", { class: "action-bar react-bar" },
      h("div", { class: "stack", style: "gap:2px" }, h("strong", {}, `Roll ${st.exchange + 1}: cards revealed`), [0, 1].map(s => h("span", { class: "num " + (s ? "b-text" : "r-text") }, diceText(f, s)))),
      h("span", { class: "muted" }, left.length ? `Waiting on ${left.join(" and ")} to react or pass.` : "Resolving…"));
  }
  const p0 = pickFor(f, 0), p1 = pickFor(f, 1);
  if (f.online || f.hands === "hidden") {
    const both = p0.ready && p1.ready, seat = f.online ? Online.corner(f) : 0;
    return h("div", { class: "action-bar" },
      h("button", { class: "btn gold roll-btn", disabled: !both || seat === null || busy, onclick: () => cardRoll(f) }, `Roll ${st.exchange + 1}`),
      h("span", { class: "muted" }, both ? (f.online ? "Both corners are locked in. Either of you can roll." : "Both corners are locked in.") : `Waiting on ${[!p0.ready ? "Red" : null, !p1.ready ? "Blue" : null].filter(Boolean).join(" and ")} to lock in.`));
  }
  return h("div", { class: "action-bar" }, h("button", { class: "btn gold roll-btn", onclick: () => cardRoll(f) }, `Roll ${st.exchange + 1}`),
    h("span", { class: "muted" }, "Plays both corners' cards and rolls."));
}

function logRoll(f, lines) {
  if (lines && lines.length) f.log.push({ n: f.state.exchange, lines });
  if (f.status === "done") { f.finishedAt = f.finishedAt || Date.now(); onFightDone(f); }
}
function cardRoll(f) {
  if (f.online) return Online.cardRoll(f);
  const r = beginRoll(f, f.picks.map(p => ({ card: p.card, mod: p.mod })));
  f.picks.forEach(p => { p.card = null; p.mod = 0; p.ready = false; });
  app.peek = null;
  if (!r.waiting) logRoll(f, r.lines);
  saveFights(); render();
}
function cardReact(f, s, id) {
  if (f.online) return Online.cardReact(f, s, id);
  if (!react(f, s, id)) return;
  if (reactionsDone(f)) logRoll(f, finishRoll(f).lines);
  app.peek = null; saveFights(); render();
}

/** Rules-tab section for card fights. */
function cardRulesCards(card) {
  const lib = app.cardLib;
  const row = k => h("tr", {}, h("td", {}, lib[k].name), h("td", {}, lib[k].type), h("td", {}, lib[k].text || ""));
  return [
    card("Card fights", h("ul", {},
      h("li", {}, `Each fighter brings a ${DECK_SIZE}-card deck: her skill cards, her style's reaction card, and her style's basic cards to fill the rest. She starts with ${HAND_START} cards and draws 1 after every roll. No reshuffle: once the deck is empty, she plays out her hand.`),
      h("li", {}, `Skill cards per fight: Amateur ${SIGNATURE_CAP.Amateur}, Veteran ${SIGNATURE_CAP.Veteran}, Warmaid ${SIGNATURE_CAP.Warmaid}. She also picks one of her styles for the fight; its bonus applies when it covers the match type. Traits are always on.`),
      h("li", {}, "Every roll, both corners play one card face down, or pass. Cards are revealed, then the dice are rolled. A corner holding a reaction card can then answer the dice, at most twice per fight. Whether a corner holds a reaction is visible to both players, because the desk waits for her."),
      h("li", {}, "Finisher sits in reserve, outside the deck, and is playable once the opponent is at 0."),
      h("li", {}, "Deck Changes on the roster swap cards in: +Reroll swaps one copy of her most common basic for a Reroll. At most 2 reactions per deck. Removing basics thins the deck and tested worse, so it isn't recommended."))),
    card("Academy rules", h("ul", {},
      h("li", {}, "Skill card tiers: at II the card goes back into her deck once after she plays it, so she can use that skill twice. At III it also rolls two dice and keeps the higher. At IV it also can't be Countered or Denied. Tested: one skill at II takes an even bout from about 47% to 58%."),
      h("li", {}, "Corner Call: a one-use reroll of her own die after the dice. It counts as one of her 2 reactions unless her training partner Bond is 3. Choose it per corner when setting up the bout."),
      h("li", {}, "Sparring stops as soon as either fighter reaches 0: no ending roll, condition or B-KO. Sparring and summer bouts aren't recorded."),
      h("li", {}, "Champion style: earned at a year's capstone for the following year and lost on any loss. Add Champion to her Style cell while she holds it."))),
    card("Basic cards", h("div", { class: "tbl-wrap" }, h("table", { class: "ref" }, h("tr", {}, h("th", {}, "Card"), h("th", {}, "Type"), h("th", {}, "Effect")),
      Object.keys(lib).filter(k => lib[k].type === "Basic" || lib[k].type === "Reaction").map(row)))),
    card("Style decks", h("div", { class: "tbl-wrap" }, h("table", { class: "ref" }, h("tr", {}, h("th", {}, "Style"), h("th", {}, "Basics"), h("th", {}, "Reaction")),
      Object.entries(STYLE_SETS).map(([k, v]) => h("tr", {}, h("td", {}, k), h("td", {}, v.basics.map(x => (lib[x] || {}).name || x).join(", ")), h("td", {}, (lib[v.reaction] || {}).name || v.reaction))))))
  ];
}
