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
  /** em vào lớp do GV ngoài trung tâm tạo (không phải học viên trung tâm) */
  la_hoc_sinh_ngoai?: boolean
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
  /** vào bằng mã lớp (không Mã HV): kết quả xin vào lớp */
  xin_vao?: XinVaoLop | null
}

/** Em xin vào lớp bằng mã lớp: vào luôn (lớp tự vào / đã trong lớp) hoặc chờ thầy cô duyệt */
export interface XinVaoLop {
  trang_thai: "thanh_vien" | "cho_duyet"
  ten_lop: string
  thong_bao: string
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
  ma_lop?: string | null
  /** em đã xin vào, đang chờ thầy cô duyệt */
  cho_duyet?: boolean
  link_meet?: string | null
  buoi?: BuoiHomNay | null
  buoi_ke_tiep?: string | null
}

export type CachDangNhap = "mat_khau" | "ma_lop" | "ma_kich_hoat"

/** Bước 1 vào bằng mã lớp */
export interface MaLopInfo {
  ten_lop: string
  can_duyet: boolean
  buoi_ke_tiep?: string | null
}

/**
 * Em không có Mã HV (ngoài trung tâm, không tài khoản): họ tên + ngày sinh bắt buộc.
 * da_hoc: đã từng học -> dùng lại hồ sơ cũ; chưa -> tạo hồ sơ mới với thông tin em điền.
 */
export interface ThongTinHocVienNgoai {
  ho_ten: string
  ngay_sinh: string
  da_hoc: boolean
  lop?: string
  truong?: string
  sdt_ph?: string
}

/** Một tab trang web trong giờ học; url = trang đầu (nút ↺ quay về đây) */
export interface TrangLop {
  ma: string
  ten: string
  url: string
}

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
  link_oj?: string | null
  /** Meet, OJ của lớp rồi các trang mở sẵn (server cũ không gửi: app tự dựng Meet + CDOJ) */
  trang?: TrangLop[]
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
  /** giờ kết thúc hiện tại của buổi (GV gia hạn thì đổi); server cũ không gửi */
  ket_thuc?: string | null
  tu_mo_luc?: string | null
  offline_mo_khoa_luc?: string | null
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
  la_hoc_sinh_ngoai?: boolean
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
  /** Hồ sơ đang đăng nhập trên máy (mỗi máy chỉ một học sinh: mảng 0 hoặc 1 phần tử) */
  dsHoSo(): Promise<HoSoTomTat[]>
  /** Đăng nhập máy: Mã HV + mật khẩu / mã lớp / mã kích hoạt */
  kichHoat(maHocSinh: string, ma: string, cach?: CachDangNhap): Promise<KetQua<HoSoTomTat>>
  /** Bước 1 đăng nhập bằng mã lớp: lớp trung tâm hay lớp GV ngoài */
  kiemTraMaLop(maLop: string): Promise<KetQua<MaLopInfo>>
  /** Em không có Mã HV: họ tên + ngày sinh + mã lớp (đã học / chưa học), rồi xin vào lớp */
  vaoBangMaLop(maLop: string, thongTin: ThongTinHocVienNgoai): Promise<KetQua<{ hoSo: HoSoTomTat; xinVao?: XinVaoLop | null }>>
  /** Em đã đăng nhập xin vào thêm lớp bằng mã lớp */
  xinVaoLop(hoSoId: string, maLop: string): Promise<KetQua<XinVaoLop>>
  /** Đăng xuất em đang đăng nhập (token bị thu hồi trên server) */
  dangXuat(): Promise<KetQua>
  /** Hồ sơ trên máy vừa đổi (đăng nhập em khác, đăng xuất, trung tâm gỡ máy) — lyDo để báo em */
  onHoSoDoi(cb: (lyDo?: string) => void): () => void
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
  /** Chế độ giáo viên (giao diện ngay trong app, gọi API QLTT bằng tài khoản giáo viên) */
  gv: GvApi
}

export type ManHinhMo = { ten: "vao_lop" | "lich_hoc"; hoSoId?: string }

export interface CaiDatMay {
  /** Tự chạy ngầm khi mở máy để nhắc lịch học */
  chayNen: boolean
  /** Hiện thông báo nhắc lịch học */
  nhacLich: boolean
}

// ---------------------------------------------------------------- chế độ giáo viên
// Kiểu khớp module-khamdoan/backend: /api/cdc/lop_cua_toi/* (CdcLopCuaToi.py) và /api/cdc/buoi/* (CdcGiamSat.py)

export interface PhienGv {
  tenDangNhap: string
  quyen: string[]
}

export const QUYEN_GV = { XEM: "cdc_giam_sat_xem", DIEU_KHIEN: "cdc_giam_sat_dieu_khien" } as const

export type PhuongThuc = "GET" | "POST" | "PUT"

export interface GvApi {
  phien(): Promise<PhienGv | null>
  /** ghiNho = false: chỉ giữ đăng nhập tới khi tắt app (dùng trên máy học sinh) */
  dangNhap(tenDangNhap: string, matKhau: string, ghiNho: boolean): Promise<KetQua<PhienGv>>
  dangXuat(): Promise<void>
  /** Gọi API QLTT bằng tài khoản GV — chỉ nhóm /api/cdc/lop_cua_toi và /api/cdc/buoi. data = {message, data} của server */
  goi<T>(method: PhuongThuc, duong: string, body?: unknown): Promise<KetQua<{ message: string; data: T }>>
  /** Tải Excel danh sách học viên, hỏi chỗ lưu. data = đường dẫn đã lưu (huỷ thì undefined) */
  luuExcel(lopId: string, tenLop: string): Promise<KetQua<string | undefined>>
  copy(text: string): Promise<void>
  moLink(url: string): Promise<void>
  /** Cửa sổ nhỏ luôn nằm trên Meet để theo dõi buổi */
  moCuaSoNoi(buoiHocId: string): Promise<void>
  dongCuaSoNoi(): Promise<void>
  /** Từ cửa sổ nổi: mở lại cửa sổ chính ở màn giám sát buổi */
  veCuaSoChinh(buoiHocId: string): Promise<void>
  /** Phiên GV hết hạn (lyDo) / tự đăng xuất khi đóng cửa sổ mà không ghi nhớ (không lyDo) */
  onHetPhien(cb: (lyDo?: string) => void): () => void
  /** Cửa sổ nổi: GV sang app khác (thu nhỏ) hay quay lại app (mở to) */
  onThuNho(cb: (thuNho: boolean) => void): () => void
  /** Cửa sổ chính: mở màn giám sát buổi này (bấm "Mở lưới" ở cửa sổ nổi) */
  onMoBuoi(cb: (buoiHocId: string) => void): () => void
}

export type GvTrangThaiHs = "hoc" | "vp" | "mat" | "chua" | "ide" | "xong"
export type GvTrangThaiBuoi = "sap" | "dang" | "xong"
export type GvLoaiLenh = "nhac_nho" | "mo_khoa" | "mo_lai_ide"

export interface GvLop {
  lop_id: string
  ten_lop?: string | null
  ma_lop?: string | null
  ma_vao_lop?: string | null
  che_do_vao_lop: "duyet" | "tu_do"
  link_meet?: string | null
  link_oj?: string | null
  so_hoc_vien: number
  so_cho_duyet: number
  buoi_hom_nay?: { buoi_hoc_id: string; bat_dau: string; ket_thuc: string; trang_thai: GvTrangThaiBuoi } | null
  buoi_ke_tiep?: string | null
}

export interface GvHocVienCo {
  hoc_sinh_id: string
  ma_hoc_sinh?: string | null
  ho_ten?: string | null
  ngay_sinh?: string | null
  lop?: string | null
  truong?: string | null
  sdt_ph?: string | null
  la_hoc_sinh_ngoai: boolean
}

export interface GvHocVienLop extends GvHocVienCo {
  so_co_mat: number
  so_vang: number
  so_vi_pham: number
}

export interface GvYeuCau extends GvHocVienCo {
  yeu_cau_id: string
  xin_luc?: string | null
}

export interface GvLichSu extends GvHocVienCo {
  tong: { so_buoi: number; co_mat: number; vang: number; vi_pham: number }
  buoi: {
    buoi_hoc_id: string
    ngay: string
    ten_lop: string
    ten_buoi_hoc?: string | null
    bat_dau: string
    ket_thuc: string
    vao_luc?: string | null
    ra_luc?: string | null
    meet_phut: number
    diem_danh?: number | null
    diem_danh_ten: string
    so_vi_pham: number
    vi_pham: string[]
  }[]
}

export interface GvHocSinhBuoi {
  id: string
  hoc_sinh_id: string
  ma_hoc_sinh?: string | null
  ho_ten: string
  ma_meet: string
  trang_thai: GvTrangThaiHs
  trang_thai_ten: string
  khong_khoa: boolean
  so_vi_pham: number
  vao_luc?: string | null
  ra_luc?: string | null
  co_trong_meet?: boolean | null
  meet_trang_thai?: "cho" | "trong" | "ngoai" | null
  meet_vao_luc?: string | null
  meet_phut: number
  canh_bao_do?: string | null
  dong_cuoi: string
}

export interface GvBuoi {
  buoi_hoc_id: string
  ten_buoi_hoc: string
  lop_id: string
  ten_lop: string
  ma_lop?: string | null
  giao_vien: string
  bat_dau: string
  ket_thuc: string
  con_phut: number
  trang_thai: GvTrangThaiBuoi
  /** còn ≤ bấy nhiêu phút thì cảnh báo sắp hết giờ (0 = tắt) */
  canh_bao_het_gio_phut?: number
  gia_han_phut?: number
  gia_han_con_lai_phut?: number
  dem: Record<GvTrangThaiHs, number>
  si_so: number
  hoc_sinh: GvHocSinhBuoi[]
  cap_nhat_luc: string
}

export interface GvSuKien {
  id: string
  tao_luc: string
  luc: string
  loai: string
  muc_do: "info" | "canh_bao" | "vi_pham"
  noi_dung: string
}

export interface GvDoiChieuMeet {
  ngoai_cdc: string[]
  vao_cdc_khong_co_trong_meet: string[]
  sai_ma_meet: { ten_tren_meet: string; hoc_sinh_buoi_id: string; ma_dung: string }[]
  khong_nhan_ra: string[]
}

export interface GvDiemDanh {
  hoc_sinh_id: string
  status: number
  goi_y?: number | null
  da_luu: boolean
  vao_luc?: string | null
  ma_hoc_sinh?: string | null
  ho_ten?: string | null
}
