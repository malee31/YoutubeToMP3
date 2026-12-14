const sharp = require("sharp");

const STANDARD_SIZE = 600;

module.exports = async function cropSquare(inputPath, outputPath) {
	// Sharp docs: https://sharp.pixelplumbing.com/api-constructor/
	await sharp(inputPath)
		// Likely useless orientation fix, but why not
		.autoOrient()
		.resize(STANDARD_SIZE, STANDARD_SIZE, {
			position: "center",
			fit: "cover",
		})
		.jpeg({ mozjpeg: true })
		.toFile(outputPath);
}
