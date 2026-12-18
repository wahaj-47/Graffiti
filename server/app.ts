import "react-router";
import { createRequestHandler } from "@react-router/express";
import express from "express";
import mongoose from "mongoose";
import { pieceSchema } from "database/schema";
import { DatabaseContext } from "database/context";
import { Database } from "@hocuspocus/extension-database";
import piece from "database/services/Piece";

import { Hocuspocus } from "@hocuspocus/server";
import { pieceRouter } from "socket/piece";

declare module "react-router" {
  interface AppLoadContext {}
}

const app = express();

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

const client = mongoose.createConnection(process.env.DATABASE_URL);
client.model("Piece", pieceSchema);

// Serialize persistence writes per document so an older state can never finish
// after a newer one and overwrite it.
const writeQueue = new Map<string, Promise<unknown>>();

const hocuspocus = new Hocuspocus({
  name: "piece:hocuspocus",
  extensions: [
    new Database({
      fetch: async ({ documentName }) => {
        if (client.readyState !== 1) {
          // Returning null would serve an empty document, and the client's
          // first store would then overwrite the real piece with it.
          throw new Error("Database not connected");
        }

        return DatabaseContext.run(client, async () => {
          const doc = await piece.read(documentName);
          if (!doc) return null;

          const { yDoc } = doc;
          if (yDoc.length === 0) return null;

          return yDoc;
        });
      },
      store: async ({ documentName, state }) => {
        const MAX_BYTES = 14 * 1024 * 1024; // MongoDB documents cap at 16MB
        if (state.byteLength > MAX_BYTES) {
          // Never throw from here: Hocuspocus rethrows store-hook rejections
          // and the rejection escapes as unhandled, crashing the process.
          console.error(
            `Piece ${documentName} is ${state.byteLength} bytes, over the 14MB limit; not storing`,
          );
          return;
        }

        const write = () =>
          DatabaseContext.run(client, () => piece.update(documentName, { yDoc: state }));
        const previous = writeQueue.get(documentName);
        const current = (previous ? previous.catch(() => {}) : Promise.resolve()).then(write);
        writeQueue.set(documentName, current);
        try {
          await current;
        } catch (error) {
          console.error(`Failed to store piece ${documentName}`, error);
        } finally {
          if (writeQueue.get(documentName) === current) writeQueue.delete(documentName);
        }
      },
    }),
  ],
  onConfigure: async () => {
    console.log(`Server configured - Connections: ${hocuspocus.getConnectionsCount()}`);
  },
  connected: async () => {
    console.log(`Connection established - Connections: ${hocuspocus.getConnectionsCount()}`);
  },
});

app.use((_, __, next) => DatabaseContext.run(client, next));

app.use("/join", pieceRouter(hocuspocus));

app.use(
  createRequestHandler({
    build: () => import("virtual:react-router/server-build"),
    getLoadContext() {
      return {
        piece,
      };
    },
  }),
);

export { app };
