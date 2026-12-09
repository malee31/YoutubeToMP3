const path = require("path");

const DOWNLOAD_DIR = path.resolve(process.cwd(), "downloads");

module.exports = {
	// Save location constants
	DOWNLOAD_DIR: DOWNLOAD_DIR,
	SOURCES_DIR: path.resolve(DOWNLOAD_DIR, "sources"),
	THUMBNAILS_DIR: path.resolve(DOWNLOAD_DIR, "thumbnails"),
	RESULTS_DIR: process.env.SAVE_DESTINATION ? path.resolve(process.env.SAVE_DESTINATION) : path.resolve(DOWNLOAD_DIR, "results"),
};
