# YouTube to MP3 Converter
Easily convert videos from YouTube into MP3s, complete with song titles, artist names, and cover photos embedded into the metadata using ID3v2 (Version 3)

> Note:  
> YTDL (and this project by extension) is meant for non-copyrighted material so try this script out on NoCopyrightSounds or some content that you own or have permission to download from


# How To Use
Simply copy this project into a folder by downloading it as a zip file or using git and run `npm install`.  
After the dependencies finish installing, run `npm run start` and follow the prompts!  

# Features
* Downloading single videos
* Downloading subsets or entire playlists
* Caching downloads and metadata for redownloads
* Persisting MP3 metadata from prompts in a simple SQLite3 database
* Setting arbitrary MP3 cover photos or utilizing the upscaled thumbnail image as a cover photo
* Automatic cover photo cropping

# Reading Metadata
This project also includes a `probe.js` script for checking the existing metadata of an MP3 file.  
To use it, run `node probe.js` and select your MP3 file.

In the future, this script will also allow importing arbitrary MP3 files for editing.
