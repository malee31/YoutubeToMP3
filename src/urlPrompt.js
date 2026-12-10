const PS = require("prompt-set");
const { parsePlaylistId, parseVideoId } = require("@distube/ytdl-core");
const { checkbox } = require("@inquirer/prompts");
const ytdl = require("./utils/ytdl");
const getPlaylist = require("./cache/getPlaylist");

// This function's role is to act as an entrypoint into the script
// It guides the user through the initial questions and resolves to a list containing video details to be downloaded
// The database will be populated with playlist and video information in this step
// Currently limited to the first 100 videos in a playlist
module.exports = async function urlPrompt() {
	const response = {
		// Playlist is only populated with metadata if treating a playlist as an album
		// It will be used to provide additional helpful suggestions when downloading each video
		album: null,
		videos: []
	};
	const downloadOptions = [];

	while(true) {
		const { url } = await PS.PromptSet()
			.setFinishMode(3)
			.addNew({
				name: "url",
				message: "Enter in a YouTube video or playlist link here. Their ids will also work:",
				required: true,
				validate: async val => {
					const validIdentifier = parsePlaylistId(val) || parseVideoId(val);
					if(!validIdentifier) return "This does not look like a valid YouTube playlist or video url at all";

					return true;
				}
			}).start();

		// Identifies whether to switch to playlist mode or video mode
		const playlistId = parsePlaylistId(url);
		const videoId = parseVideoId(url);

		let mode = "video";

		if(playlistId && !videoId) {
			mode = (
				await PS.PromptSet()
					.setFinishMode(3)
					.addNew({
						name: "chosenMode",
						message: "Would you like to treat the playlist as the album?",
						type: "list",
						choices: [
							{ name: "Yes, treat this playlist as an album", value: "album" },
							{ name: "No, but let me download multiple videos", value: "list" },
						],
						required: true,
					}).start()
			)["chosenMode"];
		}

		// Allows selecting a mode if the shared video contains the playlist in the URL
		if(playlistId && videoId) {
			mode = (
				await PS.PromptSet()
					.setFinishMode(3)
					.addNew({
						name: "chosenMode",
						message: "This video is in a playlist! Would you like to treat the playlist as the album?",
						type: "list",
						choices: [
							{ name: "Yes, treat this playlist as an album", value: "album" },
							{ name: "No, but let me download multiple videos", value: "list" },
							{ name: "No, only download this video", value: "video" },
						],
						required: true,
					}).start()
			)["chosenMode"];
		}

		// Validates the playlist or video ids
		try {
			// Singular videos are a simple process, so it's handled first
			if(mode === "video") {
				const videoInfo = await ytdl.getInfo(url);
				if(!videoInfo) continue;

				downloadOptions.push({
					name: videoInfo.videoDetails.title,
					value: videoInfo.videoDetails,
					checked: true
				});
				break;
			}

			const playlist = await getPlaylist(playlistId);
			const playlistInfo = JSON.parse(playlist.raw);
			console.log(playlistInfo);
			if(!playlistInfo) continue;

			// All videos in the playlist are now possible download options
			downloadOptions.push(
				...playlistInfo.videos.map(videoInfo => ({
					name: videoInfo.title,
					value: videoInfo,
					// Only the initial video is preselected
					checked: videoId && videoInfo.id === videoId
				}))
			);

			if(mode === "album") {
				// Preserves the playlist info as metadata
				// Excludes the video data since that is now redundant
				response.album = { ...playlistInfo };
				delete response.album.videos;
			}
			break;

		} catch(err) {
			console.log(`Invalid URL: ${err}`);
			console.log(err.stack);
		}
	}

	if(downloadOptions.length === 1) {
		response.videos = [downloadOptions[0].value];
		return response;
	}

	// Select videos to download
	response.videos = await checkbox({
		message: "Which videos would you like to download?",
		choices: downloadOptions,
		pageSize: 10,
		loop: false,
		required: true
	});

	return response;
}
