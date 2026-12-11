/**
 * Giờ Việt Nam theo đồng hồ server (bù lệch giờ máy học sinh).
 * Chuỗi trả về dạng "YYYY-MM-DDTHH:mm:ss" không múi giờ — đúng định dạng backend lưu.
 */
const VN_MS = 7 * 3600 * 1000
let lechMs = 0

export const msBayGio = () => Date.now() + lechMs

export function isoVn(ms = msBayGio()): string {
  return new Date(ms + VN_MS).toISOString().slice(0, 19)
}

/** "2026-11-27T19:30:00" (giờ VN) -> epoch ms */
export function msTuIsoVn(iso: string): number {
  return Date.parse(`${iso.slice(0, 19)}Z`) - VN_MS
}

export function hhmm(ms = msBayGio()): string {
  return isoVn(ms).slice(11, 16)
}

export function capNhatTheoServer(gioServerIso: string, thoiGianGoiMs: number) {
  if (thoiGianGoiMs > 3000) return
  lechMs = msTuIsoVn(gioServerIso) - (Date.now() - thoiGianGoiMs / 2)
}
