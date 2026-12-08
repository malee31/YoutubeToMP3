const PS = require("prompt-set");
const ytdl = require("./utils/ytdl");
const { parsePlaylistId, parseVideoId } = require("@distube/ytdl-core");

// This function's role is to act as an entrypoint into the script
// It guides the user through the initial questions and resolves to a list containing video details to be downloaded
// The database will be populated with playlist and video information in this step
// Currently limited to the first 100 videos in a playlist
module.exports = async function urlPrompt() {
	const downloadCandidates = {
		// Metadata is only populated if downloading from a dedicated playlist
		// It will be used to provide additional helpful suggestions when downloading each video
		metadata: null,
		videos: []
	};

	while (true) {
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

		// Allows selecting a mode if the shared video contains the playlist in the URL
		if(playlistId && videoId) {
			const { chosenMode } = await PS.PromptSet()
				.setFinishMode(3)
				.addNew({
					name: "chosenMode",
					message: "Looks like this video is in a playlist. Would you like to download only this video or multiple videos from the playlist instead?",
					type: "list",
					choices: [
						{ name: "Only this video", value: "video" },
						{ name: "Multiple videos", value: "list" },
					],
					required: true,
				}).start();

			mode = chosenMode;
		}

		if(playlistId && !videoId) mode = "list";

		// Validates the playlist or video ids
		try {
			if (mode === "list") {
				const playlistInfo = await ytdl.getPlaylist(playlistId);
				if(!playlistInfo) continue;

				// All videos in the playlist are now possible candidates
				downloadCandidates.videos.push(...playlistInfo.videos);
				// Preserves the playlist info as metadata
				// Excludes the video data since that is now redundant
				downloadCandidates.metadata = {...playlistInfo};
				delete downloadCandidates.metadata.videos;

				if(videoId) {
					// TODO: Select the video that was pasted to select the list if applicable
				}

				break;
			}

			if(mode === "video") {
				const videoInfo = await ytdl.getInfo(videoId);
				downloadCandidates.videos.push(videoInfo);
				break;
			}
		} catch(err) {
			console.log(`Invalid URL: ${err}`);
			console.log(err.stack);
		}
	}

	// TODO: Cache video data in the database

	return downloadCandidates;
}
