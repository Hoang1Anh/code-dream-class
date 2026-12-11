// Kiểu dữ liệu API QLTT /api/cdc/thiet_bi/* — khớp module-khamdoan/backend/app/api/schemas/Cdc.py
// Thời gian là chuỗi ISO giờ Việt Nam không kèm múi giờ, vd "2026-11-27T19:30:00".

export type HeDieuHanh = "windows" | "mac" | "linux"

export interface HoSoRead {
  id: string
  hoc_sinh_id: string
  ma_hoc_sinh?: string | null
  ho_ten: string
  ghi_nho_den: string
  thu_muc_lam_bai: string
}

export interface GiaHanResponse {
  token: string
  ho_so: HoSoRead
}

export interface KichHoatResponse {
  may_id: string
  khoa_khan_cap: string
  token: string
  ho_so: HoSoRead
}

export interface BuoiHomNay {
  buoi_hoc_id: string
  ten_lop: string
  ten_buoi_hoc: string
  bat_dau: string
  ket_thuc: string
  giao_vien: string
  mo_lop_luc: string
  co_the_vao: boolean
}

export interface IdeInfo {
  ten: string
  exe: string
  duong_dan?: string
  duong_dan_mac?: string
  duong_dan_linux?: string
}

export interface ChinhSachMay {
  app_chan: string[]
  /** đóng một lần khi vào lớp */
  app_dong_khi_vao?: string[]
  web_cho_phep: string[]
  ide: IdeInfo[]
  chan_usb: boolean
  khoa_ide_ngoai_thu_muc: boolean
}

export interface LopCuaEm {
  lop_id: string
  ten_lop: string
  ma_lop: string
  link_meet?: string | null
  buoi?: BuoiHomNay | null
  buoi_ke_tiep?: string | null
}

export type CachDangNhap = "mat_khau" | "ma_lop" | "ma_kich_hoat"

export interface VaoLopResponse {
  hoc_sinh_buoi_id: string
  buoi_hoc_id: string
  ten_lop: string
  ten_buoi_hoc: string
  bat_dau: string
  ket_thuc: string
  ma_meet: string
  ten_tren_meet: string
  link_meet?: string | null
  ma_thoat_bam: string
  ma_thoat_salt: string
  tu_mo_luc: string
  offline_mo_khoa_luc: string
  chinh_sach: ChinhSachMay
}

export type LoaiSuKien =
  | "mo_app_cam" | "mo_web_cam" | "usb" | "ide_ngoai_thu_muc" | "can_thiep"
  | "da_hieu" | "ide_mo" | "tab" | "mat_ket_noi" | "ket_noi_lai" | "mo_khoa_offline" | "nhac_nho_da_xem" | "thong_tin"
  | "vao_meet" | "cho_meet" | "roi_meet" | "sai_ten_meet"

export interface SuKienMay {
  loai: LoaiSuKien
  noi_dung: string
  luc: string
  du_lieu?: Record<string, string>
}

export interface LenhRead {
  id: string
  loai: "nhac_nho" | "thong_bao_lop" | "mo_khoa" | "mo_lai_ide"
  noi_dung: string
}

export interface NhipResponse {
  lenh: LenhRead[]
  mo_khoa: boolean
  gio_server: string
}

export interface LichHocBuoi {
  buoi_hoc_id: string
  ngay: string
  ten_lop: string
  ten_buoi_hoc: string
  bat_dau: string
  ket_thuc: string
  mo_lop_luc: string
  giao_vien: string
  trang_thai: "sap" | "dang" | "xong"
  ket_qua?: "co_mat" | "muon" | "vang" | "chua_ro" | null
  vao_luc?: string | null
}

export interface LichHoc {
  tu: string
  den: string
  gio_server: string
  buoi: LichHocBuoi[]
}

/** Lịch đã lưu trên máy: dùng khi mất mạng, cập nhật lại mỗi khi mở máy / đổi ngày */
export interface LichHocDaLuu extends LichHoc {
  cap_nhat_luc: number
}

export interface LichSuBuoi {
  ngay: string
  buoi: string
  vao?: string | null
  ra?: string | null
  ghi_nhan: string
  muc: "tot" | "canh_bao" | "xau"
}

export interface LichSuPhuHuynh {
  thang: { so_buoi: number; dung_gio: number; muon: number; vi_pham: number }
  thieu_du_lieu: { tu: string; den: string }[]
  buoi: LichSuBuoi[]
}

// ---------------------------------------------------------------- IPC main <-> giao diện

export interface HoSoTomTat {
  id: string
  ho_ten: string
  ma_hoc_sinh?: string | null
  ghi_nho_den: string
  thu_muc_lam_bai: string
}

export interface TrangThaiPhien {
  vaoLop: VaoLopResponse
  thuMucLamBai: string
  khongKhoa: boolean
  ketNoi: boolean
  ideBiKhoa: boolean
  heDieuHanh: HeDieuHanh
  cdojUrl: string
}

/** Thông báo main gửi xuống giao diện trong buổi */
export type ThongBaoPhien =
  | { loai: "canh_bao"; tieuDe: string; noiDung: string }
  | { loai: "nhac_nho"; noiDung: string }
  | { loai: "thong_bao_lop"; noiDung: string }
  | { loai: "trang_thai"; trangThai: TrangThaiPhien }
  | { loai: "ket_thuc"; lyDo: string }

export interface KetQua<T = undefined> {
  ok: boolean
  loi?: string
  data?: T
}

export interface CdcApi {
  dsHoSo(): Promise<HoSoTomTat[]>
  /** Đăng nhập máy: Mã HV + mật khẩu / mã lớp / mã kích hoạt */
  kichHoat(maHocSinh: string, ma: string, cach?: CachDangNhap): Promise<KetQua<HoSoTomTat>>
  /** HS ngoài vào buổi GV ngoài: họ tên + mã buổi */
  thamGiaNgoai(hoTen: string, maBuoi: string): Promise<KetQua<HoSoTomTat>>
  /** Giáo viên ngoài: mở cửa sổ giáo viên (web QLTT) để tạo buổi và giám sát */
  moGiaoVien(): Promise<KetQua>
  /** Các lớp của em (kèm buổi hôm nay nếu có) */
  lopCuaEm(hoSoId: string): Promise<KetQua<LopCuaEm[]>>
  buoiHomNay(hoSoId: string): Promise<KetQua<BuoiHomNay | null>>
  dsThuMucGoiY(hoSoId: string): Promise<string[]>
  vaoLop(hoSoId: string, buoiHocId: string, thuMuc: string): Promise<KetQua>
  phienHienTai(): Promise<TrangThaiPhien | null>
  moIde(ten: string): Promise<KetQua>
  ketThucSom(ma: string): Promise<KetQua>
  daHieuCanhBao(noiDung: string): Promise<void>
  baoChuyenTab(tab: string): Promise<void>
  lichSuPhuHuynh(hoSoId: string, pin: string): Promise<KetQua<LichSuPhuHuynh>>
  onThongBao(cb: (tb: ThongBaoPhien) => void): () => void
  veLopHoc(): Promise<void>
  /** Lịch đã lưu trên máy; lamMoi = true thì hỏi lại server trước */
  lichHoc(hoSoId: string, lamMoi: boolean): Promise<LichHocDaLuu | null>
  docCaiDat(): Promise<CaiDatMay>
  ghiCaiDat(caiDat: Partial<CaiDatMay>): Promise<CaiDatMay>
  /** Khay hệ thống / thông báo nhắc lịch yêu cầu mở một màn hình */
  onMoManHinh(cb: (manHinh: ManHinhMo) => void): () => void
  /** Mở cửa sổ lịch học riêng */
  moLich(hoSoId?: string): Promise<void>
  /** Từ cửa sổ lịch: về cửa sổ chính, màn hình vào lớp của hồ sơ này */
  vaoLopTuLich(hoSoId: string): Promise<void>
  /** Lịch học trên máy vừa được cập nhật */
  onLichDoi(cb: () => void): () => void
}

export type ManHinhMo = { ten: "vao_lop" | "lich_hoc"; hoSoId?: string }

export interface CaiDatMay {
  /** Tự chạy ngầm khi mở máy để nhắc lịch học */
  chayNen: boolean
  /** Hiện thông báo nhắc lịch học */
  nhacLich: boolean
}
