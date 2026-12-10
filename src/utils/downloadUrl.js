const fs = require("fs");
const path = require("path");
const { pipeline } = require("stream/promises");
const { THUMBNAILS_DIR } = require("../constants");

// Simple function that downloads an image from a URL and saves it to the file system
// TODO: Look into this URL format for better thumbnails `https://i.ytimg.com/vi/<video_id>/maxresdefault.jpg`
module.exports = async function downloadURL(url, outputPath) {
	const res = await fetch(url);
	const extension = res.headers.get("content-type").split("/")[1];
	const imagePath = outputPath || path.resolve(THUMBNAILS_DIR, `thumbnail.${extension}`);
	const writeStream = fs.createWriteStream(imagePath, { flags: "w" });

	await pipeline(res.body, writeStream);
	return imagePath;
}
