/**
 * Lazy loader for the local `@tailwindcss/browser` v4 runtime (bundled as a separate raw chunk).
 * Keeps the initial web JS bundle lean (`0` bytes upfront) while enabling full offline Tailwind v4
 * utility compilation inside Builder Mode opaque `srcdoc` previews.
 */

let runtimePromise: Promise<string> | null = null;

export function loadTailwindBrowserRuntime(): Promise<string> {
  if (!runtimePromise) {
    runtimePromise = import('@tailwindcss/browser?raw').then(
      (mod) => mod.default,
    );
  }
  return runtimePromise;
}
