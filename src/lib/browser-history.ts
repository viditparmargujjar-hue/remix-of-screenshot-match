export type HistoryItem = {
  id: string;
  createdAt: number;
  title: string;
  original: Blob;
  processed: Blob;
  width: number;
  height: number;
  quality: string;
};

type AppSettings = { retentionHours: number; quality: "medium" | "high" | "max"; brushSize: number };

const DATABASE_NAME = "image-clear-studio";
const STORE_NAME = "history";
const SETTINGS_KEY = "image-clear-studio-settings";
const DEFAULT_SETTINGS: AppSettings = { retentionHours: 24, quality: "high", brushSize: 24 };

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Local history could not be opened."));
  });
}

export function loadSettings(): AppSettings {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "{}") as Partial<AppSettings>;
    return {
      retentionHours: [24, 72, 168].includes(parsed.retentionHours ?? -1) ? parsed.retentionHours as number : 24,
      quality: parsed.quality === "medium" || parsed.quality === "max" ? parsed.quality : "high",
      brushSize: typeof parsed.brushSize === "number" ? Math.max(8, Math.min(56, parsed.brushSize)) : 24,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings) {
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export async function saveHistory(item: HistoryItem, retentionHours: number) {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(item);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("The result could not be saved."));
  });
  database.close();
  await pruneHistory(retentionHours);
}

export async function readHistory(retentionHours: number): Promise<HistoryItem[]> {
  await pruneHistory(retentionHours);
  const database = await openDatabase();
  const items = await new Promise<HistoryItem[]>((resolve, reject) => {
    const request = database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result as HistoryItem[]);
    request.onerror = () => reject(request.error ?? new Error("Recent edits could not be read."));
  });
  database.close();
  return items.filter((item) => Date.now() - item.createdAt < retentionHours * 60 * 60 * 1000)
    .sort((left, right) => right.createdAt - left.createdAt);
}

export async function pruneHistory(retentionHours: number) {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.getAll();
    request.onsuccess = () => {
      const items = (request.result as HistoryItem[])
        .filter((item) => Date.now() - item.createdAt < retentionHours * 60 * 60 * 1000)
        .sort((left, right) => right.createdAt - left.createdAt)
        .slice(0, 6);
      store.clear();
      items.forEach((item) => store.put(item));
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Local history could not be updated."));
  });
  database.close();
}

export async function clearHistory() {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).clear();
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Local history could not be cleared."));
  });
  database.close();
}