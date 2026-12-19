export const MAX_STORE_BYTES = 14 * 1024 * 1024; // MongoDB documents cap at 16MB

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
  if (state.byteLength > MAX_STORE_BYTES) {
    console.error(
      `Piece ${documentName} is ${state.byteLength} bytes, over the ${MAX_STORE_BYTES / (1024 * 1024)}MB limit; not storing`,
    );
    return;
  }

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
