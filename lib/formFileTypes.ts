export const FILE_TYPES = [
  { id: "png", label: "PNG", accept: ".png,image/png" },
  { id: "jpg", label: "JPG", accept: ".jpg,.jpeg,image/jpeg" },
  { id: "gif", label: "GIF", accept: ".gif,image/gif" },
  { id: "svg", label: "SVG", accept: ".svg,image/svg+xml" },
  { id: "webp", label: "WEBP", accept: ".webp,image/webp" },
  { id: "pdf", label: "PDF", accept: ".pdf,application/pdf" },
  { id: "pptx", label: "PPTX", accept: ".ppt,.pptx" },
  { id: "mp4", label: "MP4", accept: ".mp4,video/mp4" },
  { id: "mov", label: "MOV", accept: ".mov,video/quicktime" },
  { id: "mp3", label: "MP3", accept: ".mp3,audio/mpeg" },
  { id: "wav", label: "WAV", accept: ".wav,audio/wav" },
  { id: "zip", label: "ZIP", accept: ".zip,application/zip" },
] as const;

const FILE_TYPE_IDS = new Set<string>(FILE_TYPES.map(({ id }) => id));

/** Retains supported type IDs, including an explicit empty selection (any file). */
export function normalizeFileTypes(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return [...new Set(value.filter((id): id is string => typeof id === "string" && FILE_TYPE_IDS.has(id)))];
}
