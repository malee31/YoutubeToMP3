const path = require("path");
const { Database } = require("node:sqlite");

const database = new Database(path.resolve(__dirname, "../database.sqlite"));
const tagStore = database.createTagStore();

// Synchronously creates all necessary tables on initialization
// A table for caching playlist details. All videos in the playlist may be loaded into the `videos` table
database.exec(`
	CREATE TABLE IF NOT EXISTS playlists (
		id           text PRIMARY KEY,
		channel_id   text,
		channel_name text,
		title        text     NOT NULL,
		thumbnail    text,
		-- Video IDs as a JSON array. They should be used to query the video data from the 'videos' table
		video_ids    text     NOT NULL,
		-- The raw JSON payload for reference
		-- The code will try not to depend on this except during development or for safe optional suggestions
		raw          text     NOT NULL,
		cached_at    DATETIME NOT NULL
	)
`);

// A table for caching video details
// The upload date is the only part that may be null when this was cached from a playlist
database.exec(`
	CREATE TABLE IF NOT EXISTS videos (
		id           text PRIMARY KEY,
		channel_id   text     NOT NULL,
		channel_name text     NOT NULL,
		title        text     NOT NULL,
		thumbnail    text,
		uploaded_at  DATETIME,
		cached_at    DATETIME NOT NULL
	)
`);

// A table for remembering your preferred name for an artist based on a channel ID
// This should not be used to remember aggregation channels or repost channels
// This may be used as an artist lookup table for autocomplete if sufficiently small
database.exec(`
	CREATE TABLE IF NOT EXISTS artists (
		id         integer PRIMARY KEY,
		channel_id text UNIQUE NOT NULL,
		name       text
	)
`);

// A table for remembering MP3 metadata so it can be reapplied to a file on a whim
// The id and the mp3 file name are both used in that order to try and locate existing metadata
database.exec(`
	CREATE TABLE IF NOT EXISTS mp3_metadata (
		id             string PRIMARY KEY,
		-- File name within the sources directory
		file_name      text,
		-- File name within the thumbnails directory
		thumbnail_name text,
		name           text,
		artist         text,
		album          text,
		track_number   integer,
		genre          integer,
		year           integer
	)
`);

module.exports = {
	database,
	// Docs: https://nodejs.org/api/sqlite.html#class-sqltagstore
	tagStore
};
