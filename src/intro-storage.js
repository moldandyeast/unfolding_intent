const KEY = "intent_unfold_intro_seen";

export function getIntroSeen() {
  return localStorage.getItem(KEY) === "true";
}

export function markIntroSeen() {
  localStorage.setItem(KEY, "true");
}
