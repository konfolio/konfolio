export const digits = (v: string) => v.replace(/\D/g, "");

export const formatCardNumber = (v: string) =>
  digits(v).slice(0, 19).replace(/(\d{4})(?=\d)/g, "$1 ");

export const formatCvv = (v: string) => digits(v).slice(0, 4);

export const formatExpiry = (v: string) => {
  const d = digits(v).slice(0, 6);
  return d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d;
};

/** "MM / YYYY", not in the past */
export function isValidExpiry(v: string) {
  const m = /^(\d{2}) \/ (\d{4})$/.exec(v);
  if (!m) return false;
  const month = Number(m[1]);
  const year = Number(m[2]);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
}