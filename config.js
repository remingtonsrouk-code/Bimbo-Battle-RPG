// Ladies of Quality Finishing Academy bout desk settings. Edit this file, then upload it to the repo.
window.DESK_CONFIG = {
  // The Roster tab of your Google Sheet, published as CSV
  // (File > Share > Publish to web > choose the Roster tab > Comma-separated values).
  // Until you paste your link, the site uses roster.csv from this repo.
  rosterCsvUrl: "roster.csv",

  // Optional: the Settings tab published as CSV. Leave "" to use the defaults below.
  settingsCsvUrl: "",

  // Optional: the Cards tab published as CSV, to rename, reword, revalue or add art to cards. Leave "" for the built-in cards.
  cardsCsvUrl: "",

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
    apiKey: "",
    authDomain: "",
    projectId: "",
    appId: ""
  }
};
