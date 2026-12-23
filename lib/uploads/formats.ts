export const IMAGE_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif",
  ".heic": "image/heic", ".heif": "image/heif",
  ".dng": "image/x-adobe-dng", ".cr2": "image/x-canon-cr2", ".cr3": "image/x-canon-cr3",
  ".nef": "image/x-nikon-nef", ".arw": "image/x-sony-arw",
};

const previewTypes = new Set([
  "image/heic", "image/heif", "image/x-adobe-dng", "image/x-canon-cr2",
  "image/x-canon-cr3", "image/x-nikon-nef", "image/x-sony-arw",
]);

export function imageTypeForName(name: string): string | undefined {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? undefined : IMAGE_TYPES[name.slice(dot).toLowerCase()];
}

export function needsImagePreview(contentType: string): boolean {
  return previewTypes.has(contentType);
}

export function displayObjectKey(key: string, contentType: string): string {
  return needsImagePreview(contentType) ? `${key}.preview.jpg` : key;
}
