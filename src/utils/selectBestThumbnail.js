module.exports = function selectBestThumbnail(thumbnails) {
	if(!thumbnails?.length) return null;

	return thumbnails.reduce(
		// Get the largest/highest quality thumbnail
		(previous, next) => previous.width < next.width ? next : previous
	).url;
}
