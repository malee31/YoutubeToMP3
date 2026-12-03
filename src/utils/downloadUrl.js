const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");
const { DOWNLOAD_DIR } = require("../constants");

// Simple function that downloads an image from a URL and saves it to the file system
module.exports = async function downloadURL(url) {
	const res = await fetch(url);
	const extension = res.headers.get("content-type").split("/")[1];
	const imagePath = path.resolve(DOWNLOAD_DIR, `thumbnail.${extension}`);
	const writeStream = fs.createWriteStream(imagePath, { flags: "w" });

	await pipeline(res.body, writeStream);
	return imagePath;
}
