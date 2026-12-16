import type { WebContents } from "electron"
import type { HeDieuHanh, NhipResponse, SuKienMay, ThongBaoPhien, TrangThaiPhien } from "@shared/types"
import { type ApiQltt, LoiApi } from "./api"
import { GiamSatMeet } from "./giamSatMeet"
import { GiamSatThuMuc } from "./giamSatThuMuc"
import { capNhatTheoServer, hhmm, isoVn, msBayGio, msTuIsoVn } from "./gioChuan"
import { BoKhoaMay } from "./khoaMay/BoKhoaMay"
import type { ViPham } from "./khoaMay/chung"
import { dungMaKhanCap, dungMaThoat } from "./maBaoMat"
import { type PhienDangHoc, type YeuCauCho, luuTru } from "./luuTru"
import { capNhatTuKhoiDong } from "./tuKhoiDong"

const SO_LAN_SAI_TOI_DA = 5
const KHOA_NHAP_MS = 60_000

export interface MoiTruongPhien {
  api: ApiQltt
  token: string
  nhipGiay: number
  cdojUrl: string
  khoaKhanCap?: string
  mayId?: string
  pidCuaApp: () => number[]
  /** webview đang mở Google Meet */
  layMeet: () => WebContents | undefined
  guiGiaoDien: (tb: ThongBaoPhien) => void
  veLopHoc: () => void
  /** đã mở khoá: main thoát kiosk, quay về màn hình vào lớp */
  daKetThuc: () => void
}

/**
 * Một buổi học đang khoá máy: gửi nhịp + sự kiện (có hàng đợi khi mất mạng), nhận lệnh GV,
 * kiểm tra mã thoát / mã khẩn cấp offline, tự mở khoá khi hết giờ hoặc mất mạng quá lâu.
 */
export class PhienHoc {
  private khoa?: BoKhoaMay
  private thuMuc?: GiamSatThuMuc
  private meet?: GiamSatMeet
  private hen?: NodeJS.Timeout
  private hangDoi: SuKienMay[] = []
  private ketNoi = true
  private matMangTu?: number
  private ideBiKhoa = false
  private soLanSai = 0
  private khoaNhapDen = 0
  private daXong = false

  constructor(readonly phien: PhienDangHoc, private readonly mt: MoiTruongPhien) {}

  get trangThai(): TrangThaiPhien {
    return {
      vaoLop: this.phien.vaoLop, thuMucLamBai: this.phien.thuMucLamBai, khongKhoa: this.phien.khongKhoa,
      ketNoi: this.ketNoi, ideBiKhoa: this.ideBiKhoa, cdojUrl: this.mt.cdojUrl,
      heDieuHanh: (process.platform === "win32" ? "windows" : process.platform === "darwin" ? "mac" : "linux") as HeDieuHanh,
    }
  }

  async batDau(tiepTuc: boolean) {
    luuTru.ghiPhien(this.phien)
    if (tiepTuc) this.ghi("can_thiep", "App bị tắt giữa giờ học và đã tự mở lại")
    if (!this.phien.khongKhoa) {
      capNhatTuKhoiDong(true)
      this.khoa = new BoKhoaMay({
        chinhSach: this.phien.vaoLop.chinh_sach,
        thuMucLamBai: this.phien.thuMucLamBai,
        pidCuaApp: this.mt.pidCuaApp,
        onViPham: (v) => this.xuLyViPham(v),
        onPhaiVeLop: () => this.mt.veLopHoc(),
        tatImLangLanDau: !tiepTuc,
      })
      try {
        await this.khoa.batDau()
      } catch (e) {
        this.ghi("can_thiep", `Không bật được khoá máy: ${(e as Error).message}`)
      }
      if (this.phien.vaoLop.chinh_sach.khoa_ide_ngoai_thu_muc) {
        this.thuMuc = new GiamSatThuMuc(this.phien.thuMucLamBai, (duong) => this.ngoaiThuMuc(duong))
        this.thuMuc.batDau()
      }
    }
    this.meet = new GiamSatMeet(this.mt.layMeet, this.phien.vaoLop.ma_meet, (loai, noiDung, duLieu) =>
      this.ghi(loai, noiDung, duLieu), this.phien.vaoLop.ten_tren_meet)
    this.meet.batDau()
    this.hen = setInterval(() => void this.nhip(), this.mt.nhipGiay * 1000)
    void this.nhip()
  }

  // ---------------------------------------------------------------- sự kiện

  private ghi(loai: SuKienMay["loai"], noiDung: string, duLieu?: Record<string, string>) {
    this.hangDoi.push({ loai, noi_dung: noiDung, luc: isoVn(), du_lieu: duLieu })
  }

  private xuLyViPham(v: ViPham) {
    if (v.loai === "mo_app_cam") {
      this.ghi("mo_app_cam", `mở ${v.tenApp}${v.cha ? ` (do ${v.cha} mở)` : ""}`, { app: v.tenApp, ...(v.cha ? { cha: v.cha } : {}) })
      this.canhBao(`${v.tenApp} không dùng được trong giờ học`,
        `Máy đã đóng ${v.tenApp} giúp em. Thầy cô đã nhận được thông báo. Em quay lại bài học nhé!`)
    } else if (v.loai === "usb") {
      this.ghi("usb", "cắm USB", { o: v.o })
      this.canhBao("Không dùng USB trong giờ học", "Máy đã tháo USB ra. Thầy cô đã nhận được thông báo. Em cất USB đi nhé!")
    } else {
      this.ghi("can_thiep", v.noiDung)
    }
  }

  private readonly daBaoWeb = new Map<string, number>()

  baoWebCam(tenMien: string) {
    // cùng một trang chỉ ghi 1 lần mỗi phút (trang tự chuyển hướng nhiều lần không thành nhiều vi phạm)
    const lanTruoc = this.daBaoWeb.get(tenMien) ?? 0
    if (Date.now() - lanTruoc < 60_000) return
    this.daBaoWeb.set(tenMien, Date.now())
    this.ghi("mo_web_cam", `mở trang ${tenMien}`, { url: tenMien })
    this.canhBao(`Trang ${tenMien} không mở được trong giờ học`,
      "Trong giờ học em chỉ dùng Google Meet và CDOJ. Thầy cô đã nhận được thông báo.")
  }

  baoChuyenTab(tab: string) {
    this.ghi("tab", `chuyển sang tab ${tab}`)
  }

  daHieu(noiDung: string) {
    this.ghi("da_hieu", `Em bấm “Em đã hiểu”${noiDung ? `: ${noiDung}` : ""}`)
  }

  private ngoaiThuMuc(duong: string) {
    if (this.ideBiKhoa) return
    this.ideBiKhoa = true
    this.khoa?.khoaIde(true)
    this.ghi("ide_ngoai_thu_muc", "làm bài ngoài thư mục", { file: duong })
    this.canhBao("IDE đã bị khoá", `Em đang lưu bài ở ${duong}. Bài phải lưu trong ${this.phien.thuMucLamBai}. Em báo thầy cô để mở lại IDE nhé.`)
    this.capNhatGiaoDien()
  }

  private canhBao(tieuDe: string, noiDung: string) {
    this.mt.veLopHoc()
    this.mt.guiGiaoDien({ loai: "canh_bao", tieuDe, noiDung })
  }

  /** GV gia hạn giờ dạy: server gửi giờ kết thúc mới -> dời đồng hồ, giờ tự mở khoá, giờ mở khoá khi mất mạng */
  private capNhatGioKetThuc(res: NhipResponse) {
    const v = this.phien.vaoLop
    if (!res.ket_thuc || res.ket_thuc.slice(0, 19) === v.ket_thuc.slice(0, 19)) return
    const cu = hhmm(msTuIsoVn(v.ket_thuc))
    v.ket_thuc = res.ket_thuc
    if (res.tu_mo_luc) v.tu_mo_luc = res.tu_mo_luc
    if (res.offline_mo_khoa_luc) v.offline_mo_khoa_luc = res.offline_mo_khoa_luc
    luuTru.ghiPhien(this.phien)
    this.ghi("thong_tin", `Giờ kết thúc đổi ${cu} → ${hhmm(msTuIsoVn(v.ket_thuc))}`)
    this.capNhatGiaoDien()
  }

  private capNhatGiaoDien() {
    this.mt.guiGiaoDien({ loai: "trang_thai", trangThai: this.trangThai })
  }

  // ---------------------------------------------------------------- IDE

  async moIde(ten: string) {
    if (this.ideBiKhoa) throw new Error("IDE đang bị khoá. Em chờ thầy cô mở lại nhé.")
    if (this.khoa) await this.khoa.moIde(ten)
    else {
      const { taoNenTang } = await import("./khoaMay/index")
      const ide = this.phien.vaoLop.chinh_sach.ide.find((i) => i.ten === ten)
      if (!ide) throw new Error("Không tìm thấy IDE")
      await taoNenTang().moIde(ide, this.phien.thuMucLamBai)
    }
    this.ghi("ide_mo", `mở ${ten}`)
  }

  // ---------------------------------------------------------------- nhịp

  private async nhip() {
    if (this.daXong) return
    const guiDi = this.hangDoi.splice(0)
    const batDau = Date.now()
    try {
      const res = await this.mt.api.goi<NhipResponse>("POST", "/nhip",
        { hoc_sinh_buoi_id: this.phien.vaoLop.hoc_sinh_buoi_id, su_kien: guiDi }, this.mt.token)
      capNhatTheoServer(res.gio_server, Date.now() - batDau)
      if (!this.ketNoi) {
        this.ketNoi = true
        if (this.matMangTu) {
          this.ghi("ket_noi_lai", `Kết nối lại (mất mạng từ ${hhmm(this.matMangTu)})`,
            { tu: isoVn(this.matMangTu), den: isoVn() })
        }
        this.matMangTu = undefined
        this.capNhatGiaoDien()
      }
      this.capNhatGioKetThuc(res)
      for (const l of res.lenh) this.thucHienLenh(l.loai, l.noi_dung)
      if (res.mo_khoa) return void this.ketThuc("Thầy cô đã kết thúc buổi học")
      if (msBayGio() >= msTuIsoVn(this.phien.vaoLop.tu_mo_luc)) {
        await this.raLop("het_gio")
        return void this.ketThuc("Hết giờ học")
      }
    } catch (e) {
      // server từ chối lô (4xx trừ 401) thì bỏ, gửi lại y nguyên chỉ bị từ chối mãi và kẹt nhịp
      const biTuChoi = e instanceof LoiApi && !e.matMang && e.status >= 400 && e.status < 500 && e.status !== 401
      if (!biTuChoi) this.hangDoi.unshift(...guiDi)
      if (e instanceof LoiApi && e.status === 404) return void this.ketThuc("Buổi học không còn trên hệ thống")
      if (e instanceof LoiApi && !e.matMang && e.status !== 401) return
      if (this.ketNoi) {
        this.ketNoi = false
        this.matMangTu = msBayGio()
        this.capNhatGiaoDien()
      }
      if (msBayGio() >= msTuIsoVn(this.phien.vaoLop.offline_mo_khoa_luc)) {
        this.ghi("mo_khoa_offline", `mất mạng từ ${hhmm(this.matMangTu)}, quá giờ tự mở khoá`)
        await this.raLop("offline")
        this.ketThuc("Mất mạng quá lâu sau giờ học, máy tự mở khoá")
      }
    }
  }

  private thucHienLenh(loai: string, noiDung: string) {
    if (loai === "nhac_nho") {
      this.mt.veLopHoc()
      this.mt.guiGiaoDien({ loai: "nhac_nho", noiDung })
      this.ghi("nhac_nho_da_xem", "Máy đã hiện lời nhắc")
    } else if (loai === "thong_bao_lop") {
      this.mt.veLopHoc()
      this.mt.guiGiaoDien({ loai: "thong_bao_lop", noiDung })
      this.ghi("nhac_nho_da_xem", "Máy đã hiện thông báo của lớp")
    } else if (loai === "mo_lai_ide") {
      this.ideBiKhoa = false
      this.khoa?.khoaIde(false)
      this.capNhatGiaoDien()
    } else if (loai === "mo_khoa") {
      void this.ketThuc("Thầy cô đã mở khoá máy cho em")
    }
  }

  // ---------------------------------------------------------------- ra lớp

  /** Em nhập mã thoát (GV đọc) hoặc mã khẩn cấp — kiểm tra ngay trên máy, không cần mạng. */
  async ketThucSom(ma: string): Promise<string | null> {
    if (Date.now() < this.khoaNhapDen) return "Em nhập sai nhiều lần. Đợi 1 phút rồi thử lại nhé."
    const v = this.phien.vaoLop
    const cach = dungMaThoat(ma, v.ma_thoat_salt, v.ma_thoat_bam) ? "ma_thoat"
      : dungMaKhanCap(ma, this.mt.khoaKhanCap, this.mt.mayId) ? "khan_cap" : null
    if (!cach) {
      this.soLanSai += 1
      if (this.soLanSai >= SO_LAN_SAI_TOI_DA) {
        this.soLanSai = 0
        this.khoaNhapDen = Date.now() + KHOA_NHAP_MS
      }
      return "Mã chưa đúng. Em hỏi lại thầy cô nhé."
    }
    await this.raLop(cach, ma)
    this.ketThuc(cach === "ma_thoat" ? "Đã thoát bằng mã của thầy cô" : "Đã mở khoá bằng mã khẩn cấp")
    return null
  }

  private async raLop(cach: string, ma?: string) {
    const body = { hoc_sinh_buoi_id: this.phien.vaoLop.hoc_sinh_buoi_id, cach, ma, luc: isoVn() }
    // gửi luôn sự kiện còn tồn trước khi báo ra lớp
    const conLai = this.hangDoi.splice(0)
    try {
      if (conLai.length) {
        await this.mt.api.goi("POST", "/nhip", { hoc_sinh_buoi_id: body.hoc_sinh_buoi_id, su_kien: conLai }, this.mt.token)
      }
      await this.mt.api.goi("POST", "/ra_lop", body, this.mt.token)
    } catch {
      const q = luuTru.docHangDoi()
      if (conLai.length) q.push({ duong: "/nhip", body: { hoc_sinh_buoi_id: body.hoc_sinh_buoi_id, su_kien: conLai }, token: this.mt.token })
      q.push({ duong: "/ra_lop", body, token: this.mt.token })
      luuTru.ghiHangDoi(q)
    }
  }

  private ketThuc(lyDo: string) {
    if (this.daXong) return
    this.daXong = true
    if (this.hen) clearInterval(this.hen)
    this.thuMuc?.dung()
    this.meet?.dung()
    void this.khoa?.dung()
    capNhatTuKhoiDong(false)
    luuTru.xoaPhien()
    this.mt.guiGiaoDien({ loai: "ket_thuc", lyDo })
    this.mt.daKetThuc()
  }
}

let dangGuiBu: Promise<void> | undefined

/**
 * Gửi bù các yêu cầu còn tồn (ra lớp khi mất mạng, đăng xuất…). Chỉ chạy một lượt một lúc; yêu cầu thêm vào trong
 * lúc đang gửi được giữ lại và gửi ngay sau.
 */
export function guiBuHangDoi(api: ApiQltt): Promise<void> {
  dangGuiBu ??= (async () => {
    for (;;) {
      const q = luuTru.docHangDoi()
      if (!q.length) return
      const conLai: YeuCauCho[] = []
      for (const yc of q) {
        try {
          await api.goi("POST", yc.duong, yc.body, yc.token)
        } catch (e) {
          // lỗi phía server (vd đã ra lớp rồi, token đã thu hồi) thì bỏ, mất mạng thì giữ lại
          if (e instanceof LoiApi && e.matMang) conLai.push(yc)
        }
      }
      const moi = luuTru.docHangDoi().slice(q.length)
      luuTru.ghiHangDoi([...conLai, ...moi])
      if (conLai.length || !moi.length) return
    }
  })().finally(() => { dangGuiBu = undefined })
  return dangGuiBu
}
