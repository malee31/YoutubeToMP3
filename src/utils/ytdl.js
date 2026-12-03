const { Ytdl } = require("@distube/ytdl-core");

// Shared single instance of YTDL for the entire codebase
const ytdl = new Ytdl();

module.exports = ytdl;
