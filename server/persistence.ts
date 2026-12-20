import { GridFSBucket, type ObjectId } from "mongodb"; // shortcut: mongoose doesn't export GridFSBucket; mongodb is a hoisted transitive dep of mongoose
import { database } from "database/context";
import piece from "database/services/Piece";

export const MAX_STORE_BYTES = 14 * 1024 * 1024; // MongoDB documents cap at 16MB

export function isOversized(state: Uint8Array): boolean {
  return state.byteLength > MAX_STORE_BYTES;
}

const BUCKET_NAME = "ydocs";

function bucket() {
  // Connection.db is typed `Db | undefined`; the caller runs inside DatabaseContext
  // with a live connection, so the assertion holds.
  return new GridFSBucket(database().db!, { bucketName: BUCKET_NAME });
}

/** Refuse to serve from a half-open connection: returning null would hand the
 *  client an empty document, and its first store would overwrite the real piece. */
export function assertDatabaseConnected(client: { readyState: number }): void {
  if (client.readyState !== 1) {
    throw new Error("Database not connected");
  }
}

/**
 * Persist one document state, serialized per document so an older state can
 * never finish after a newer one and overwrite it. Never throws: Hocuspocus
 * rethrows store-hook rejections and the rejection escapes as unhandled,
 * crashing the process.
 */
export async function storePiece(
  documentName: string,
  state: Uint8Array,
  write: () => Promise<unknown>,
  writeQueue: Map<string, Promise<unknown>>,
): Promise<void> {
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
}

/** Uploads the buffer, replacing any previous file, then marks the piece.
 *  Upload BEFORE the marker: a marker pointing at a missing file makes the piece unreadable. */
export async function storeGridFS(documentName: string, state: Uint8Array): Promise<void> {
  const gfs = bucket();
  // mongodb 6's bucket.drop() removes the entire bucket; delete prior same-name files instead.
  // Collect the old ids first, upload, then delete: a failed upload leaves the old file
  // fetchable, and openDownloadStreamByName picks the newest file so a transient duplicate is harmless.
  const oldIds: ObjectId[] = [];
  for await (const file of gfs.find({ filename: documentName })) {
    oldIds.push(file._id);
  }
  await new Promise<void>((resolve, reject) => {
    const stream = gfs.openUploadStream(documentName);
    stream.on("error", reject);
    stream.on("finish", () => resolve());
    stream.end(Buffer.from(state));
  });
  for (const id of oldIds) await gfs.delete(id);
  await piece.update(documentName, { yDoc: Buffer.alloc(0), yDocStorage: "gridfs" });
}

/** Downloads the buffer. Throws on any error — never resolves to something fetchable-as-null. */
export async function readGridFS(documentName: string): Promise<Buffer> {
  const gfs = bucket();
  return await new Promise<Buffer>((resolve, reject) => {
    const stream = gfs.openDownloadStreamByName(documentName);
    const chunks: Buffer[] = [];
    stream.on("data", (chunk: Buffer) => chunks.push(chunk));
    stream.on("error", reject);
    stream.on("finish", () => resolve(Buffer.concat(chunks)));
  });
}
