# Ladies of Quality Finishing Academy: bout desk

The bout table for the Ladies of Quality Finishing Academy campaign. The DM and the player pick two trainees and play the bout with cards and dice: each roll, both corners play a card from their deck, the desk rolls, applies every modifier and keeps a log. The character sheets come from your Google Sheet, and nothing writes back to the sheet: the DM updates it by hand.

This is a separate setup from Ringside Desk and Card Desk. Give it its own GitHub repository, its own Google Sheet and its own Firebase project, so it never shares bouts, records, art or settings with the leagues. All three sites can sit on the same GitHub account; they keep their saved data apart in the browser.

It runs Card Desk's fight rules plus the academy rules from the campaign doc:
- **Bout types:** Ladder bout, Capstone and Challenge are recorded. Sparring (stops at 0: no ending roll, condition or B-KO) and Summer bouts (nothing carries over) aren't.
- **Difficulty for her:** Easier, Normal or Harder sets the XP shown on the result.
- **Skill card tiers:** at II a skill card goes back into her deck once, at III it also rolls two dice and keeps the higher, and at IV it also can't be Countered or Denied.
- **Corner Call:** a one-use reroll of her own die, chosen per corner when you set up the bout. It counts as a reaction unless her training partner Bond is 3.
- **Champion style:** put Champion in her Style cell while she holds it.

With the optional Firebase setup, the player and DM can run bouts online from two devices, recorded bouts go into the academy record on the **Record** tab, and new characters can be submitted with art for the DM to approve.

## What's in this folder

| File | What it is |
|---|---|
| `index.html` | The fight desk |
| `builder.html` | The new fighter guide: walks a player through building a fighter, gives them a roster row, and (with Firebase) submits her and her art to you |
| `admin.html` | Your page: approve or reject submitted fighters and art, reject bad season reports, manage the art library |
| `config.js` | The one file you edit: your sheet links and default settings |
| `js/engine.js` | The fight rules |
| `js/cards.js` | The card rules: decks, hands, reactions |
| `js/cardui.js` | The card fight screens |
| `js/sheet.js` | Reads the roster, settings and cards from the sheet |
| `js/app.js` | The interface |
| `js/online.js` | Online fights between two devices |
| `js/season.js` | The academy record and art from the database |
| `js/submit.js`, `js/admin.js` | Fighter submissions and the admin page |
| `firestore.rules` | Security rules to paste into Firebase for online fights |
| `css/style.css` | Styles |
| `art/` | Character art (see below) |
| `roster.csv` | The current roster. The site uses it until you paste in your sheet link |
| `lqfa-sheet-template.xlsx` | Roster, Settings, Cards, Results and Lists tabs to import into Google Sheets |

## 1. Set up the sheet

1. In Google Sheets, create a new spreadsheet for this league (or make a copy of your Ringside Desk sheet with **File > Make a copy** and change it there), then choose **File > Import > Upload**, pick `lqfa-sheet-template.xlsx`, and choose **Insert new sheet(s)**. You get five tabs: Roster, Settings, Cards, Results and Lists.
2. Keep the Roster tab's header row exactly as it is. Column order doesn't matter, but the names do.
3. If you have per-fighter tabs, they can update from the Roster tab with formulas.

### Roster columns

| Column | What goes in it | Example |
|---|---|---|
| Name | Fighter's name. Required | `#7` |
| Stable | Team name. Blank shows as Unassigned | `House 2` |
| Size | Size band 1–5, used by Massive: 1 = 700–1,099 cc, 2 = 1,100–1,524, 3 = 1,525–1,974, 4 = 1,975–2,399, 5 = 2,400–2,800 | `3` |
| Style | Every style she owns, each with its tier, separated by semicolons. In a fight she gets the bonus from her best style for that match type | `Titboxer III; Titfighter I; Amazon I` |
| Style Tier | Only needed when Style holds a single style with no tier written | `II` |
| Preferred Match | The match type she picks when she sets it, from those her styles cover. Also decides which condition she takes when she loses. Blank uses her first style's match | `Titfight` |
| Traits | Separate with semicolons. Add a tier only where it matters | `Conditioning II; Massive` |
| Skills | Separate with semicolons, each with its tier. Finisher has no tier | `Bash II; Slam I; Finisher` |
| Integrity | Current integrity | `54` |
| Conditions | Name and recoveries left, separated by semicolons | `Busted (6)` |
| B-KO | `Y` while B-KO'd | `Y` |
| XP | XP to spend | `3` |
| Lifetime XP | Total XP earned. Sets Amateur, Veteran or Warmaid | `19` |
| Wins, Losses | Record | `4`, `2` |
| Last Result | `W` or `L`. Sets the recovery amount | `W` |
| Art | Roster photo: a file name in `art/`, or a full image link | `n07.jpg` |
| Fight Art | Shown in her corner during a fight. Blank uses Art | `n07-fight.jpg` |
| Zero Art | Shown in her corner once she's at 0 integrity. Blank uses Fight Art | `n07-zero.jpg` |
| B-KO Art | Shown in her corner when she's B-KO'd, and on her roster card while B-KO is `Y`. Blank uses Zero Art | `n07-bko.jpg` |
| Notes | Anything else. Shown on the card | |
| Deck Changes | Optional. Cards swapped into her deck, separated by semicolons. `+Reroll` swaps one of her most common basic cards for a Reroll. At most 2 reaction cards per deck | `+Reroll; +Focus` |

If a cell can't be read, such as a misspelled skill, the fighter still loads and her card on the Roster tab says which cell to fix.

### Settings tab

| Setting | Value |
|---|---|
| Phase | `Regular` or `Playoff`. Switch to Playoff at fight 22 of a 28-fight season |
| Base condition chance | `10` |
| Recovery win | `25` |
| Recovery loss | `15` |
| League name | Shown in the browser tab |
| Season | The semester's name, such as `Year 1, Semester 2`. Recorded bouts are filed under it, so changing it starts a fresh semester on the Record tab |

## 2. Publish the tabs

1. **File > Share > Publish to web.**
2. Choose the **Roster** tab and **Comma-separated values (.csv)**, then **Publish**. Copy the link.
3. Do the same for the **Settings** tab.
4. Open `config.js` and paste the links:

```js
rosterCsvUrl: "https://docs.google.com/spreadsheets/d/e/…/pub?gid=0&single=true&output=csv",
settingsCsvUrl: "https://docs.google.com/spreadsheets/d/e/…/pub?gid=123&single=true&output=csv",
```

Optionally, publish the **Cards** tab the same way and paste its link into `cardsCsvUrl` (see "The Cards tab" below).

Anyone with a published link can read that tab, so publish only Roster, Settings and Cards. Google can take up to about five minutes to refresh a published tab after you edit it. Use **Reload sheet** on the Roster tab to pick up changes.

## 3. Put it on GitHub Pages

1. Create a new repository on GitHub, for example `lqfa`. Don't reuse the Ringside Desk or Card Desk repository.
2. Upload everything in this folder: **Add file > Upload files**, then drag the files and folders in.
3. Go to **Settings > Pages**, set **Source** to **Deploy from a branch**, choose `main` and `/ (root)`, then **Save**.
4. The site appears at `https://<your-username>.github.io/lqfa/` within a minute or two.

To change settings later, edit `config.js` on GitHub (the pencil icon) and commit. The site updates on its own.

## 4. Add character art

Each fighter can have four pictures, one per column:

| Column | When it shows |
|---|---|
| Art | Her roster card |
| Fight Art | Her corner during a fight |
| Zero Art | Her corner once she's at 0 integrity |
| B-KO Art | Her corner when a fight ends in her B-KO, and her roster card while she's B-KO'd |

Put the image files in `art/` and type each file name in its column, or paste a full `https://` link, or use `db:` and an art name for pictures in the Firebase art library (see "Fighter submissions and art" below). A naming pattern like `n07.jpg`, `n07-fight.jpg`, `n07-zero.jpg` and `n07-bko.jpg` keeps them easy to manage. A blank cell, or a file that won't load, falls back to the next picture in the chain (B-KO → Zero → Fight → Art), and a fighter with no art shows her name instead.

Fight pictures are shown as a 3:4 portrait, so around 600×800 works well for all four. JPG, PNG and WebP all work.

Check GitHub's acceptable-use policies for what art can be hosted on GitHub Pages before you upload. If they don't fit, use the Firebase art library or host the images elsewhere and put full links in the art columns. Firebase has its own acceptable-use terms too, so check those before storing art there.

## Card fights

**Setting up a corner.** For each fighter, choose:
- **Style**: one of her styles. Its bonus applies when it covers the match type, and it decides her basic cards and reaction card.
- **Skill cards**: Amateur 2, Veteran 4, Warmaid 6. Finisher counts toward that number but sits in reserve instead of the deck.
- **Traits**: up to her tier's limit. Traits are always on in card fights.

The deck preview under each corner shows her 12 cards and any note about her Deck Changes.

**Hands.** On one device, choose **Open** (both hands on screen, for a solo test or a writer running both corners) or **Hidden** (each player clicks **Show hand**, picks, then **Lock in and hide** before passing the device). Online fights are always hidden: each player sees only her own hand.

**Each roll.**
1. Both corners pick a card or **No card**, plus any writer's modifier.
2. Press **Roll**. Both cards are revealed and the dice are rolled.
3. If a corner holds a reaction card, the desk waits while she plays it or passes. At most 2 reactions per fighter per fight.
4. The desk applies everything, writes the log, and each corner draws one card.

A corner who passes keeps her cards, so her hand grows. Once her deck is empty she plays out her hand. Whether a corner holds a reaction is visible to both players, because the desk has to wait for her.

### The Cards tab (optional)

The Cards tab lets you rename, reword or revalue cards, or give them art, without touching the code. Each row is one card:

| Column | What goes in it |
|---|---|
| Key | The card's built-in name (`Press`, `Push`, `Bash`…). Keep this as is so decks still find it |
| Card | The name players see |
| Type | `Basic` or `Reaction` (skill cards are set automatically) |
| Effect | What the card does: `press`, `focus`, `gamble`, `brace`, `build`, `counter`, `push`, `reroll`, `deny` or `skill` |
| Value | The number the effect uses, such as Push's +2 |
| Skill | For skill cards only: which skill it plays |
| Text | The rules text on the card |
| Art | Optional picture: a file in `art/`, a link, or `db:name` |

Rows you leave out use the built-in card. A skill card row (Key `Bash`, Effect `skill`, Skill `Bash`) only changes its name, text or art: the skill's effect comes from the rules. Changes apply to fights started after the desk reloads the sheet. A row the desk can't read is skipped.

## Firebase (online fights, academy record, submissions)

Firebase is optional. Without it the desk still runs fights on one device, and players send you results by hand. With it you get:
- **Online fights**: two players on two devices, each controlling her own corner.
- **The academy record**: every recorded bout is saved, and the **Record** tab shows the ladder.
- **Fighter submissions**: players send a new fighter and her pictures from the fighter guide, and you approve them on `admin.html`.

All three use one free Firebase project on the Spark plan. Pictures are stored in the database rather than Firebase Storage, because new projects need the paid Blaze plan for Storage. The free database allows 1 GiB stored, 50,000 reads a day and 10 GiB of downloads a month, which is plenty for a league; pictures are shrunk to 600×800 before upload to keep well inside it.

### 1. Create the project

Make a new Firebase project for the academy, even if your leagues already have one. Separate projects keep each game's bouts, records and art apart.

1. Go to console.firebase.google.com and sign in with your Google account.
2. Click **Create a project** (or **Add project**), name it something like `lqfa`, and turn **Google Analytics off**. Click **Create project**.

### 2. Turn on sign-in

Players don't make accounts. Each browser gets an anonymous ID, which is how the site knows whose corner is whose. You sign in to the admin page with Google.

1. In the left menu, open **Build > Authentication** and click **Get started**.
2. On the **Sign-in method** tab, click **Anonymous**, switch it on and **Save**.
3. Still on **Sign-in method**, click **Add new provider > Google**, switch it on, pick your support email and **Save**.
4. On the **Settings** tab, open **Authorized domains**, click **Add domain** and add `<your-username>.github.io`.

### 3. Create the database and paste the rules

1. Open **Build > Firestore Database** and click **Create database**.
2. Pick a location near your players, choose **Start in production mode**, and click **Create**.
3. Open the **Rules** tab, delete what's there, and paste the whole contents of `firestore.rules` from this folder.
4. Near the top of the pasted rules, replace `OWNER-EMAIL@example.com` with the Google account you'll sign in to `admin.html` with. Make this change only in the Firebase console: the copy of `firestore.rules` in your repo is public, so leave the placeholder there.
5. Click **Publish**.

What the rules allow:
- Anyone on the site can watch a fight, but only its two players can change it. A third person can only claim an empty Blue corner.
- Anyone on the site can report a finished fight once. Only you can reject or delete a report.
- A player can submit fighters and see her own submissions. Only you can see everyone's, approve them or delete them.
- Anyone can view approved art. Only you can add or remove it.

### 4. Connect the site

1. Click the gear icon next to **Project Overview** and open **Project settings**.
2. Under **Your apps**, click the web icon `</>`. Give the app a nickname, leave **Firebase Hosting** unticked, and click **Register app**.
3. Firebase shows a `firebaseConfig` block. Copy four of its values into the `firebase` section of `config.js`:

```js
firebase: {
  apiKey: "AIza…",
  authDomain: "lqfa.firebaseapp.com",
  projectId: "lqfa",
  appId: "1:1234…:web:…"
}
```

4. Commit `config.js` on GitHub, wait a minute or two, and reload the site. An **Online fights** section with a code box appears under the fight list, the **Record** tab fills in, and the fighter guide shows upload buttons and a **Submit to the league** box.

These values aren't passwords. They're meant to sit in a public page; the rules from step 3 are what protect the data.

If something shows an error, it usually names the step to recheck: sign-in (step 2), the authorized domain (step 2), the rules (step 3), or the config values (step 4).

### Running an online fight

1. In **New fight**, choose both fighters and the match type, set **Where** to **Online: invite your opponent**, and click **Create online fight**. You're Red.
2. Send your opponent the invite link, or the 6-letter code to type into **Fight code**.
3. She checks Blue's style, skill cards and traits and clicks **Join the fight**.
4. Each of you picks a card and clicks **Lock in**. When both are locked in, either of you can roll. If either of you holds a reaction, the desk waits for her to play it or pass.
5. When it ends, both of you see the result. It's saved to each of your Results tabs and to the academy record.

If someone closes the page, they can reopen the link, or click the fight under **Online fights**, and carry on. Their corner stays tied to the browser they joined from, so ask players to finish a fight on the same device and browser they started it on.

Hands are hidden on screen, but the fight is stored in the database where a determined player with browser developer tools could read it. That's fine for a league among friends; making hands truly secret would need a paid server component.

### The academy record

Every finished ladder bout, capstone and challenge, on one device or online, is recorded under the Season name from your Settings tab (use the semester's name). Sparring and summer bouts aren't recorded. The **Season** tab shows:
- stable standings by wins, with B-KOs dealt and taken
- each fighter's record
- every reported fight

**Copy Results-tab rows** copies the season's fights in the Results tab's column order, so you can paste them into the sheet in one go.

If a fight shouldn't count (a test, a mistake, a duplicate), open `admin.html`, go to **Academy record**, type the season name and click **Load**, then **Reject** it. Rejected fights drop out of the standings; **Restore** puts them back. To start a new season, change the Season row on the Settings tab.

The roster itself still changes only when you update the sheet. The academy record is the log and the standings, not the roster.

### Fighter submissions and art

**Players.** At the end of the fighter guide (`builder.html`), a player can upload up to four pictures in step 7 (roster, fight, 0 integrity, B-KO), then fill in **Submit to the league** in step 8. She has to confirm that every character in the pictures is an adult (18 or older), and that she made the pictures or has permission to use them and they don't depict a real person. She sees her submission's status (waiting, approved or rejected, plus your note) the next time she opens the guide in the same browser.

**New art for an existing character.** On the **Roster** tab, every character card has a **Send new art** button (once Firebase is connected). Pick a picture for any of the four slots, tick the two confirmations and click **Send to the DM**. It goes to the same queue on admin.html, marked **New art**.

The DM can also add art directly: on admin.html, open **Art**, type the character's name, pick the slot and choose the picture. The art name is made for you, such as `db:ava-fight`.

Either way, art names follow one pattern: the character's name, then `-fight`, `-zero` or `-bko` (nothing for the roster picture). If her art cells already hold those `db:` names, approved pictures show on the site straight away, with no sheet change. The first time, paste the `db:` names into her Art, Fight Art, Zero Art and B-KO Art cells.

**You.** Open `admin.html` on the site and sign in with Google.
- **Submissions**: each pending fighter with her summary and pictures.
  - **Approve** copies her pictures into the art library under the **Art name** (for example `velvet`, `velvet-fight`, `velvet-zero`, `velvet-bko`). Then **Copy roster row** gives you her row with `db:` art names already in the art columns. Paste it into the Roster tab.
  - **Reject** marks it rejected, with your note shown to the player.
  - **Delete** removes the submission and its uploaded pictures.
- **Art**: every approved picture, with its `db:` name. **Add your own picture** puts your own art in the library too, so you don't need to host it on GitHub.
- **Online fights**: clears out finished and abandoned fights.

Nothing a player submits appears on the site until you approve it and put her row in the sheet.

## Running the campaign

- Keep the player's trainee and the cohort on the Roster tab. The DM updates them from each bout's result and from the campaign doc's rules (XP, ladder, Buzz, scouts, Stress, Bonds).
- Set **Bout** and **Difficulty for her** before each bout. Difficulty only changes the XP shown; rate it from the tested odds in the campaign doc.
- Add Edges as the writer's modifier on the roll they apply to (Fight prep, Stare-down, Showtime, the Stress penalty). Corner Call has its own option.
- When she earns the Champion style at a year's capstone, add Champion to her Style cell; remove it the moment she loses.
- Change the Season row on the Settings tab at the start of each semester, so the Record tab follows the semester.

## Rules the desk applies

- Per fight, a fighter picks one of her styles and brings skill cards up to her tier (Amateur 2, Veteran 4, Warmaid 6) and traits up to her tier (1, 2, 3). Her chosen style's bonus applies when it covers the match type and stacks with the card she plays.
- Amazon covers Titboxing and Titfight, Harpy covers Titboxing and Sexfight, Siren covers Nipple Duel and Titfight, Nymph covers Nipple Duel and Sexfight, and Champion gives +3 in every match. Foxy Boxer and the Boxing match type have been retired.
- Bulging, Stiff Tips and Thirsty give +1 on every matching roll. Conditioning gives +10 maximum integrity per tier.
- Conditions are tied to the loser's preferred match type, give −2 on matching rolls, and clear after her next fight or 6 recoveries.
- Base condition chance is 10%.
- B-KO happens on a natural 10 in the regular season and on a natural 7–10 in the playoff, or on a high condition roll.
- Finisher: Veteran or higher, counts toward her skill cards, sits in reserve and costs 4 XP. It's only playable once the opponent is at 0, and it defeats her outright. A Veteran's Finisher still checks the die for B-KO; if that misses, the condition roll is guaranteed and she can't concede. A Warmaid's or Champion's Finisher is an automatic B-KO. A Finisher on an Amateur's row is flagged on her card and isn't offered.
- No one at 0 after 15 rolls: more integrity left wins.
- Easier wins are worth 1 XP, and harder wins add +2.
- Decks: 12 cards, 4-card starting hand, draw 1 per roll, no reshuffle. Traits are always on. At most 2 reaction cards per deck and 2 reactions per fight. Each skill card is in the deck once, so each skill is used at most once per fight.

The writer's modifier on each corner covers anything the desk doesn't model, such as Humiliated in an unavoidable rematch.
