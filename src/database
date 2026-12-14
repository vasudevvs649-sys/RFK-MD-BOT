
import { MongoClient } from "mongodb";

let client;
let database;

export async function connectDatabase(uri) {
  if (!uri) {
    throw new Error("MONGODB_URI is missing.");
  }

  client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 10000
  });

  await client.connect();
  database = client.db(
    process.env.MONGODB_DB || "rfk_md"
  );

  await database.command({ ping: 1 });

  console.log("✅ MongoDB connected!");
  return database;
}

export function getDatabase() {
  if (!database) {
    throw new Error("MongoDB is not connected.");
  }

  return database;
}

export async function closeDatabase() {
  if (client) {
    await client.close();
    client = undefined;
    database = undefined;
  }
}
