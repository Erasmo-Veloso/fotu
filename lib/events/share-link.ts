const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function eventShareCode(id: string): string | null {
  if (!uuidPattern.test(id)) return null;
  const hex = id.replace(/-/g, "");
  const bytes = hex.match(/../g)!.map(pair => String.fromCharCode(parseInt(pair, 16))).join("");
  return btoa(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function eventIdFromShareCode(code: string): string | null {
  if (!/^[A-Za-z0-9_-]{22}$/.test(code)) return null;
  try {
    const bytes = atob(code.replace(/-/g, "+").replace(/_/g, "/") + "==");
    const hex = Array.from(bytes, char => char.charCodeAt(0).toString(16).padStart(2, "0")).join("");
    const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    return eventShareCode(id) === code ? id : null;
  } catch { return null; }
}

export function eventSharePath(id: string): string {
  const code = eventShareCode(id);
  return code ? `/e/${code}` : `/evento/${encodeURIComponent(id)}`;
}
