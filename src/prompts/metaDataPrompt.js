const path = require("path");
const { access } = require("fs/promises");
const fuzzy = require("fuzzy");
const { PromptSet } = require("prompt-set");
const { database } = require("../database");
const downloadUrl = require("../utils/downloadUrl");
const { DOWNLOAD_DIR, THUMBNAILS_DIR } = require("../constants");

const DEFAULT_IMAGE_PATH = process.env.DEFAULT_IMAGE_PATH || path.resolve(DOWNLOAD_DIR, "../resources/default.png");

module.exports = async function metaDataPrompt(suggestData) {
	const suggest = (suggestion, suggestText = "Suggested:") => suggestion ? ` [${suggestText} ${suggestion}]` : "";

	const Set = new PromptSet()
		.addNew([
			{
				name: "name",
				optionName: `Edit MP3 name: ${suggestData.name || "N/A"}`,
				message: `What would you like to name the file? (Press Tab to choose a suggestion below or keep blank to use '${suggestData.name || ""}')`,
				type: "search",
				source: async (term) => {
					term = typeof term === "string" ? term : "";
					const choices = [term, suggestData.name || ""]
						.filter(text => Boolean(text))
						.concat(
							(suggestData.name || "").split(/[~@*=_|:"'(){}\[\]\\\/\-]+/g)
								.map(str => str.trim())
								.filter(str => str.length > 0)
								.filter((str, index, arr) => index === arr.indexOf(str))
								.sort()
						);

					return fuzzy
						.filter(term, choices)
						.map(text => text.string);
				},
				suggestOnly: true,
				emptyText: "No Suggestions",
				value: suggestData.name || "",
				postProcess: promptlet => {
					promptlet.optionName = promptlet.optionName.split(": ")[0] + `: ${promptlet.value}`;
					promptlet.info.message = `What would you like to name the file? (Press Tab to choose a suggestion below or keep blank to use '${promptlet.value || ""}')`;
				},
				default: suggestData.name || "",
				editable: true
			},
			{
				name: "coverLocation",
				optionName: `Edit Cover Image: ${suggestData.thumbnail_name}`,
				message: "Provide an image URL or existing thumbnail file name to use as a cover photo (Default: Downloaded video thumbnail)",
				default: suggestData.thumbnail_name,
				value: suggestData.thumbnail_name,
				postProcess: promptlet => {
					promptlet.optionName = promptlet.optionName.split(": ")[0] + `: ${promptlet.value}`;
				},
				editable: true
			},
			{
				name: "artist",
				optionName: `Edit Artist Name: ${suggestData.artist || ""}`,
				message: `${suggest(suggestData.artist || "")} Who is the Artist? (Leave Blank to Skip)`,
				default: suggestData.artist || "",
				value: "",
				postProcess: promptlet => {
					promptlet.optionName = promptlet.optionName.split(": ")[0] + `: ${promptlet.value}`;
				},
				editable: true
			},
			{
				name: "album",
				optionName: `Edit Album Name: ${suggestData.album || "N/A"}`,
				message: "What is the Album Name? (Leave Blank to Skip)",
				default: suggestData.album || "",
				value: "",
				satisfied: Boolean(suggestData.album),
				postProcess: promptlet => {
					promptlet.optionName = promptlet.optionName.split(": ")[0] + `: ${promptlet.value}`;
				},
				editable: true
			},
			{
				name: "track_number",
				optionName: `Edit Track Number: ${suggestData.track_number || "N/A"}`,
				message: "What is the Track Number? (Leave Blank to Skip)",
				default: suggestData.track_number ? suggestData.track_number.toString() : "",
				value: "",
				postProcess: promptlet => {
					promptlet.optionName = promptlet.optionName.split(": ")[0] + `: ${promptlet.value}`;
				},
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
				postProcess: promptlet => {
					promptlet.optionName = promptlet.optionName.split(": ")[0] + `: ${promptlet.value}`;
				},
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
				postProcess: promptlet => {
					promptlet.optionName = promptlet.optionName.split(": ")[0] + `: ${promptlet.value}`;
				},
				allowBlank: true,
				editable: true
			}
		]);
	Set.autoclear = false;

	const metaData = await Set.start();

	if(!metaData.coverLocation?.startsWith("https://")) {
		const thumbnailPath = path.resolve(THUMBNAILS_DIR, metaData.coverLocation || suggestData.thumbnail_name);

		console.log(`Loading thumbnail from ${thumbnailPath}`);
		try {
			await access(thumbnailPath);
			metaData.coverLocation = thumbnailPath;
		} catch(err) {
			metaData.coverLocation = DEFAULT_IMAGE_PATH;
			console.warn(`Unable to load an image at that path.\nDefaulting to image stored at [${DEFAULT_IMAGE_PATH}]`);
		}
	} else {
		console.log(`Downloading Image from [${metaData.coverLocation}]`);
		metaData.coverLocation = await downloadUrl(metaData.coverLocation, path.resolve(THUMBNAILS_DIR, suggestData.thumbnail_name));
	}

	// Fix default values
	metaData.name = metaData.name || suggestData.name;
	metaData.artist = metaData.artist || suggestData.artist || null;
	metaData.album = metaData.album || suggestData.album || null;
	metaData.track_number = metaData.track_number || suggestData.track_number || null;
	metaData.genre = metaData.genre || suggestData.genre || null;
	metaData.year = metaData.year || suggestData.year || null;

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
			metaData.artist,
			metaData.album,
			metaData.track_number,
			metaData.genre,
			metaData.year,
		);

	return metaData;
}
