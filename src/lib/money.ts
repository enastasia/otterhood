export function formatUah(kop: number): string {
  if (kop === 0) return "Безкоштовно";
  const uah = (kop / 100).toLocaleString("uk-UA", {
    minimumFractionDigits: kop % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${uah} грн`;
}
