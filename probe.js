const path = require("path");
const ffmpeg = require("ffmpeg");
const { fileSelector, ItemType } = require("inquirer-file-selector");
const { database } = require("./src/database");
const metaDataPrompt = require("./src/prompts/metaDataPrompt");
const { RESULTS_DIR } = require("./src/constants");

// Extracts metadata from an existing mp3
// TODO: Allow importing the metadata of arbitrary MP3 files into the database
(async () => {
	const selectedFile = await fileSelector({
		message: "Select a MP3 file to probe for metadata",
		basePath: RESULTS_DIR,
		type: ItemType.File,
		filter: item => item.isDirectory || item.name.endsWith(".mp3"),
		loop: true
	});
	const filePath = selectedFile.path;
	const fileName = path.basename(filePath, ".mp3");

	console.log(`Extracting metadata from: ${filePath}`);
	const input = await ffmpeg(filePath);

	const tags = input.metadata.raw?.format?.tags || {};
	const metadata = {
		name: tags.title || fileName,
		coverLocation: null,  // TBA
		artist: tags.artist || tags.album_artist || tags.author,
		album: tags.album,
		track_number: parseInt(tags.track) || null,
		genre: tags.genre,
		year: parseInt(tags.year) || null,
	}
	console.log("Raw metadata:", tags);
	console.log("Extracted metadata:", metadata);

	console.log("Change anything here");
	const newMetadata = await metaDataPrompt(metadata);

	console.log("New metadata:", newMetadata);
})();
