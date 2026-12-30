const path = require("path");
const ffmpeg = require("ffmpeg");
const { fileSelector, ItemType } = require("inquirer-file-selector");
const { database } = require("./src/database");
const metaDataPrompt = require("./src/prompts/metaDataPrompt");
const { RESULTS_DIR, THUMBNAILS_DIR } = require("./src/constants");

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
		thumbnail_name: null,  // Added by thumbnail extraction later
		artist: tags.artist || tags.album_artist || tags.author,
		album: tags.album,
		track_number: parseInt(tags.track) || null,
		genre: tags.genre,
		year: parseInt(tags.year) || null,
	}
	console.log("Raw metadata:", tags);

	// Extract thumbnail from existing MP3
	// TODO: Not sure what happens if no thumbnail exists yet. It should noop instead
	const ffmpegProcess = await ffmpeg(filePath, { overwrite: true });
	await ffmpegProcess
		.addCommand('-vcodec', 'copy')
		.addOutputOption('-an')
		.on("error", err => {
			console.log("Something went wrong while extracting thumbnail from MP3");
			reject(err);
		})
		.on("end", () => {
			console.log('========== Converted ==========');
		})
		.save(path.resolve(THUMBNAILS_DIR, "extracted.jpg"));
	metadata.thumbnail_name = path.resolve(THUMBNAILS_DIR, "extracted.jpg");

	console.log("Extracted metadata:", metadata);
	console.log("Change anything here");
	const newMetadata = await metaDataPrompt(metadata);

	console.log("New metadata:", newMetadata);

	// TODO: Copy the MP3 file into `sources`

	// TODO: Prompt for an id to use or generate one and import the file into the database if it does not already exist
	// TODO: Insert record with a temp id and clear any previous temporary metadata records
	const mp3Metadata = database
		.prepare(`
					SELECT *
					FROM mp3_metadata
					WHERE name = ? OR file_name = ?
					LIMIT 1
		`)
		.get(fileName, `${fileName}.mp3`);
	console.log(mp3Metadata)
})();
