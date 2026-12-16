import type { GvHocSinhBuoi, GvTrangThaiHs, PhuongThuc } from "@shared/types"
import { type DependencyList, type ReactNode, useCallback, useEffect, useRef, useState } from "react"

// ---------------------------------------------------------------- gọi API (qua main, token GV giữ ở main)

export async function goiApi<T>(method: PhuongThuc, duong: string, body?: unknown): Promise<T> {
  const kq = await window.cdc.gv.goi<T>(method, duong, body)
  if (!kq.ok || !kq.data) throw new Error(kq.loi ?? "Có lỗi xảy ra")
  return kq.data.data
}

/** Như goiApi nhưng trả câu thông báo của server (vd "Đã gửi thông báo tới 12 máy") */
export async function goiApiThongBao(method: PhuongThuc, duong: string, body?: unknown): Promise<string> {
  const kq = await window.cdc.gv.goi(method, duong, body)
  if (!kq.ok || !kq.data) throw new Error(kq.loi ?? "Có lỗi xảy ra")
  return kq.data.message
}

/**
 * Tải dữ liệu, lặp lại mỗi `lapMs` (nếu có). Đổi deps thì tải lại từ đầu; kết quả của lần tải cũ về muộn bị bỏ.
 */
export function useTai<T>(fn: () => Promise<T>, deps: DependencyList, lapMs?: number) {
  const [data, setData] = useState<T>()
  const [loi, setLoi] = useState<string>()
  const [dangTai, setDangTai] = useState(true)
  const fnRef = useRef(fn)
  fnRef.current = fn
  const lan = useRef(0)

  const taiLai = useCallback(async () => {
    const l = lan.current
    try {
      const kq = await fnRef.current()
      if (l !== lan.current) return
      setData(kq)
      setLoi(undefined)
    } catch (e) {
      if (l === lan.current) setLoi((e as Error).message)
    } finally {
      if (l === lan.current) setDangTai(false)
    }
  }, [])

  useEffect(() => {
    lan.current += 1
    setData(undefined)
    setDangTai(true)
    void taiLai()
    if (!lapMs) return
    const t = setInterval(() => void taiLai(), lapMs)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, loi, dangTai, taiLai, setData }
}

// ---------------------------------------------------------------- thông báo nhỏ (toast)

type Toast = { id: number; text: string; loi: boolean }
let nghe: ((t: Toast) => void) | undefined
let dem = 0

export const bao = (text: string) => nghe?.({ id: ++dem, text, loi: false })
export const baoLoi = (e: unknown) => nghe?.({ id: ++dem, text: e instanceof Error ? e.message : String(e), loi: true })

export function VungToast() {
  const [ds, setDs] = useState<Toast[]>([])
  useEffect(() => {
    nghe = (t) => {
      setDs((x) => [...x.slice(-2), t])
      setTimeout(() => setDs((x) => x.filter((y) => y.id !== t.id)), t.loi ? 5000 : 3000)
    }
    return () => { nghe = undefined }
  }, [])
  return <div className="gv-toast" role="status">{ds.map((t) => <div key={t.id} className={t.loi ? "loi" : ""}>{t.text}</div>)}</div>
}

// ---------------------------------------------------------------- hộp thoại

export function HopThoai({ tieuDe, onDong, chan, rong, children }: {
  tieuDe: ReactNode; onDong: () => void; chan?: ReactNode; rong?: number; children: ReactNode
}) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onDong() }
    window.addEventListener("keydown", k)
    return () => window.removeEventListener("keydown", k)
  }, [onDong])
  return (
    <div className="gv-phu-mo" onMouseDown={(e) => { if (e.target === e.currentTarget) onDong() }}>
      <div className="gv-hop" role="dialog" aria-modal="true" style={rong ? { width: `min(${rong}px, calc(100vw - 48px))` } : undefined}>
        <div className="gv-hop-dau">{tieuDe}<button type="button" className="gv-dong" aria-label="Đóng" onClick={onDong}>×</button></div>
        <div className="gv-hop-than">{children}</div>
        {chan && <div className="gv-hop-chan">{chan}</div>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- trạng thái học sinh trong buổi

export const MAU_TRANG_THAI: Record<GvTrangThaiHs, [string, string]> = {
  hoc: ["#0B7A68", "#D3F6EE"],
  vp: ["#FFFFFF", "#C00041"],
  mat: ["#7A4100", "#FFE3C7"],
  chua: ["#4A4060", "#EFEAF5"],
  ide: ["#4A1585", "#E9DBFB"],
  xong: ["#0665BF", "#D6E8FA"],
}

export const TEN_TRANG_THAI: Record<GvTrangThaiHs, string> = {
  hoc: "Đang học", vp: "Vi phạm", mat: "Mất liên lạc", chua: "Chưa vào", ide: "IDE bị khoá", xong: "Đã kết thúc",
}

export const PillTrangThai = ({ tt }: { tt: GvTrangThaiHs }) => (
  <span className="pill" style={{ color: MAU_TRANG_THAI[tt][0], background: MAU_TRANG_THAI[tt][1] }}>{TEN_TRANG_THAI[tt]}</span>
)

export const PillVien = ({ mau, children }: { mau: string; children: ReactNode }) => (
  <span className="pill" style={{ color: mau, border: `1px solid ${mau}`, background: "#fff" }}>{children}</span>
)

/** Trạng thái Meet do app học sinh đọc được (chỉ khi em đang trong lớp) */
export const pillMeet = (h: GvHocSinhBuoi): [string, string] | null => {
  if (!h.vao_luc || h.ra_luc) return null
  if (h.meet_trang_thai === "trong") return ["Trong Meet", "#0B7A68"]
  if (h.meet_trang_thai === "cho") return [h.meet_vao_luc ? "Ở phòng chờ Meet" : "Chưa vào Meet", "#B35F00"]
  if (h.meet_trang_thai === "ngoai") return ["Đã rời Meet", "#C00041"]
  if (h.co_trong_meet === false) return ["Không thấy trên Meet", "#B35F00"]
  return null
}

/**
 * Khoá các cảnh báo cần GV để ý: vi phạm mới, tự mở khoá, mất liên lạc, rời Meet.
 * Có khoá mới -> kêu + nháy cửa sổ nổi. "khan" (vi phạm) kêu hai tiếng.
 */
export const khoaCanhBao = (h: GvHocSinhBuoi): [string, "khan" | "thuong"][] => {
  const ds: [string, "khan" | "thuong"][] = []
  if (h.so_vi_pham > 0) ds.push([`${h.id}:vp:${h.so_vi_pham}`, "khan"])
  if (h.canh_bao_do) ds.push([`${h.id}:tu_mo_khoa`, "khan"])
  if (h.trang_thai === "mat") ds.push([`${h.id}:mat`, "thuong"])
  if (h.vao_luc && !h.ra_luc && h.meet_trang_thai === "ngoai") ds.push([`${h.id}:roi_meet`, "thuong"])
  return ds
}

/** Mã HV đứng trước tên (học viên ngoài trung tâm không có Mã HV) */
export const tenHv = (h: { ho_ten?: string | null; ma_hoc_sinh?: string | null }) =>
  (h.ma_hoc_sinh ? `${h.ma_hoc_sinh} ${h.ho_ten ?? ""}` : h.ho_ten ?? "")

// ---------------------------------------------------------------- sắp hết giờ / gia hạn

/** Buổi đang học và còn ≤ canh_bao_het_gio_phut phút (0 = tắt cảnh báo) */
export const sapHetGio = (b?: { trang_thai: string; con_phut: number; canh_bao_het_gio_phut?: number }) =>
  !!b && b.trang_thai === "dang" && (b.canh_bao_het_gio_phut ?? 0) > 0 && b.con_phut <= (b.canh_bao_het_gio_phut ?? 0)

export const giaHanBuoi = (buoiHocId: string, soPhut: number) =>
  goiApiThongBao("POST", `/api/cdc/buoi/${buoiHocId}/gia_han`, { so_phut: soPhut })

export const PHUT_GIA_HAN_NHANH = [5, 10, 15, 30]

// ---------------------------------------------------------------- âm báo

export const phatAmBao = (kieu: "thuong" | "khan" = "thuong") => {
  try {
    const ctx = new AudioContext()
    const not = (tanSo: number, batDau: number) => {
      const osc = ctx.createOscillator()
      osc.frequency.value = tanSo
      osc.connect(ctx.destination)
      osc.start(ctx.currentTime + batDau)
      osc.stop(ctx.currentTime + batDau + 0.15)
    }
    not(880, 0)
    if (kieu === "khan") not(660, 0.22)
    setTimeout(() => void ctx.close(), 800)
  } catch { /* máy không phát được âm thanh */ }
}

const KHOA_AM_BAO = "cdc_gv_am_bao"
export const docAmBao = () => {
  try {
    return localStorage.getItem(KHOA_AM_BAO) !== "tat"
  } catch {
    return true
  }
}
export const ghiAmBao = (bat: boolean) => {
  try {
    localStorage.setItem(KHOA_AM_BAO, bat ? "bat" : "tat")
  } catch { /* bỏ qua */ }
}

// ---------------------------------------------------------------- ngày giờ (server gửi giờ VN không kèm múi giờ)

/** "2026-12-16" | "2026-12-16T19:30:00" -> "16/12/2026" */
export const ngayVn = (iso?: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "—")
/** -> "19:30 16/12" */
export const gioNgay = (iso?: string | null) => (iso ? `${iso.slice(11, 16)} ${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "—")

export const TRANG_THAI_DIEM_DANH: { value: number; label: string; mau: string; nen: string }[] = [
  { value: 1, label: "Có mặt", mau: "#0B7A68", nen: "#D3F6EE" },
  { value: 2, label: "Đi muộn", mau: "#8A5A00", nen: "#FFF0C7" },
  { value: 0, label: "Vắng KP", mau: "#C00041", nen: "#FFE0EA" },
  { value: 3, label: "Vắng CP", mau: "#B35F00", nen: "#FFE3C7" },
  { value: 4, label: "Học bù", mau: "#0665BF", nen: "#D6E8FA" },
  { value: 5, label: "Không học", mau: "#4A4060", nen: "#EFEAF5" },
]
