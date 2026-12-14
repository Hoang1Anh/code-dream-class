import { powerMonitor } from "electron"
import type { GiaHanResponse, LichHoc, LichHocBuoi, LichHocDaLuu } from "@shared/types"
import { type ApiQltt, LoiApi } from "./api"
import { capNhatTheoServer, hhmm, isoVn, msBayGio, msTuIsoVn } from "./gioChuan"
import { type HoSoMay, luuTru } from "./luuTru"

const PHUT = 60_000
const LAM_MOI_MOI_MS = 3 * 60 * PHUT
const KIEM_TRA_NHAC_MS = 30_000
const GIU_DA_NHAC_MS = 3 * 24 * 60 * PHUT
/** Máy còn dưới bấy nhiêu ngày ghi nhớ thì xin server gia hạn (khớp GIA_HAN_KHI_CON_NGAY ở backend) */
const GIA_HAN_KHI_CON_MS = 60 * 24 * 60 * PHUT

/** Mốc nhắc theo giờ VN: tối hôm trước, sáng hôm học, lúc lớp mở, khi đã vào giờ mà em chưa vào lớp */
const NHAC_TOI_TRUOC = { tu: "18:00", den: "22:30" }
const NHAC_SANG_TU = "07:00"
const NHAC_SANG_TRUOC_GIO_PHUT = 60
const NHAC_MUON_SAU_PHUT = 5

export type LoaiNhac = "toi_truoc" | "sang_nay" | "mo_lop" | "muon"

export interface LoiNhac {
  tieuDe: string
  noiDung: string
  loai: LoaiNhac
  hoSoId: string
}

export interface MoiTruongLich {
  api: ApiQltt
  dsHoSo: () => HoSoMay[]
  /** server báo token không còn hiệu lực (trung tâm gỡ máy, hết hạn, em khác đăng nhập máy này) */
  hetHieuLuc: (hoSoId: string, lyDo: string) => void
  /** đang trong buổi học (đã khoá máy) — không nhắc gì */
  dangHoc: () => boolean
  nhacLich: () => boolean
  hienNhac: (n: LoiNhac) => void
  /** lịch vừa đổi (cập nhật khay hệ thống, giao diện) */
  daDoi: () => void
}

const ngayCua = (iso: string) => iso.slice(0, 10)
const mocVn = (ngay: string, gio: string) => msTuIsoVn(`${ngay}T${gio}:00`)
const ngayTruoc = (ngay: string) => isoVn(msTuIsoVn(`${ngay}T12:00:00`) - 24 * 60 * PHUT).slice(0, 10)
const thuNgay = (ngay: string) => {
  const thu = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"][new Date(`${ngay}T12:00:00Z`).getUTCDay()]
  return `${thu} ${ngay.slice(8, 10)}/${ngay.slice(5, 7)}`
}

/**
 * Thời khoá biểu chạy ngầm: lấy lịch của em đang đăng nhập trên máy (đã học, đang học, sắp học), lưu lại để dùng khi
 * mất mạng, cập nhật khi mở máy / máy thức dậy / sang ngày mới / mỗi 3 giờ, và nhắc em trước giờ học.
 */
export class LichHocNen {
  private lamMoiLuc = 0
  private ngayDaXet = ""
  private dangLamMoi?: Promise<void>

  constructor(private readonly mt: MoiTruongLich) {}

  batDau() {
    setTimeout(() => void this.lamMoi(), 3_000)
    setInterval(() => void this.tick(), KIEM_TRA_NHAC_MS)
    // máy ngủ dậy / mở khoá màn hình: lịch có thể đã cũ
    powerMonitor.on("resume", () => void this.lamMoi())
    powerMonitor.on("unlock-screen", () => {
      if (Date.now() - this.lamMoiLuc > 30 * PHUT) void this.lamMoi()
    })
  }

  lay(hoSoId: string): LichHocDaLuu | null {
    return luuTru.docLich()[hoSoId] ?? null
  }

  /** Hỏi lại server lịch của một (hoặc mọi) hồ sơ. Mất mạng thì giữ lịch đã lưu. */
  lamMoi(hoSoId?: string): Promise<void> {
    if (!hoSoId && this.dangLamMoi) return this.dangLamMoi
    const viec = (async () => {
      const ds = this.mt.dsHoSo().filter((h) => !hoSoId || h.hoSo.id === hoSoId)
      const lich = luuTru.docLich()
      let doi = false
      for (const h of ds) {
        await this.giaHan(h)
        try {
          const batDau = Date.now()
          const kq = await this.mt.api.goi<LichHoc>("GET", "/lich_hoc", undefined, h.token)
          capNhatTheoServer(kq.gio_server, Date.now() - batDau)
          lich[h.hoSo.id] = { ...kq, cap_nhat_luc: Date.now() }
          doi = true
        } catch (e) {
          // mất mạng: dùng lịch đã lưu; token hết hiệu lực: em phải đăng nhập lại
          if (e instanceof LoiApi && e.status === 401) this.mt.hetHieuLuc(h.hoSo.id, e.message)
        }
      }
      // bỏ lịch của hồ sơ đã gỡ khỏi máy
      const conLai = new Set(this.mt.dsHoSo().map((h) => h.hoSo.id))
      for (const id of Object.keys(lich)) {
        if (!conLai.has(id)) {
          delete lich[id]
          doi = true
        }
      }
      if (doi) {
        luuTru.ghiLich(lich)
        this.mt.daDoi()
      }
      if (!hoSoId) this.lamMoiLuc = Date.now()
    })()
    if (!hoSoId) this.dangLamMoi = viec.finally(() => { this.dangLamMoi = undefined })
    return viec
  }

  /** Máy dùng đều thì không phải kích hoạt lại sau 90 ngày: còn dưới 60 ngày thì xin token mới */
  private async giaHan(h: HoSoMay) {
    if (msTuIsoVn(h.hoSo.ghi_nho_den) - msBayGio() > GIA_HAN_KHI_CON_MS) return
    try {
      const kq = await this.mt.api.goi<GiaHanResponse | null>("POST", "/gia_han", undefined, h.token)
      if (!kq) return
      const may = luuTru.docMay()
      luuTru.ghiMay({ ...may, hoSo: may.hoSo.map((x) => (x.hoSo.id === kq.ho_so.id ? { hoSo: kq.ho_so, token: kq.token } : x)) })
      h.token = kq.token
      h.hoSo = kq.ho_so
    } catch {
      // mất mạng / em đã nghỉ học: thử lại lần sau, hết hạn thì app báo kích hoạt lại như cũ
    }
  }

  /** Buổi gần nhất chưa kết thúc của mọi hồ sơ (cho khay hệ thống) */
  buoiKeTiep(): { hoSoId: string; ten: string; buoi: LichHocBuoi } | null {
    const now = msBayGio()
    let tot: { hoSoId: string; ten: string; buoi: LichHocBuoi } | null = null
    for (const h of this.mt.dsHoSo()) {
      for (const b of this.lay(h.hoSo.id)?.buoi ?? []) {
        if (msTuIsoVn(b.ket_thuc) <= now) continue
        if (!tot || msTuIsoVn(b.bat_dau) < msTuIsoVn(tot.buoi.bat_dau)) tot = { hoSoId: h.hoSo.id, ten: h.hoSo.ho_ten, buoi: b }
      }
    }
    return tot
  }

  /** Lớp đang mở mà em chưa vào (khay hệ thống đổi icon) */
  coLopDangCho(): boolean {
    const k = this.buoiKeTiep()
    return !!k && !this.mt.dangHoc() && msBayGio() >= msTuIsoVn(k.buoi.mo_lop_luc) && !k.buoi.vao_luc
  }

  moTaBuoi(b: LichHocBuoi): string {
    const homNay = isoVn().slice(0, 10)
    const ngay = ngayCua(b.bat_dau)
    const khi = ngay === homNay ? "Hôm nay" : ngay === isoVn(msBayGio() + 24 * 60 * PHUT).slice(0, 10) ? "Ngày mai" : thuNgay(ngay)
    return `${khi} ${b.bat_dau.slice(11, 16)} · ${b.ten_lop}`
  }

  // ---------------------------------------------------------------- nhắc

  private async tick() {
    const homNay = isoVn().slice(0, 10)
    if (homNay !== this.ngayDaXet) {
      // sang ngày mới (hoặc lần đầu): lấy lại lịch
      if (this.ngayDaXet) await this.lamMoi()
      this.ngayDaXet = homNay
      this.mt.daDoi()
    } else if (Date.now() - this.lamMoiLuc > LAM_MOI_MOI_MS) {
      await this.lamMoi()
    }
    await this.xetNhac()
  }

  private async xetNhac() {
    if (this.mt.dangHoc() || !this.mt.nhacLich()) return
    const now = msBayGio()
    const daNhac = luuTru.docDaNhac()
    for (const k of Object.keys(daNhac)) if (Date.now() - daNhac[k] > GIU_DA_NHAC_MS) delete daNhac[k]
    const dsHoSo = this.mt.dsHoSo()
    let doi = false

    for (const h of dsHoSo) {
      for (const b of this.lay(h.hoSo.id)?.buoi ?? []) {
        const loai = this.loaiNhac(b, now)
        if (!loai) continue
        const khoa = `${h.hoSo.id}:${b.buoi_hoc_id}:${loai}`
        if (daNhac[khoa]) continue
        if (loai === "muon" || loai === "mo_lop") {
          // hỏi lại server: có thể em đã vào lớp (trên máy khác) — lịch đã lưu chưa biết
          await this.lamMoi(h.hoSo.id)
          const moi = this.lay(h.hoSo.id)?.buoi.find((x) => x.buoi_hoc_id === b.buoi_hoc_id)
          if (!moi || moi.vao_luc || this.mt.dangHoc()) continue
        }
        daNhac[khoa] = Date.now()
        doi = true
        const ten = `${h.hoSo.ho_ten.trim().split(" ").pop() || "Em"} ơi, `
        this.mt.hienNhac({ ...this.noiDungNhac(loai, b, ten), loai, hoSoId: h.hoSo.id })
      }
    }
    if (doi) luuTru.ghiDaNhac(daNhac)
  }

  private loaiNhac(b: LichHocBuoi, now: number): LoaiNhac | null {
    const ngay = ngayCua(b.bat_dau)
    const batDau = msTuIsoVn(b.bat_dau)
    const ketThuc = msTuIsoVn(b.ket_thuc)
    const moLop = msTuIsoVn(b.mo_lop_luc)
    if (b.vao_luc || now >= ketThuc) return null
    if (now >= batDau + NHAC_MUON_SAU_PHUT * PHUT && now < ketThuc - 10 * PHUT) return "muon"
    if (now >= moLop && now < ketThuc) return "mo_lop"
    const sangTu = mocVn(ngay, NHAC_SANG_TU)
    if (now >= sangTu && now < batDau - NHAC_SANG_TRUOC_GIO_PHUT * PHUT) return "sang_nay"
    const homTruoc = ngayTruoc(ngay)
    if (now >= mocVn(homTruoc, NHAC_TOI_TRUOC.tu) && now < mocVn(homTruoc, NHAC_TOI_TRUOC.den)) return "toi_truoc"
    return null
  }

  private noiDungNhac(loai: LoaiNhac, b: LichHocBuoi, goi: string): { tieuDe: string; noiDung: string } {
    const gio = `${b.bat_dau.slice(11, 16)} – ${b.ket_thuc.slice(11, 16)}`
    switch (loai) {
      case "toi_truoc":
        return { tieuDe: `Ngày mai có lớp ${b.ten_lop}`, noiDung: `${goi}ngày mai em học ${b.ten_buoi_hoc}, ${gio}. Nhớ chuẩn bị máy và tai nghe nhé!` }
      case "sang_nay":
        return { tieuDe: `Hôm nay có lớp ${b.ten_lop}`, noiDung: `${goi}hôm nay em học ${b.ten_buoi_hoc}, ${gio}. Lớp mở lúc ${b.mo_lop_luc.slice(11, 16)}.` }
      case "mo_lop":
        return { tieuDe: `Lớp ${b.ten_lop} đã mở`, noiDung: `${goi}lớp bắt đầu lúc ${b.bat_dau.slice(11, 16)}. Bấm vào đây để vào lớp.` }
      case "muon":
        return { tieuDe: `Em chưa vào lớp ${b.ten_lop}`, noiDung: `${goi}lớp đã bắt đầu từ ${b.bat_dau.slice(11, 16)} (bây giờ ${hhmm()}). Bấm vào đây để vào lớp ngay.` }
    }
  }
}
