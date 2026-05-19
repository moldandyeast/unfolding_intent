const KEY = "anthropic_key";

export function getKey() {
  return localStorage.getItem(KEY) || "";
}

export function setKey(value) {
  const trimmed = (value || "").trim();
  if (!trimmed) {
    clearKey();
    return;
  }
  localStorage.setItem(KEY, trimmed);
}

export function clearKey() {
  localStorage.removeItem(KEY);
}
