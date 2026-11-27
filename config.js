// Ladies of Quality Finishing Academy bout desk settings. Edit this file, then upload it to the repo.
window.DESK_CONFIG = {
  // The Roster tab of your Google Sheet, published as CSV
  // (File > Share > Publish to web > choose the Roster tab > Comma-separated values).
  // Until you paste your link, the site uses roster.csv from this repo.
  rosterCsvUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vQMXM-R0HQGzhZOZwUWSal-U46flLoq4BFfd7m8NRQ0yQgFlXIhh9rPUxHddKYYe9qn0p7vUZ_CcwF2/pub?gid=1862983283&single=true&output=csv",

  // Optional: the Settings tab published as CSV. Leave "" to use the defaults below.
  settingsCsvUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vQMXM-R0HQGzhZOZwUWSal-U46flLoq4BFfd7m8NRQ0yQgFlXIhh9rPUxHddKYYe9qn0p7vUZ_CcwF2/pub?gid=2071069631&single=true&output=csv",

  // Optional: the Cards tab published as CSV, to rename, reword, revalue or add art to cards. Leave "" for the built-in cards.
  cardsCsvUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vQMXM-R0HQGzhZOZwUWSal-U46flLoq4BFfd7m8NRQ0yQgFlXIhh9rPUxHddKYYe9qn0p7vUZ_CcwF2/pub?gid=874147947&single=true&output=csv",

  // Used when there's no Settings tab, or a setting is missing from it.
  defaults: {
    phase: "Regular",        // Regular or Playoff
    baseCondition: 10,       // % base condition chance
    recoveryWin: 25,         // recovery after a win = this + d20
    recoveryLoss: 15,        // recovery after a loss = this + d20
    leagueName: "Ladies of Quality Finishing Academy",
    season: ""               // season name for the season record; the Settings tab's Season row overrides it
  },

  // Where character art lives when the Art column holds a file name.
  artFolder: "art/",

  // Online fights. Paste the values from your Firebase project (see README, "Online fights").
  // Leave apiKey empty to turn online fights off; fights on one device still work.
    firebase: {
    apiKey: "AIzaSyCUgbUIa_anr92ucUOZMN5H7oLn9XmStes",
    authDomain: "ladies-of-genetic-quality.firebaseapp.com",
    projectId: "ladies-of-genetic-quality",
    appId: "1:848962038001:web:2efa230f14a994fea26150"
  }
};
