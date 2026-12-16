import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { app, safeStorage } from "electron"
import type { CaiDatMay, HoSoRead, LichHocDaLuu, VaoLopResponse } from "@shared/types"

export interface HoSoMay {
  hoSo: HoSoRead
  token: string
}

export interface DuLieuMay {
  mayId?: string
  khoaKhanCap?: string
  /** Mỗi máy chỉ một học sinh đăng nhập: mảng 0 hoặc 1 phần tử (giữ dạng mảng để đọc được file bản cũ) */
  hoSo: HoSoMay[]
}

/** Buổi đang khoá máy — app bị tắt/mất điện mở lại vẫn khoá tiếp */
export interface PhienDangHoc {
  hoSoId: string
  vaoLop: VaoLopResponse
  thuMucLamBai: string
  khongKhoa: boolean
  batDauMs: number
}

/** Tài khoản giáo viên đăng nhập trên máy (chế độ giáo viên) */
export interface PhienGvLuu {
  tenDangNhap: string
  accessToken: string
  refreshToken?: string | null
  quyen: string[]
}

export interface YeuCauCho {
  duong: string
  body: unknown
  token: string
}

/** Lưu file trong thư mục userData, mã hoá bằng safeStorage (DPAPI / Keychain / libsecret). */
function file(ten: string) {
  const dir = app.getPath("userData")
  mkdirSync(dir, { recursive: true })
  return join(dir, ten)
}

function doc<T>(ten: string, macDinh: T): T {
  const duong = file(ten)
  if (!existsSync(duong)) return macDinh
  try {
    const raw = readFileSync(duong)
    const text = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString("utf8")
    return JSON.parse(text) as T
  } catch {
    return macDinh
  }
}

function ghi(ten: string, giaTri: unknown) {
  const text = JSON.stringify(giaTri)
  const data = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(text) : Buffer.from(text, "utf8")
  const tam = `${file(ten)}.tmp`
  writeFileSync(tam, data)
  renameSync(tam, file(ten))
}

export const luuTru = {
  /** File gốc (bản cũ có thể còn nhiều hồ sơ) — chỉ dùng lúc khởi động để dọn về một hồ sơ */
  docMayGoc: () => doc<DuLieuMay>("may.dat", { hoSo: [] }),
  /** Máy chỉ giữ hồ sơ (token) của lần đăng nhập cuối cùng */
  docMay: (): DuLieuMay => {
    const d = doc<DuLieuMay>("may.dat", { hoSo: [] })
    return { ...d, hoSo: (d.hoSo ?? []).slice(0, 1) }
  },
  docHoSo: (): HoSoMay | undefined => luuTru.docMay().hoSo[0],
  ghiMay: (d: DuLieuMay) => ghi("may.dat", d),
  docPhien: () => doc<PhienDangHoc | null>("phien.dat", null),
  ghiPhien: (p: PhienDangHoc) => ghi("phien.dat", p),
  xoaPhien: () => rmSync(file("phien.dat"), { force: true }),
  docHangDoi: () => doc<YeuCauCho[]>("hang_doi.dat", []),
  ghiHangDoi: (q: YeuCauCho[]) => ghi("hang_doi.dat", q),
  docCaiDat: (): CaiDatMay => ({ chayNen: true, nhacLich: true, ...doc<Partial<CaiDatMay>>("cai_dat.dat", {}) }),
  ghiCaiDat: (c: CaiDatMay) => ghi("cai_dat.dat", c),
  /** Lịch học theo hồ sơ */
  docLich: () => doc<Record<string, LichHocDaLuu>>("lich.dat", {}),
  ghiLich: (l: Record<string, LichHocDaLuu>) => ghi("lich.dat", l),
  /** Các lời nhắc đã hiện (khoá -> lúc hiện), để mở lại máy không nhắc trùng */
  docDaNhac: () => doc<Record<string, number>>("da_nhac.dat", {}),
  ghiDaNhac: (d: Record<string, number>) => ghi("da_nhac.dat", d),
  docGv: () => doc<PhienGvLuu | null>("giao_vien.dat", null),
  ghiGv: (p: PhienGvLuu) => ghi("giao_vien.dat", p),
  xoaGv: () => rmSync(file("giao_vien.dat"), { force: true }),
}
