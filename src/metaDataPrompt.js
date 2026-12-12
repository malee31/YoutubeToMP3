const path = require("path");
const { access } = require("fs/promises");
const fuzzy = require("fuzzy");
const PS = require("prompt-set");
const { database } = require("./database");
const downloadUrl = require("./utils/downloadUrl");
const { DOWNLOAD_DIR, THUMBNAILS_DIR } = require("./constants");

const DEFAULT_IMAGE_PATH = process.env.DEFAULT_IMAGE_PATH || path.resolve(DOWNLOAD_DIR, "../resources/default.png");

PS.Configurer.inquirer.registerPrompt("autocomplete", require("inquirer-autocomplete-prompt"));
PS.Configurer.inquirer.registerPrompt("file-tree", require("inquirer-file-tree-selection-prompt"));

module.exports = async function metaDataPrompt(suggestData) {
	const suggest = (suggestion, suggestText = "Suggested:") => suggestion ? ` [${suggestText} ${suggestion}]` : "";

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
			await access(thumbnailPath);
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