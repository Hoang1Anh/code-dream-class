import { join } from "node:path"
import { Menu, Tray, app, nativeImage } from "electron"
import type { CaiDatMay, ManHinhMo } from "@shared/types"
import type { LichHocNen } from "./lichHoc"

export interface MoiTruongKhay {
  lich: LichHocNen
  moCuaSo: (manHinh: ManHinhMo) => void
  dangKhoa: () => boolean
  docCaiDat: () => CaiDatMay
  ghiCaiDat: (c: Partial<CaiDatMay>) => void
  thoat: () => void
}

const anh = (ten: string) => {
  const goc = app.isPackaged ? join(process.resourcesPath, "khay") : join(app.getAppPath(), "resources", "khay")
  return nativeImage.createFromPath(join(goc, `${ten}.png`)) // tự nhận bản @2x cùng thư mục
}

/** Icon ở khay hệ thống (như Unikey): app chạy ngầm, xem lịch, bật/tắt nhắc lịch và tự chạy khi mở máy. */
export class KhayHeThong {
  private tray?: Tray
  private iconThuong = anh("khay")
  private iconNhac = anh("khay-nhac")

  constructor(private readonly mt: MoiTruongKhay) {}

  batDau() {
    this.tray = new Tray(this.iconThuong)
    this.tray.on("click", () => this.mt.moCuaSo({ ten: "vao_lop" }))
    this.capNhat()
  }

  capNhat() {
    if (!this.tray) return
    const { lich } = this.mt
    const keTiep = lich.buoiKeTiep()
    const coLop = lich.coLopDangCho()
    const dong = keTiep ? `Buổi tới: ${lich.moTaBuoi(keTiep.buoi)}` : "Chưa có buổi học sắp tới"
    this.tray.setImage(coLop ? this.iconNhac : this.iconThuong)
    this.tray.setToolTip(`Code Dream Class\n${coLop ? "Lớp đã mở — bấm để vào lớp" : dong}`)
    const caiDat = this.mt.docCaiDat()
    this.tray.setContextMenu(Menu.buildFromTemplate([
      { label: dong, enabled: false },
      ...(coLop ? [{ label: "Vào lớp ngay", click: () => this.mt.moCuaSo({ ten: "vao_lop" }) }] : []),
      { type: "separator" },
      { label: "Mở Code Dream Class", click: () => this.mt.moCuaSo({ ten: "vao_lop" }) },
      { label: "Xem lịch học", click: () => this.mt.moCuaSo({ ten: "lich_hoc", hoSoId: keTiep?.hoSoId }) },
      { label: "Cập nhật lịch học", click: () => void lich.lamMoi() },
      { type: "separator" },
      { label: "Nhắc lịch học", type: "checkbox", checked: caiDat.nhacLich,
        click: (m) => this.mt.ghiCaiDat({ nhacLich: m.checked }) },
      { label: "Tự chạy khi mở máy", type: "checkbox", checked: caiDat.chayNen,
        click: (m) => this.mt.ghiCaiDat({ chayNen: m.checked }) },
      { type: "separator" },
      { label: this.mt.dangKhoa() ? "Thoát (đang trong giờ học)" : "Thoát", enabled: !this.mt.dangKhoa(),
        click: () => this.mt.thoat() },
    ]))
  }
}
