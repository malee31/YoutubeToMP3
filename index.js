require("dotenv").config({ quiet: true });
const fs = require("fs/promises");
const path = require("path");
const { confirm, input, number } = require("@inquirer/prompts");
const ytdl = require("./src/utils/ytdl");
const { database } = require("./src/database");
const urlPrompt = require("./src/prompts/urlPrompt");
const metaDataPrompt = require("./src/prompts/metaDataPrompt");
const downloadUrl = require("./src/utils/downloadURL");
const downloadMp3 = require("./src/utils/downloadMp3");
const annotateMp3 = require("./src/utils/annotateMp3");
const { SOURCES_DIR, THUMBNAILS_DIR } = require("./src/constants");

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
		} catch(err) {
			await downloadMp3(await ytdl.getInfo(videoInfo.id));
			database
				.prepare(`
					INSERT INTO
						mp3_metadata (id, file_name, name, artist)
					VALUES (?, ?, ?, ?)
					ON CONFLICT (id) DO NOTHING
				`)
				.run(videoInfo.id, path.basename(mp3Path), videoInfo.title, videoInfo.author.name);
		}

		// Downloads the highest resolution thumbnail immediately if it does not already exist
		try {
			await fs.access(thumbnailPath);
			console.log(`Thumbnail for ${videoInfo.title} is already downloaded! Reusing the file`);
		} catch(err) {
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
	//       Allow setting the thumbnail in bulk
	if(downloadList.album) {
		const setCommon = await confirm({
			message: "Do you want to set a default album and artist name for all the videos?",
			default: true
		});

		if(setCommon) {
			const albumName = await input({
				message: "What is the album name?",
				required: true
			});
			const artistName = await input({
				message: "What is the artist name?",
				required: true
			});
			for(const videoInfo of downloadList.videos) {
				database
					.prepare(`
						UPDATE mp3_metadata
						SET album  = ?,
						    artist = ?
						WHERE id = :id OR file_name = :file_name
					`)
					.run(
						{
							":id": videoInfo.id,
							":file_name": `${videoInfo.id}.mp3`,
						},
						albumName,
						artistName,
					);
			}

			const year = await number({
				message: "What is the release year?",
				required: false,
				default: null
			});
			for(const videoInfo of downloadList.videos) {
				if(!year) break;
				database
					.prepare(`
						UPDATE mp3_metadata
						SET year = ?
						WHERE id = :id OR file_name = :file_name
					`)
					.run(
						{
							":id": videoInfo.id,
							":file_name": `${videoInfo.id}.mp3`,
						},
						year,
					);
			}

			const genre = await input({
				message: "What is the genre?",
				required: false,
				default: ""
			});
			for(const videoInfo of downloadList.videos) {
				if(!genre) break;
				database
					.prepare(`
						UPDATE mp3_metadata
						SET genre = ?
						WHERE id = :id OR file_name = :file_name
					`)
					.run(
						{
							":id": videoInfo.id,
							":file_name": `${videoInfo.id}.mp3`,
						},
						genre,
					);
			}

			const autonumber = await confirm({
				message: "Do you want me to automatically number the tracks based on its playlist position?",
				required: true,
				default: false
			});
			for(const videoInfo of downloadList.videos) {
				if(!autonumber) break;

				const number = downloadList.album.videos.findIndex(video => video.id === videoInfo.id) + 1;
				if(number <= 0) throw new TypeError(`Could not find video ${videoInfo.id} in the playlist. It should have originated from this playlist, so this is a code logic issue`);

				console.log(`Giving track number ${number} to ${videoInfo.title}`);
				database
					.prepare(`
						UPDATE mp3_metadata
						SET track_number = ?
						WHERE id = :id OR file_name = :file_name
					`)
					.run(
						{
							":id": videoInfo.id,
							":file_name": `${videoInfo.id}.mp3`,
						},
						number,
					);
			}
		}
	}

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
