/**
 * Reversible Command History Stack for file-level AST edits.
 * Supports deterministic Undo / Redo and optional coalescing (e.g. rapid slider drags).
 */

export interface HistoryEntry {
  id: string;
  label: string;
  file: string;
  before: string;
  after: string;
  timestamp: number;
  coalesceKey?: string;
}

export class CommandHistory {
  readonly #maxEntries: number;
  #undoStack: HistoryEntry[] = [];
  #redoStack: HistoryEntry[] = [];
  #counter = 0;

  constructor(maxEntries = 100) {
    this.#maxEntries = maxEntries;
  }

  get canUndo(): boolean {
    return this.#undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.#redoStack.length > 0;
  }

  get undoCount(): number {
    return this.#undoStack.length;
  }

  get redoCount(): number {
    return this.#redoStack.length;
  }

  get latest(): HistoryEntry | undefined {
    return this.#undoStack[this.#undoStack.length - 1];
  }

  push(entry: Omit<HistoryEntry, 'id' | 'timestamp'>): HistoryEntry {
    const now = Date.now();
    const prev = this.#undoStack[this.#undoStack.length - 1];

    if (
      entry.coalesceKey &&
      prev &&
      prev.coalesceKey === entry.coalesceKey &&
      prev.file === entry.file &&
      now - prev.timestamp < 800
    ) {
      prev.after = entry.after;
      prev.label = entry.label;
      prev.timestamp = now;
      this.#redoStack = [];
      return prev;
    }

    const record: HistoryEntry = {
      id: `cmd-${++this.#counter}`,
      label: entry.label,
      file: entry.file,
      before: entry.before,
      after: entry.after,
      timestamp: now,
      coalesceKey: entry.coalesceKey,
    };

    this.#undoStack.push(record);
    if (this.#undoStack.length > this.#maxEntries) {
      this.#undoStack.shift();
    }
    this.#redoStack = [];
    return record;
  }

  undo(): HistoryEntry | null {
    const entry = this.#undoStack.pop();
    if (!entry) return null;
    this.#redoStack.push(entry);
    return entry;
  }

  redo(): HistoryEntry | null {
    const entry = this.#redoStack.pop();
    if (!entry) return null;
    this.#undoStack.push(entry);
    return entry;
  }

  clear(): void {
    this.#undoStack = [];
    this.#redoStack = [];
  }
}
