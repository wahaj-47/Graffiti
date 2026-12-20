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
import { assertDatabaseConnected, isOversized, readGridFS, storeGridFS, storePiece } from "./persistence";

declare module "react-router" {
  interface AppLoadContext {}
}

const app = express();

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");

const client = mongoose.createConnection(process.env.DATABASE_URL);
client.model("Piece", pieceSchema);

// Serialized persistence writes per document — see storePiece().
const writeQueue = new Map<string, Promise<unknown>>();

const hocuspocus = new Hocuspocus({
  name: "piece:hocuspocus",
  extensions: [
    new Database({
      fetch: async ({ documentName }) => {
        assertDatabaseConnected(client);

        return DatabaseContext.run(client, async () => {
          const doc = await piece.read(documentName);
          if (!doc) return null;

          if (doc.yDocStorage === "gridfs") return readGridFS(documentName);

          const { yDoc } = doc;
          if (yDoc.length === 0) return null;

          return yDoc;
        });
      },
      store: async ({ documentName, state }) => {
        await storePiece(
          documentName,
          state,
          () =>
            DatabaseContext.run(client, () =>
              isOversized(state)
                ? storeGridFS(documentName, state)
                // shortcut: shrink below the threshold leaves an orphaned GridFS file;
                // add cleanup if shrink-after-oversized becomes common
                : piece.update(documentName, { yDoc: state, yDocStorage: null }),
            ),
          writeQueue,
        );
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
