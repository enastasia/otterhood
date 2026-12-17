const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const UK = /^(\d{2})\.(\d{2})\.(\d{4})$/;
const SEPARATOR = /[.,/\-:\s]$/;

export function isoToUk(value: string): string {
  const m = ISO.exec(value);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : value;
}

function isRealDate(y: number, m: number, d: number): boolean {
  const probe = new Date(Date.UTC(y, m - 1, d));
  return (
    probe.getUTCFullYear() === y &&
    probe.getUTCMonth() === m - 1 &&
    probe.getUTCDate() === d
  );
}

function ukToIso(text: string): string {
  const m = UK.exec(text);
  if (!m) return text;
  const real = isRealDate(Number(m[3]), Number(m[2]), Number(m[1]));
  return real ? `${m[3]}-${m[2]}-${m[1]}` : text;
}

function padLastGroup(raw: string): string {
  if (!SEPARATOR.test(raw)) return raw;
  return raw.replace(/(^|\D)(\d)\D$/, "$10$2");
}

export function readDateInput(raw: string): string {
  const text = raw.trim();
  if (ISO.test(text)) return ukToIso(isoToUk(text));
  const digits = padLastGroup(raw).replace(/\D/g, "").slice(0, 8);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)];
  return ukToIso(parts.filter(Boolean).join("."));
}

export function readTimeInput(raw: string): string {
  const digits = padLastGroup(raw).replace(/\D/g, "").slice(0, 4);
  return [digits.slice(0, 2), digits.slice(2)].filter(Boolean).join(":");
}

export const isDateValue = (value: string): boolean => ISO.test(value);

export const isTimeValue = (value: string): boolean =>
  /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
