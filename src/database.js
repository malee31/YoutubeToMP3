const path = require("path");
const { Database } = require("node:sqlite");

const database = new Database(path.resolve(__dirname, "../database.sqlite"));
const tagStore = database.createTagStore();

database.exec(`
  CREATE TABLE IF NOT EXISTS data (
    id INTEGER PRIMARY KEY,
    value TEXT
  )
`);

database.exec("INSERT INTO data (value) VALUES ('hello')");
console.log(tagStore.get`SELECT * FROM data`);

module.exports = {
	database,
	tagStore
};