/** Return true only when the Vietnamese family-name (first word) is Ngô. */
export function isNgoSurname(fullName: string | null | undefined): boolean {
  const surname = (fullName ?? "").trim().split(/\s+/)[0] ?? "";
  const normalized = surname
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLocaleLowerCase("vi");
  return normalized === "ngo";
}
