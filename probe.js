const path = require("path");
const fs = require("fs/promises");
const ffmpeg = require("ffmpeg");
const { fileSelector, ItemType } = require("inquirer-file-selector");
const { database } = require("./src/database");
const metaDataPrompt = require("./src/prompts/metaDataPrompt");
const annotateMp3 = require("./src/utils/annotateMp3");
const { RESULTS_DIR, THUMBNAILS_DIR, SOURCES_DIR } = require("./src/constants");

// Extracts metadata from an existing mp3 and modifies it
(async () => {
	// The MP3 file will be copied into `sources` in case we wish to persist metadata in the future
	// The cover art extracted from it will be saved as a thumbnail as well
	const mp3SourcePath = path.resolve(SOURCES_DIR, "temp.mp3");
	const mp3ThumbnailPath = path.resolve(THUMBNAILS_DIR, "temp.jpg");

	const selectedFile = await fileSelector({
		message: "Select a MP3 file to probe for metadata",
		basePath: RESULTS_DIR,
		type: ItemType.File,
		filter: item => item.isDirectory || item.name.endsWith(".mp3"),
		loop: true
	});
	// Makes a copy of the MP3 to work with and save the original file name in case we need it as the default title
	const originalFileName = path.basename(selectedFile.path, ".mp3");
	await fs.copyFile(selectedFile.path, mp3SourcePath);

	console.log("===== Extracting metadata =====");
	const input = await ffmpeg(mp3SourcePath);

	// Extract existing metadata out of the MP3 file
	// TODO: Unsure what happens if metadata is absent yet
	const tags = input.metadata.raw?.format?.tags || {};
	const metadata = {
		name: tags.title || originalFileName,
		thumbnail_name: mp3ThumbnailPath,  // Written to by thumbnail extraction later
		artist: tags.artist || tags.album_artist || tags.author || null,
		album: tags.album || null,
		track_number: parseInt(tags.track) || null,
		genre: tags.genre || null,
		year: parseInt(tags.year) || null,
	}
	console.log("Raw metadata:", tags);

	// Extract thumbnail from existing MP3
	// TODO: Unsure what happens if no thumbnail exists yet. It should ideally noop
	try {
		const ffmpegProcess = await ffmpeg(mp3SourcePath, { overwrite: true });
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
			.save(mp3ThumbnailPath);
	} catch (err) {
		console.warn("No thumbnail could be extracted for reuse. If this is expected, you can ignore this message");
		metadata.thumbnail_name = path.resolve(THUMBNAILS_DIR, "missing.jpg")
		// Delete existing placeholders from previous cases of this happening to prevent unintended image reuse
		// Intentional no-op for errors
		await fs.unlink(path.resolve(THUMBNAILS_DIR, "missing.jpg")).catch(() => {});
	}

	console.log("Extracted metadata:", metadata);
	console.log("Change anything here");
	const newMetadata = await metaDataPrompt(metadata);

	console.log("New metadata:", newMetadata);

	// Using the SQLite3-specific `REPLACE` directive out of convenience. An `ON CONFLICT UPDATE` would be better
	database
		.prepare(`
					REPLACE INTO
						mp3_metadata (
	                      id, 
                          file_name, 
                          thumbnail_name, 
                          name, 
                          artist,
                          album,
                          track_number,
                          genre,
                          year
					)
					VALUES ('temp', ?, ?, ?, ?, ?, ?, ?, ?)
		`)
		.run(
			path.basename(mp3SourcePath),
			path.basename(metadata.thumbnail_name),
			newMetadata.name,
			newMetadata.artist,
			newMetadata.album,
			newMetadata.track_number,
			newMetadata.genre,
			newMetadata.year,
		);

	const downloadedPath = await annotateMp3(mp3SourcePath, newMetadata);
	console.log(`Final Result Saved To: ${downloadedPath}`);
})();
