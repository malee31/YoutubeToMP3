const path = require("path");
const { Database } = require("node:sqlite");

const database = new Database(path.resolve(__dirname, "../database.sqlite"));
const tagStore = database.createTagStore();

// Synchronously creates all necessary tables on initialization
// A table for caching playlist details. All videos in the playlist may be loaded into the `videos` table
database.exec(`
	CREATE TABLE IF NOT EXISTS playlists (
		id           text PRIMARY KEY,
		channel_id   text     NOT NULL,
		channel_name text     NOT NULL,
		title        text     NOT NULL,
		thumbnail    text     NOT NULL,
		-- Video IDs as a JSON array. They should be used to query the video data from the 'videos' table
		video_ids    text     NOT NULL,
		uploaded_at  DATETIME NOT NULL,
		cached_at    DATETIME NOT NULL
	)
`);

// A table for caching video details
database.exec(`
	CREATE TABLE IF NOT EXISTS videos (
		id           text PRIMARY KEY,
		channel_id   text     NOT NULL,
		channel_name text     NOT NULL,
		title        text     NOT NULL,
		thumbnail    text     NOT NULL,
		uploaded_at  DATETIME NOT NULL,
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

module.exports = {
	database,
	// Docs: https://nodejs.org/api/sqlite.html#class-sqltagstore
	tagStore
};
