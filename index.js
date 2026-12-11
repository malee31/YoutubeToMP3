require("dotenv").config({ quiet: true });
const fs = require("fs/promises");
const path = require("path");
const PS = require("prompt-set");
const fuzzy = require("fuzzy");
const ytdl = require("./src/utils/ytdl");
const { database } = require("./src/database");
const urlPrompt = require("./src/urlPrompt");
const downloadUrl = require("./src/utils/downloadURL");
const downloadMp3 = require("./src/utils/downloadMp3");
const annotateMp3 = require("./src/utils/annotateMp3");
const { SOURCES_DIR, THUMBNAILS_DIR, DOWNLOAD_DIR } = require("./src/constants");

PS.Configurer.inquirer.registerPrompt("autocomplete", require("inquirer-autocomplete-prompt"));
PS.Configurer.inquirer.registerPrompt("file-tree", require("inquirer-file-tree-selection-prompt"));

const DEFAULT_IMAGE_PATH = process.env.DEFAULT_IMAGE_PATH || path.resolve(DOWNLOAD_DIR, "../resources/default.png");

async function metaDataPrompt(suggestData) {
	const suggest = (suggestion, suggestText = "Suggested:") => suggestion ? ` [${suggestText} ${suggestion}]` : "";

	console.log(suggestData);
	const Set = PS.PromptSet()
		.addNew([
			{
				name: "name",
				optionName: `Edit MP3 name: ${suggestData.name || "N/A"}`,
				message: `What would you like to name the file? (Press Tab to choose a suggestion below or keep blank to use '${suggestData.name || ""}')`,
				type: "autocomplete",
				source: async (ans, text) => {
					text = typeof text === "string" ? text : "";
					const choices = [suggestData.name || ""].concat(
						(suggestData.name || "").split(/[~@*=_|:"'(){}\[\]\\\/\-]+/g)
							.map(str => str.trim())
							.filter(str => str.length > 0)
							.filter((str, index, arr) => index === arr.indexOf(str))
							.sort()
					);
					return fuzzy.filter(text, choices).map(text => text.string);
				},
				suggestOnly: true,
				emptyText: "No Suggestions",
				value: suggestData.name || "",
				default: suggestData.name || "",
				editable: true
			},
			{
				name: "coverLocation",
				optionName: `Edit Cover Image: ${suggestData.thumbnail_name}`,
				message: "Provide an image URL or existing thumbnail file name to use as a cover photo (Default: Downloaded video thumbnail)",
				default: suggestData.thumbnail_name,
				value: suggestData.thumbnail_name,
				editable: true
			},
			{
				name: "creator",
				optionName: `Edit Creator Name: ${suggestData.artist || ""}`,
				message: `${suggest(suggestData.artist || "")} Who is the Creator? (Leave Blank to Skip)`,
				default: suggestData.artist || "",
				value: "",
				editable: true
			},
			{
				name: "album",
				optionName: `Edit Album Name: ${suggestData.album || "N/A"}`,
				message: "What is the Album Name? (Leave Blank to Skip)",
				default: suggestData.album || "",
				value: "",
				editable: true
			},
			{
				name: "track",
				optionName: `Edit Track Number: ${suggestData.track_number || "N/A"}`,
				message: "What is the Track Number? (Leave Blank to Skip)",
				default: suggestData.track_number ? suggestData.track_number.toString() : "",
				value: "",
				prerequisites: ["album"],
				allowBlank: true,
				editable: true
			},
			{
				name: "genre",
				optionName: `Edit Genre: ${suggestData.genre || "N/A"}`,
				message: "What is the Genre? (Leave Blank to Skip)",
				default: suggestData.genre || "",
				value: "",
				allowBlank: true,
				editable: true
			},
			{
				name: "year",
				optionName: `Edit Release Year: ${suggestData.year || "N/A"}`,
				message: `${suggest(suggestData.year, "Uploaded on")} What Year was this Released? (Leave Blank to Skip)`,
				validate: val => /^[12][0-9]{3}$/.test(val),
				default: suggestData.year ? suggestData.year.toString() : "",
				value: "",
				allowBlank: true,
				editable: true
			}
		]);
	Set.autoclear = false;

	const metaData = await Set.start();

	if(!metaData.coverLocation?.startsWith("https://")) {
		const thumbnailPath = path.resolve(THUMBNAILS_DIR, metaData.coverLocation);

		console.warn(`URLs must start with https, so using ${thumbnailPath} instead`);
		try {
			await fs.access(thumbnailPath);
			metaData.coverLocation = thumbnailPath;
		} catch (err) {
			metaData.coverLocation = DEFAULT_IMAGE_PATH;
			console.warn(`Unable to download an image.\nDefaulting to image stored at [${DEFAULT_IMAGE_PATH}]`);
		}
	} else {
		console.log(`Downloading Image from [${metaData.coverLocation}]`);
		metaData.coverLocation = await downloadUrl(metaData.coverLocation, path.resolve(THUMBNAILS_DIR, suggestData.thumbnail_name));
	}

	database
		.prepare(`
			UPDATE mp3_metadata
			SET
				name         = ?,
				artist       = ?,
				album        = ?,
				track_number = ?,
				genre        = ?,
				year         = ?
			WHERE id = :id OR file_name = :file_name
		`)
		.run(
			{
				":id": suggestData.id,
				":file_name": `${suggestData.id}.mp3`,
			},
			metaData.name,
			metaData.creator,
			metaData.album,
			metaData.track,
			metaData.genre,
			metaData.year,
		);

	return metaData;
}

async function start() {
	const downloadList = await urlPrompt();
	console.log(`========== Downloading ${downloadList.videos.length} Videos ==========`);
	for(const videoInfo of downloadList.videos) {
		console.log(`========== Downloading ${videoInfo.title} ==========`);
		const mp3Path = path.resolve(SOURCES_DIR, `${videoInfo.id}.mp3`);
		const thumbnailPath = path.resolve(THUMBNAILS_DIR, `${videoInfo.id}.jpg`);

		// Download only if the source does not already exist
		try {
			await fs.access(mp3Path);
			console.log(`Video ${videoInfo.title} is already downloaded! Reusing the file`);
		} catch (err) {
			await downloadMp3(await ytdl.getInfo(videoInfo.id));
			database
				.prepare(`
					INSERT INTO
						mp3_metadata (id, file_name, name, artist)
					VALUES
						(?, ?, ?, ?)
					ON CONFLICT (id) DO NOTHING
				`)
				.run(videoInfo.id, path.basename(mp3Path), videoInfo.title, videoInfo.author.name);
		}

		// Downloads the highest resolution thumbnail immediately if it does not already exist
		try {
			await fs.access(thumbnailPath);
			console.log(`Thumbnail for ${videoInfo.title} is already downloaded! Reusing the file`);
		} catch (err) {
			// TODO: Prompt for an alternative thumbnail or try one from the video info on failure
			//       Default to the default cover image if all else fails
			await downloadUrl(`https://i.ytimg.com/vi/${videoInfo.id}/maxresdefault.jpg`, thumbnailPath);
			database
				.prepare(`
					UPDATE mp3_metadata
					SET thumbnail_name = ?
					WHERE id = ?
				`)
				.run(path.basename(thumbnailPath), videoInfo.id);
		}
	}

	// TODO: Add prompt for playlists batch metadata editing here

	// Info metadata edits need: Original file path, optional thumbnail path, suggest info (include existing metadata)
	// TODO: Ask for bulk updates if there are multiple downloads then get more specific
	//       Allow returning to the bulk updates menu
	for(const videoInfo of downloadList.videos) {
		console.log(`========== Asking for MP3 Metadata for ${videoInfo.title} ==========`);
		const mp3Metadata = database
			.prepare(`
				SELECT *
				FROM mp3_metadata
				WHERE id = ? OR file_name = ?
				LIMIT 1
			`)
			.get(videoInfo.id, `${videoInfo.id}.mp3`);

		// TODO: Write metadata directly to the database instead of storing it during runtime
		//       This function should just take in the video id instead of suggestion data, along with some supplementary album data if applicable
		const metaData = await metaDataPrompt(mp3Metadata);

		// TODO: Move actually baking in the MP3 metadata into the final step
		console.log("========== Adding Metadata to MP3 =========");
		const downloadedPath = await annotateMp3(path.resolve(SOURCES_DIR, `${videoInfo.id}.mp3`), metaData);
		console.log(`Final Result Saved To: ${downloadedPath}`);
	}
}

start()
	.then(() => {
		console.log("========== Success! ==========");
	})
	.catch(err => {
		console.warn("⚠⚠⚠ Something went wrong ⚠⚠⚠\n⚠⚠⚠ Shutting down ⚠⚠⚠");
		console.error(err);
		process.exit(1);
	});
