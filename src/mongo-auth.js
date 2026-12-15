
import {
  BufferJSON,
  initAuthCreds,
  proto
} from "@whiskeysockets/baileys";

import { getDatabase } from "./database.js";

let indexPromise;

async function getAuthCollection() {
  const collection = getDatabase().collection("whatsapp_auth");

  if (!indexPromise) {
    indexPromise = collection.createIndex(
      { userId: 1, type: 1, keyId: 1 },
      { unique: true }
    ).catch(error => {
      indexPromise = null;
      throw error;
    });
  }

  await indexPromise;
  return collection;
}

function serialize(value) {
  return JSON.stringify(value, BufferJSON.replacer);
}

function deserialize(value) {
  return JSON.parse(value, BufferJSON.reviver);
}

export async function useMongoAuthState(userId) {
  const id = String(userId);
  const collection = await getAuthCollection();

  const credsDoc = await collection.findOne({
    userId: id,
    type: "creds",
    keyId: "main"
  });

  const creds = credsDoc
    ? deserialize(credsDoc.data)
    : initAuthCreds();

  const keys = {
    get: async (type, ids) => {
      const documents = await collection.find({
        userId: id,
        type,
        keyId: { $in: ids }
      }).toArray();

      const stored = new Map(
        documents.map(doc => [
          doc.keyId,
          deserialize(doc.data)
        ])
      );

      const result = {};

      for (const keyId of ids) {
        let value = stored.get(keyId) ?? null;

        if (type === "app-state-sync-key" && value) {
          value = proto.Message.AppStateSyncKeyData.fromObject(value);
        }

        result[keyId] = value;
      }

      return result;
    },

    set: async data => {
      const operations = [];

      for (const type of Object.keys(data)) {
        const entries = data[type] || {};

        for (const keyId of Object.keys(entries)) {
          const value = entries[keyId];

          if (value) {
            operations.push({
              updateOne: {
                filter: {
                  userId: id,
                  type,
                  keyId
                },
                update: {
                  $set: {
                    data: serialize(value)
                  }
                },
                upsert: true
              }
            });
          } else {
            operations.push({
              deleteOne: {
                filter: {
                  userId: id,
                  type,
                  keyId
                }
              }
            });
          }
        }
      }

      if (operations.length) {
        await collection.bulkWrite(operations, {
          ordered: false
        });
      }
    }
  };

  const saveCreds = async () => {
    await collection.updateOne(
      {
        userId: id,
        type: "creds",
        keyId: "main"
      },
      {
        $set: {
          data: serialize(creds)
        }
      },
      { upsert: true }
    );
  };

  return {
    state: {
      creds,
      keys
    },
    saveCreds
  };
}

export async function listSavedWhatsAppUserIds() {
  const collection = await getAuthCollection();

  return collection.distinct("userId", {
    type: "creds",
    keyId: "main"
  });
}

/* DELETE ONE USER'S WHATSAPP SESSION */

export async function deleteMongoAuthState(userId) {
  const id = String(userId);
  const collection = await getAuthCollection();

  const result = await collection.deleteMany({
    userId: id
  });

  console.log(
    `🗑️ WhatsApp auth removed for user ${id}: ${result.deletedCount} records`
  );

  return result.deletedCount;
}
