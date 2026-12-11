/** Chỉ cho mở các tên miền trong chính sách (hỗ trợ “*.google.com”). */
export function duocMo(url: string, mau: string[]): boolean {
  let host: string
  try {
    const u = new URL(url)
    if (u.protocol === "about:" || u.protocol === "data:" || u.protocol === "blob:") return true
    if (u.protocol !== "https:" && u.protocol !== "http:") return false
    host = u.hostname.toLowerCase()
  } catch {
    return false
  }
  return mau.some((m) => {
    const p = m.trim().toLowerCase()
    if (p.startsWith("*.")) return host === p.slice(2) || host.endsWith(p.slice(1))
    return host === p
  })
}

export function tenMien(url: string) {
  try {
    return new URL(url).hostname
  } catch {
    return url.slice(0, 80)
  }
}
