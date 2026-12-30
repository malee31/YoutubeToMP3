const path = require("path");
const ffmpeg = require("ffmpeg");
const ProgressBar = require("progress");
const cropSquare = require("../utils/cropSquare");
const { RESULTS_DIR } = require("../constants");

module.exports = function annotateMp3(filePath, metaData) {
	const saveTo = path.resolve(RESULTS_DIR, `${metaData.name}.mp3`);

	return new Promise(async (resolve, reject) => {
		let progressBar = new ProgressBar(" :percent [:bar]", { total: 100 });

		console.log(`Muxing: ${filePath}`);
		console.log(`Muxing: ${metaData.coverLocation}`);

		// TODO: Move the cropping to the image downloading phase and ask if it is desired
		const squarePath = path.resolve(path.dirname(metaData.coverLocation), `square-${path.basename(metaData.coverLocation)}`)
		await cropSquare(metaData.coverLocation, squarePath);

		const ffmpegProcess = await ffmpeg(filePath, { overwrite: true });
		ffmpegProcess
			.setAudioCodec("mp3")
			.addInput(squarePath)
			.addCommand('-map_metadata', '0')
			// Copy the first input file (original audio) into the sole output file
			.addCommand('-map', '0:0')
			// Copy the second input file (thumbnail) into the sole output file
			.addCommand('-map', '1:0')
			// Copy any existing metadata for processing existing MP3s
			.addCommand('-map_metadata', '0')
			.addCommand('-c', 'copy')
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
				resolve(saveTo);
			});

		// Attaching additional/optional metadata
		const checkAndSet = (prop, name) => {
			if(!name) name = prop;
			if(metaData[prop]) ffmpegProcess.addCommand('-metadata', `${name}=${metaData[prop]}`);
		};
		checkAndSet("artist", "author");
		checkAndSet("artist", "composer");
		checkAndSet("artist", "artist");
		checkAndSet("artist", "album_artist");
		checkAndSet("name", "title");
		checkAndSet("album");
		checkAndSet("track_number", "track");
		checkAndSet("genre");
		checkAndSet("year");
		// checkAndSet("grouping");
		// checkAndSet("description");
		// checkAndSet("synopsis");
		// checkAndSet("network");
		// checkAndSet("show");
		// checkAndSet("episode_id");
		// checkAndSet("comment");
		// checkAndSet("copyright");
		// checkAndSet("lyrics");
		return ffmpegProcess
			.save(saveTo);
	});
}
