import { createHash, createHmac, timingSafeEqual } from "node:crypto"
import { msBayGio } from "./gioChuan"

// Phải khớp backend QLTT: module-khamdoan/backend/app/crud/CdcMa.py
export const BANG_CHU = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
const CUA_SO_KHAN_CAP_GIAY = 6 * 3600

export const chuanHoa = (ma: string) => ma.toUpperCase().replace(/[^0-9A-Z]/g, "")

export function bamMaThoat(ma: string, salt: string): string {
  return createHash("sha256").update(`${salt}:${chuanHoa(ma)}`, "utf8").digest("hex")
}

export function dungMaThoat(ma: string, salt: string, maBam: string): boolean {
  const a = Buffer.from(bamMaThoat(ma, salt))
  const b = Buffer.from(maBam.toLowerCase())
  return a.length === b.length && timingSafeEqual(a, b)
}

export function maKhanCap(khoaHex: string, mayId: string, cuaSo: number): string {
  const digest = createHmac("sha256", Buffer.from(khoaHex, "hex")).update(`${mayId}:${cuaSo}`, "utf8").digest()
  return Array.from(digest.subarray(0, 10), (b) => BANG_CHU[b % 32]).join("")
}

/** Chấp nhận mã của cửa sổ 6 giờ hiện tại và cửa sổ trước đó (như server). */
export function dungMaKhanCap(ma: string, khoaHex?: string, mayId?: string): boolean {
  if (!khoaHex || !mayId) return false
  const cuaSo = Math.floor(msBayGio() / 1000 / CUA_SO_KHAN_CAP_GIAY)
  const nhap = chuanHoa(ma)
  return nhap === maKhanCap(khoaHex, mayId, cuaSo) || nhap === maKhanCap(khoaHex, mayId, cuaSo - 1)
}
