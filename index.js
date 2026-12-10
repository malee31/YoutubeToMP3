require("dotenv").config({ quiet: true });
const fs = require("fs/promises");
const path = require("path");
const PS = require("prompt-set");
const fuzzy = require("fuzzy");
const ytdl = require("./src/utils/ytdl");
const urlPrompt = require("./src/urlPrompt");
const downloadUrl = require("./src/utils/downloadURL");
const downloadMp3 = require("./src/utils/downloadMp3");
const annotateMp3 = require("./src/utils/annotateMp3");
const selectBestThumbnail = require("./src/utils/selectBestThumbnail");
const { SOURCES_DIR, THUMBNAILS_DIR } = require("./src/constants");

PS.Configurer.inquirer.registerPrompt("autocomplete", require("inquirer-autocomplete-prompt"));
PS.Configurer.inquirer.registerPrompt("file-tree", require("inquirer-file-tree-selection-prompt"));

async function metaDataPrompt(suggestData) {
	const suggest = (suggestion, suggestText = "Suggested:") => suggestion ? ` [${suggestText} ${suggestion}]` : "";

	const Set = PS.PromptSet()
		.addNew([
			{
				name: "fileName",
				optionName: "Edit Filename",
				message: `${suggest(suggestData.title)} What File Name Would You Like to Give the Audio File?`,
				allowBlank: false,
				required: true,
				editable: true
			},
			{
				name: "title",
				optionName: "Edit File Title",
				message: "What Would You Like to Title the File? (Press Tab to Choose a Suggestion Below or Keep Blank to Set File Name as Title)",
				type: "autocomplete",
				source: async (ans, text) => {
					text = typeof text === "string" ? text : "";
					const choices = [suggestData.title].concat(
						suggestData.title.split(/[~@*=_|:"'(){}\[\]\\\/\-]+/g)
							.map(str => str.trim())
							.filter(str => str.length > 0)
							.filter((str, index, arr) => index === arr.indexOf(str))
							.sort()
					);
					return fuzzy.filter(text, choices).map(text => text.string);
				},
				suggestOnly: true,
				emptyText: "No Suggestions",
				value: suggestData.title,
				default: suggestData.title,
				editable: true
			},
			{
				name: "coverLocation",
				optionName: "Edit Cover Image",
				message: "What Would You Like as the Cover Image? (Leave Blank for Video Thumbnail or Provide an Image URL)",
				default: suggestData.cover,
				value: suggestData.cover,
				editable: true
			},
			{
				name: "creator",
				optionName: "Edit Creator Name",
				message: `${suggest(suggestData.creator)} Who is the Creator? (Leave Blank to Skip)`,
				value: "",
				editable: true
			},
			{
				name: "album",
				optionName: "Edit Album Name",
				message: "What is the Album Name? (Leave Blank to Skip)",
				value: "",
				editable: true
			},
			{
				name: "track",
				optionName: "Edit Track Number",
				message: "What is the Track Number? (Leave Blank to Skip)",
				value: "",
				prerequisites: ["album"],
				allowBlank: true,
				editable: true
			},
			{
				name: "genre",
				optionName: "Edit Genre",
				message: "What is the Genre? (Leave Blank to Skip)",
				value: "",
				allowBlank: true,
				editable: true
			},
			{
				name: "year",
				optionName: "Edit Release Year",
				message: `${suggest(suggestData.date, "Uploaded on")} What Year was this Released? (Leave Blank to Skip)`,
				validate: val => /^[12][0-9]{3}$/.test(val),
				value: "",
				allowBlank: true,
				editable: true
			}
		]);
	Set.autoclear = false;

	const metaData = await Set.start();

	if(!metaData.fileName.endsWith(".mp3")) metaData.fileName += ".mp3";
	console.log(`Audio will be saved in ${metaData.fileName}`);
	if(!metaData.title) metaData.title = metaData.fileName.slice(0, metaData.fileName.length - 4);
	console.log(`Title will be set as ${metaData.title}`);

	console.log(`Downloading Image from [${metaData.coverLocation}]`);
	if(!metaData.coverLocation?.startsWith("https://")) {
		console.warn("URL must start with https!");
		metaData.coverLocation = process.env.DEFAULT_IMAGE_PATH || path.resolve(__dirname, "resources", "default.png");
		console.warn(`Failed to Download Image\nDefaulting to Image Stored at [${metaData.coverLocation}]`);
	} else {
		metaData.coverLocation = await downloadUrl(metaData.coverLocation);
	}

	return metaData;
}

async function start() {
	const downloadList = await urlPrompt();
	console.log(`========== Downloading ${downloadList.videos.length} Videos ==========`);
	console.log("========== Download Started ==========");
	for(const videoInfo of downloadList.videos) {
		// Download only if the source does not already exist
		try {
			await fs.access(path.resolve(SOURCES_DIR, `${videoInfo.id}.mp3`));
			console.log(`Video ${videoInfo.title} is already downloaded! Reusing the file`);
		} catch (err) {
			// TODO: Insert the fresh download into the metadata table immediately
			await downloadMp3(await ytdl.getInfo(videoInfo.id));

		}

		// TODO: Download the default thumbnail immediately if it does not exist
		try {
			await fs.access(path.resolve(THUMBNAILS_DIR, `${videoInfo.id}.jpg`));
			console.log(`Thumbnail for ${videoInfo.title} is already downloaded! Reusing the file`);
		} catch (err) {
			// TODO: Update the fresh download into the metadata table immediately
			await downloadUrl(`https://i.ytimg.com/vi/${videoInfo.id}/maxresdefault.jpg`, path.resolve(THUMBNAILS_DIR, `${videoInfo.id}.jpg`));
			// await downloadUrl(selectBestThumbnail(videoInfo.thumbnails), path.resolve(THUMBNAILS_DIR, `${videoInfo.id}.jpg`));
		}
	}

	// TODO: Ask for bulk updates if there are multiple downloads then get more specific
	//       Allow returning to the bulk updates menu
	console.log("========== Asking for MP3 Metadata =========");
	const metaData = await metaDataPrompt({});
	console.log("========== Adding Metadata to MP3 =========");
	const downloadedPath = await annotateMp3(downloadedPath, metaData);

	console.log(`Final Result Saved To: ${downloadedPath}`);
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
