import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { app } from "electron"

export interface CauHinh {
  apiBaseUrl: string
  cdojUrl: string
  nhipGiay: number
  /** --khong-khoa: chỉ để phát triển/kiểm thử, không khoá máy */
  khongKhoa: boolean
}

export function docCauHinh(): CauHinh {
  const macDinh = { apiBaseUrl: "https://classapi.codedream.edu.vn", cdojUrl: "https://oj.codedream.edu.vn", nhipGiay: 10 }
  const duong = app.isPackaged ? join(process.resourcesPath, "config.json") : join(app.getAppPath(), "config.json")
  const tuFile = existsSync(duong) ? JSON.parse(readFileSync(duong, "utf8")) : {}
  const ch = { ...macDinh, ...tuFile, khongKhoa: process.argv.includes("--khong-khoa") }
  // Bản cài thật: token máy và mã kích hoạt không được đi qua http (trừ máy chủ trong mạng nội bộ lúc thử)
  if (app.isPackaged && !/^https:\/\//.test(ch.apiBaseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(ch.apiBaseUrl)) {
    ch.apiBaseUrl = macDinh.apiBaseUrl
  }
  // --khong-khoa chỉ dùng khi phát triển: bản cài thật bỏ qua để em không tự chạy app ở chế độ không khoá
  if (app.isPackaged) ch.khongKhoa = false
  return ch
}
