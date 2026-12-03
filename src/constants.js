const path = require("path");

const DOWNLOAD_DIR = path.resolve(process.cwd(), "downloads");

module.exports = {
	DOWNLOAD_DIR: process.env.SAVE_DESTINATION ? path.resolve(process.env.SAVE_DESTINATION) : DOWNLOAD_DIR,
};
