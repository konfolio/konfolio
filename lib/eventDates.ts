export function formatEventDate(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function formatEventDateRange(start: string, end?: string | null) {
  if (!end || end === start) return formatEventDate(start);

  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return `${start} - ${end}`;

  const startMonth = new Date(sy, sm - 1, sd).toLocaleDateString("en-US", { month: "long" });
  const endMonth = new Date(ey, em - 1, ed).toLocaleDateString("en-US", { month: "long" });

  if (sy === ey && sm === em) return `${startMonth} ${sd} - ${ed} ${ey}`;
  if (sy === ey) return `${startMonth} ${sd} - ${endMonth} ${ed} ${ey}`;
  return `${startMonth} ${sd} ${sy} - ${endMonth} ${ed} ${ey}`;
}