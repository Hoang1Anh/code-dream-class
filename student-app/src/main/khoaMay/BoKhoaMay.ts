import type { IdeInfo } from "@shared/types"
import { CHA_DO_HS_MO, DONG_LENH_NGAM, type NenTang, type TienTrinh, type TuyChonKhoa, laConChau, tapChan, tapDuocPhepTruoc, tapIde, tenDep } from "./chung"
import { taoNenTang } from "./index"

const CHU_KY_MS = 1500
const BAO_LAI_APP_SAU_MS = 60_000

/**
 * Áp chính sách khoá máy dùng chung cho cả 3 hệ điều hành:
 * đóng app bị cấm, giữ cửa sổ trước là CDC/IDE, phát hiện + tháo USB, khoá IDE.
 */
export class BoKhoaMay {
  private readonly nen: NenTang
  private hen?: NodeJS.Timeout
  private dangQuet = false
  private readonly chan: Set<string>
  private readonly ide: Set<string>
  private readonly duocPhepTruoc: Set<string>
  private readonly daBao = new Map<string, number>()
  private usbDaThay = new Set<string>()
  private ideBiKhoa = false
  private dsTienTrinh: TienTrinh[] = []
  /** còn ở lần quét tiến trình đầu tiên có dữ liệu (Windows: agent gửi danh sách sau vài giây) */
  private dangTatBanDau: boolean

  constructor(private readonly tc: TuyChonKhoa) {
    this.dangTatBanDau = !!tc.tatImLangLanDau
    this.nen = taoNenTang()
    this.chan = tapChan(tc.chinhSach, this.nen.ten)
    this.ide = tapIde(tc.chinhSach.ide)
    this.duocPhepTruoc = tapDuocPhepTruoc(this.nen.ten)
  }

  get heDieuHanh() {
    return this.nen.ten
  }

  async batDau() {
    // đóng app không dùng trong giờ học (notepad, Foxit, Paint, VS Code, cửa sổ thư mục) trước khi bắt đầu giám sát
    await this.nen.dongKhiVao(this.tc.chinhSach.app_dong_khi_vao ?? []).catch(() => undefined)
    await this.nen.khoiDong()
    this.usbDaThay = new Set(await this.nen.layOUsb().catch(() => []))
    if (this.tc.chinhSach.chan_usb) for (const o of this.usbDaThay) void this.nen.thaoUsb(o)
    this.hen = setInterval(() => void this.quet(), CHU_KY_MS)
  }

  async dung() {
    if (this.hen) clearInterval(this.hen)
    await this.nen.dung()
  }

  khoaIde(khoa: boolean) {
    this.ideBiKhoa = khoa
    if (khoa) for (const t of this.dsTienTrinh) if (this.ide.has(t.ten)) void this.nen.dongTienTrinh(t.pid)
  }

  async moIde(ten: string) {
    const ide: IdeInfo | undefined = this.tc.chinhSach.ide.find((i) => i.ten === ten)
    if (!ide) throw new Error("Không tìm thấy IDE")
    if (this.ideBiKhoa) throw new Error("IDE đang bị khoá. Em chờ thầy cô mở lại nhé.")
    await this.nen.moIde(ide, this.tc.thuMucLamBai)
  }

  private async quet() {
    if (this.dangQuet) return
    this.dangQuet = true
    try {
      await this.quetTienTrinh()
      await this.quetCuaSoTruoc()
      await this.quetUsb()
    } catch {
      // một vòng lỗi (vd lệnh hệ thống chậm) không được làm dừng giám sát
    } finally {
      this.dangQuet = false
    }
  }

  private pidCuaCdc(): Set<number> {
    return new Set([process.pid, ...this.tc.pidCuaApp(), ...this.nen.pidPhu()])
  }

  private async quetTienTrinh() {
    this.dsTienTrinh = await this.nen.layTienTrinh()
    const imLang = this.dangTatBanDau && this.dsTienTrinh.length > 0
    if (imLang) this.dangTatBanDau = false
    const chaCua = new Map(this.dsTienTrinh.map((t) => [t.pid, t.ppid]))
    const tenCua = new Map(this.dsTienTrinh.map((t) => [t.pid, t.ten]))
    const fg = await this.nen.layPidCuaSoTruoc().catch(() => null)
    const cdc = this.pidCuaCdc()
    const pidIde = new Set(this.dsTienTrinh.filter((t) => this.ide.has(t.ten)).map((t) => t.pid))
    for (const t of this.dsTienTrinh) {
      if (laConChau(t.pid, cdc, chaCua)) continue
      if (this.ideBiKhoa && this.ide.has(t.ten)) {
        await this.nen.dongTienTrinh(t.pid)
        continue
      }
      // terminal/cmd do IDE mở để chạy bài thì cho phép
      if (!this.chan.has(t.ten) || laConChau(t.pid, pidIde, chaCua)) continue
      await this.nen.dongTienTrinh(t.pid)
      if (imLang) continue // mở sẵn từ trước khi vào lớp: tắt, không tính vi phạm
      const cha = tenCua.get(t.ppid)
      if (DONG_LENH_NGAM[this.nen.ten].has(t.ten) && t.pid !== fg && !(cha && CHA_DO_HS_MO[this.nen.ten].has(cha))) continue
      const lanTruoc = this.daBao.get(t.ten) ?? 0
      if (Date.now() - lanTruoc > BAO_LAI_APP_SAU_MS) {
        this.daBao.set(t.ten, Date.now())
        this.tc.onViPham({ loai: "mo_app_cam", tenApp: tenDep(t.ten),
          cha: cha && cha !== "explorer" && !this.chan.has(cha) ? tenDep(cha) : undefined })
      }
    }
  }

  private async quetCuaSoTruoc() {
    const pid = await this.nen.layPidCuaSoTruoc()
    if (!pid) return
    const t = this.dsTienTrinh.find((x) => x.pid === pid)
    const chaCua = new Map(this.dsTienTrinh.map((x) => [x.pid, x.ppid]))
    const goc = new Set([...this.pidCuaCdc(), ...this.dsTienTrinh.filter((x) => this.ide.has(x.ten)).map((x) => x.pid)])
    const trongThuMuc = !!t?.duong && t.duong.toLowerCase().startsWith(this.tc.thuMucLamBai.toLowerCase())
    if (laConChau(pid, goc, chaCua) || trongThuMuc || (t && this.duocPhepTruoc.has(t.ten))) return
    this.tc.onPhaiVeLop()
  }

  private async quetUsb() {
    const hienTai = new Set(await this.nen.layOUsb())
    for (const o of hienTai) {
      if (this.usbDaThay.has(o)) continue
      this.tc.onViPham({ loai: "usb", o })
      if (this.tc.chinhSach.chan_usb) await this.nen.thaoUsb(o)
    }
    this.usbDaThay = hienTai
  }
}

