const ffmpeg = require("ffmpeg");
const { fileSelector, ItemType } = require("inquirer-file-selector");
const { RESULTS_DIR } = require("./src/constants");
const path = require("path");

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

	console.log(`Probing: ${filePath}`);
	const input = await ffmpeg(filePath);

	const tags = input.metadata.raw?.format?.tags || {};
	const metadata = {
		name: tags.title || path.basename(filePath, ".mp3"),
		coverLocation: null,  // TBA
		artist: tags.artist || tags.album_artist || tags.author,
		album: tags.album,
		track: tags.track,
		genre: tags.genre,
		year: tags.year,
	}
	console.log("Tags:", tags);
	console.log("Extracted:", metadata);
})();
