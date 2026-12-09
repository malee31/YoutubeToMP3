require("dotenv").config({ quiet: true });
const fs = require("fs");
const path = require("path");
const PS = require("prompt-set");
const fuzzy = require("fuzzy");
const ytdl = require("./src/utils/ytdl");
const urlPrompt = require("./src/urlPrompt");
const downloadUrl = require("./src/utils/downloadURL");
const downloadMp3 = require("./src/utils/downloadMp3");
const annotateMp3 = require("./src/utils/annotateMp3");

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
	const downloadCandidates = await urlPrompt();

	console.log("========== Download Started ==========");
	for(const videoInfo of downloadCandidates) {
		// TODO: Check if the download has already been done already by checking the file system
		await downloadMp3(await ytdl.getInfo(videoInfo.id));
	}

	console.log("========== Asking for MP3 Metadata =========");
	const metaData = await metaDataPrompt({});
	console.log("========== Adding Metadata to MP3 =========");
	const downloadedPath = await annotateMp3(downloadedPath, metaData);

	console.log(`Final Result Saved To: ${downloadedPath}`);
}

async function metaDataEdit() {
	let { filePath } = await PS.PromptSet()
		.setFinishMode(3)
		.addNew({
			name: "filePath",
			optionName: "File Path",
			message: "Paste the Path of the MP3 to Edit Here. Relative to placeholder or absolute paths are allowed",
			allowBlank: false,
			required: true,
			transformer: val => path.resolve(__dirname, val),
			filter: val => path.resolve(__dirname, val),
			validate: async val => {
				return fs.promises.stat(val)
					.then(stat => {
						console.log(`Path is valid: ${stat.path}`);
						if(!stat.isFile()) {
							return "Not a file!";
						}
						return true;
					}).catch(err => {
						if(err.code === 'ENOENT') {
							return `File does not exist at ${val}`;
						} else {
							return `Unable to open file: ${err.code}`;
						}
					});
			}
		}).start();

	console.warn("Note: If you are editing an MP3 file, you cannot give it the same file name if it will be saved to the same folder again or the data will be lost.");
	console.warn(`Editing file at ${filePath}`);
	const suggestionData = {
		title: path.basename(filePath).replace(".mp3", ""),
		creator: "",
		cover: path.resolve(__dirname, "resources", "default.png")
	};
	const metaData = await metaDataPrompt(suggestionData);

	console.log("========== Adding Metadata to MP3 =========");
	filePath = await annotateMp3(filePath, metaData);
	console.log(`Final Result Saved To: ${filePath}`);
}

(Boolean(process.argv[2]) ? metaDataEdit : start)().then(() => {
	console.log("========== Success! ==========");
}).catch(err => {
	console.warn("⚠⚠⚠ Something went wrong ⚠⚠⚠\n⚠⚠⚠ Shutting down ⚠⚠⚠");
	console.error(err);
	process.exit(1);
});