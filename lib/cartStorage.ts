export type StoredCartLine = {
  key: string;
  name: string;
  price: number;
  detail?: string;
};

const KEY = "konfolio:cart";

function isLine(x: unknown): x is StoredCartLine {
  if (!x || typeof x !== "object") return false;
  const l = x as Record<string, unknown>;
  return typeof l.key === "string" && typeof l.name === "string" && typeof l.price === "number";
}

export function saveCart(lines: StoredCartLine[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    // Storage unavailable (private mode, etc.)
  }
}

export function loadCart(): StoredCartLine[] {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isLine) : [];
  } catch {
    return [];
  }
}

export function clearCart() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
}