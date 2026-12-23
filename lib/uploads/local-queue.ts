export type LocalUpload = {
  id: string;
  eventId: string;
  file: File;
  assetId?: string;
  sourceId?: string;
  state: "waiting" | "uploading" | "done" | "failed";
  error?: string;
};

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("fotu-uploads", 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      const store = db.objectStoreNames.contains("uploads")
        ? request.transaction!.objectStore("uploads")
        : db.createObjectStore("uploads", { keyPath: "id" });
      if (!store.indexNames.contains("eventId")) store.createIndex("eventId", "eventId");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Feche outras páginas do Fotu e tente novamente."));
  });
}

export async function saveUploads(items: LocalUpload[]): Promise<void> {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("uploads", "readwrite");
      for (const item of items) tx.objectStore("uploads").put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export async function pendingUploads(eventId: string): Promise<LocalUpload[]> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("uploads").objectStore("uploads").index("eventId").getAll(eventId);
      request.onsuccess = () => resolve((request.result as LocalUpload[]).filter(item => item.state !== "done")
        .map(item => ({ ...item, state: item.state === "uploading" ? "waiting" : item.state })));
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export async function removeUpload(id: string): Promise<void> {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("uploads", "readwrite");
      tx.objectStore("uploads").delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}
