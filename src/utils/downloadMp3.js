const fs = require("fs");
const path = require("path");
const ffmpeg = require("ffmpeg");
const ProgressBar = require("progress");
const { chooseFormat, Quality } = require("@distube/ytdl-core");
const ytdl = require("./ytdl");
const { SOURCES_DIR } = require("../constants");

function convertToMp3(inputFile, outputPath) {
	const progressBar = new ProgressBar(" :percent [:bar]", { total: 100 });
	return new Promise(async (resolve, reject) => {
		const ffmpegProcess = await ffmpeg(inputFile);
		ffmpegProcess
			.setAudioCodec("mp3")
			.addCommand('-map', '0:0')
			.addCommand('-id3v2_version', '3')
			.on("error", err => {
				console.log("Something went wrong while converting to MP3");
				reject(err);
			})
			.on("progress", progressData => {
				progressBar.update(Math.ceil(progressData.percent) / 100);
			})
			.on("end", () => {
				console.log('========== Converted ==========');
				resolve(outputPath);
			});

		return ffmpegProcess.save(outputPath);
	});
}

// Handles downloading a video from its metadata into a file and converting it into a mp3 file
module.exports = async function downloadMp3(info) {
	const format = chooseFormat(info.formats, {
		quality: Quality.HighestAudio,
		// Setting these additional filters is preferable, but fails for certain videos
		filter: {
			// hasVideo: false,
			// hasAudio: true,
			// audioCodec: "opus"
		}
	});
	const ytDownloadPath = path.resolve(SOURCES_DIR, `original-${info.videoDetails.id}.${format.container}`);

	await new Promise((resolve, reject) => {
		console.log("Initializing Download");

		const youtubeDownload = ytdl.download(info.videoDetails.url, {
			format: format,
			onProgress: ({ downloaded, total }) => {
				const progressBar = new ProgressBar(" :percent [:bar] (:current/:total bytes)", {
					total: Number(total)
				});

				progressBar.tick(downloaded);
			},
			onRetry: ({ attempt, reason }) => {
				console.log(`Retry #${attempt}: ${reason}`);
			}
		});

		youtubeDownload.on("error", err => {
			console.warn("Something went wrong while downloading video");
			reject(err);
		});

		youtubeDownload.on("close", () => {
			console.log("YouTube Download Complete");
			resolve(ytDownloadPath);
		});

		youtubeDownload.pipe(fs.createWriteStream(ytDownloadPath));
	});

	return convertToMp3(ytDownloadPath, path.resolve(SOURCES_DIR, `${info.videoDetails.id}.mp3`));
}
