// This function acts as a read-through cache for basic playlist information
const { database, tagStore } = require("../database");
const { parsePlaylistId } = require("@distube/ytdl-core");
const ytdl = require("../utils/ytdl");
const selectBestThumbnail = require("../utils/selectBestThumbnail");

async function getPlaylistMetadata(playlistId, allowFetch = true) {
	const playlist = await tagStore.get`
		SELECT * FROM playlists WHERE id = ${playlistId}
	`;

	if(playlist) return playlist;
	if(!allowFetch) throw new Error("Playlist not cached and getting fresh data is disallowed");

	const playlistInfo = await ytdl.getPlaylist(playlistId);
	if(!playlistInfo) throw new Error("Unable to get playlist info");

	database
		.prepare(`
			INSERT INTO
				playlists (id, channel_id, channel_name, title, thumbnail, video_ids, raw, cached_at)
			VALUES
				(:id, :channel_id, :channel_name, :title, :thumbnail, :video_ids, :raw, CURRENT_TIMESTAMP)
			ON CONFLICT (id) DO UPDATE SET
				channel_id   = :channel_id,
				channel_name = :channel_name,
				title        = :title,
				thumbnail    = :thumbnail,
				video_ids    = :video_ids,
				raw          = :raw,
				cached_at    = CURRENT_TIMESTAMP
	`)
		.run({
			":id": playlistInfo.id,
			":channel_id": playlistInfo.author.id,
			":channel_name": playlistInfo.author.name,
			":title": playlistInfo.title,
			":thumbnail": selectBestThumbnail(playlistInfo.thumbnails),
			":video_ids": JSON.stringify(playlistInfo.videos.map(videoInfo => videoInfo.id)),
			":raw": JSON.stringify(playlistInfo),
		});

	const upsertVideoInfo = database.prepare(`
			INSERT INTO
				videos (id, channel_id, channel_name, title, thumbnail, cached_at)
			VALUES
				(:id, :channel_id, :channel_name, :title, :thumbnail, CURRENT_TIMESTAMP)
			ON CONFLICT (id) DO UPDATE SET
				channel_id   = :channel_id,
				channel_name = :channel_name,
				title        = :title,
				thumbnail    = :thumbnail,
				cached_at    = CURRENT_TIMESTAMP
	`);
	for(const videoInfo of playlistInfo.videos) {
		upsertVideoInfo.run({
			":id": videoInfo.id,
			":channel_id": videoInfo.author.id,
			":channel_name": videoInfo.author.name,
			":title": videoInfo.title,
			":thumbnail": selectBestThumbnail(videoInfo.thumbnails),
		});
	}

	return getPlaylistMetadata(playlistId, false);
}

module.exports = async function getPlaylist(playlistIdentifier) {
	const playlistId = parsePlaylistId(playlistIdentifier);

	const playlist = await getPlaylistMetadata(playlistId);
	if(!playlist) return null;

	const playlistInfo = {
		...playlist,
		videos: []
	};

	playlistInfo.videos = [...(
		tagStore
			.all`
				SELECT *
				FROM videos
				WHERE id IN (
					SELECT value FROM json_each(${playlist.video_ids})
				)
			`
	)];
	// Redundant info
	delete playlistInfo["video_ids"];

	return playlistInfo;
}
