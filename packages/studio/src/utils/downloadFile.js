// Saves a remote file through a blob URL so the browser uses our filename.
// An error reply (expired or forbidden link) is never saved as the file: like
// a blocked fetch, it opens the URL in a new tab instead.
export async function downloadFile(url, filename) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    // A function lets the caller pick the name from what actually came back.
    anchor.download = typeof filename === "function" ? filename(blob) : filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(blobUrl);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
