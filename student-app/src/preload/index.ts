import { contextBridge, ipcRenderer } from "electron"
import type { CdcApi, ManHinhMo, ThongBaoPhien } from "@shared/types"

/** Đăng ký nghe một kênh từ main, trả về hàm huỷ */
const nghe = <T>(kenh: string, cb: (v: T) => void) => {
  const fn = (_e: unknown, v: T) => cb(v)
  ipcRenderer.on(kenh, fn)
  return () => { ipcRenderer.removeListener(kenh, fn) }
}

const cdc: CdcApi = {
  dsHoSo: () => ipcRenderer.invoke("cdc:ds-ho-so"),
  kichHoat: (maHocSinh, ma, cach) => ipcRenderer.invoke("cdc:kich-hoat", maHocSinh, ma, cach ?? "ma_kich_hoat"),
  kiemTraMaLop: (maLop) => ipcRenderer.invoke("cdc:kiem-tra-ma-lop", maLop),
  vaoBangMaLop: (maLop, thongTin) => ipcRenderer.invoke("cdc:vao-bang-ma-lop", maLop, thongTin),
  xinVaoLop: (hoSoId, maLop) => ipcRenderer.invoke("cdc:xin-vao-lop", hoSoId, maLop),
  moGiaoVien: () => ipcRenderer.invoke("cdc:mo-giao-vien"),
  dangXuat: () => ipcRenderer.invoke("cdc:dang-xuat"),
  lopCuaEm: (hoSoId) => ipcRenderer.invoke("cdc:lop-cua-em", hoSoId),
  buoiHomNay: (hoSoId) => ipcRenderer.invoke("cdc:buoi-hom-nay", hoSoId),
  dsThuMucGoiY: (hoSoId) => ipcRenderer.invoke("cdc:ds-thu-muc", hoSoId),
  vaoLop: (hoSoId, buoiHocId, thuMuc) => ipcRenderer.invoke("cdc:vao-lop", hoSoId, buoiHocId, thuMuc),
  phienHienTai: () => ipcRenderer.invoke("cdc:phien"),
  moIde: (ten) => ipcRenderer.invoke("cdc:mo-ide", ten),
  ketThucSom: (ma) => ipcRenderer.invoke("cdc:ket-thuc-som", ma),
  daHieuCanhBao: (noiDung) => ipcRenderer.invoke("cdc:da-hieu", noiDung),
  baoChuyenTab: (tab) => ipcRenderer.invoke("cdc:chuyen-tab", tab),
  lichSuPhuHuynh: (hoSoId, pin) => ipcRenderer.invoke("cdc:lich-su-ph", hoSoId, pin),
  veLopHoc: () => ipcRenderer.invoke("cdc:ve-lop"),
  lichHoc: (hoSoId, lamMoi) => ipcRenderer.invoke("cdc:lich-hoc", hoSoId, lamMoi),
  docCaiDat: () => ipcRenderer.invoke("cdc:doc-cai-dat"),
  ghiCaiDat: (c) => ipcRenderer.invoke("cdc:ghi-cai-dat", c),
  moLich: (hoSoId) => ipcRenderer.invoke("cdc:mo-lich", hoSoId),
  vaoLopTuLich: (hoSoId) => ipcRenderer.invoke("cdc:vao-lop-tu-lich", hoSoId),
  onThongBao: (cb) => nghe<ThongBaoPhien>("cdc:thong-bao", cb),
  onMoManHinh: (cb) => nghe<ManHinhMo>("cdc:mo-man-hinh", cb),
  onLichDoi: (cb) => nghe<void>("cdc:lich-doi", () => cb()),
  onHoSoDoi: (cb) => nghe<string | undefined>("cdc:ho-so-doi", cb),
}

contextBridge.exposeInMainWorld("cdc", cdc)
