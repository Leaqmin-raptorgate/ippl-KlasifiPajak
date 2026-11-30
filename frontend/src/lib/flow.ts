/** Helpers for safe in-app redirects and one-time email links. */
export function safeDestination(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  )
    return "/dasbor";
  if (["/", "/masuk", "/profil", "/verifikasi-surel", "/atur-ulang"].includes(value.split("?")[0]!))
    return "/dasbor";
  return value;
}

export function tokenFromLocation(hash: string, search: string): string {
  return (
    new URLSearchParams(hash.replace(/^#/, "")).get("token") ||
    new URLSearchParams(search).get("token") ||
    ""
  );
}
