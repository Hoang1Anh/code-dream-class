import { type PhienGv, QUYEN_GV } from "@shared/types"
import { useEffect, useState } from "react"
import { Logo } from "../thanhPhan/Logo"
import { ChiTietLop } from "./ChiTietLop"
import { GiamSat } from "./GiamSat"
import { LopCuaToi } from "./LopCuaToi"
import { VungToast } from "./chung"

type Man = { ten: "lop" } | { ten: "chi_tiet"; lopId: string } | { ten: "giam_sat"; buoiHocId: string; tu: Man }

/** Khung chế độ giáo viên: thanh trên + các màn Lớp của tôi / Chi tiết lớp / Giám sát buổi. */
export function GiaoVien({ phien, onDangXuat }: { phien: PhienGv; onDangXuat: () => void }) {
  const [man, setMan] = useState<Man>({ ten: "lop" })
  const coDieuKhien = phien.quyen.includes(QUYEN_GV.DIEU_KHIEN)

  // bấm "Mở lưới" ở cửa sổ nổi
  useEffect(() => window.cdc.gv.onMoBuoi((buoiHocId) => setMan((m) => (
    m.ten === "giam_sat" && m.buoiHocId === buoiHocId ? m : { ten: "giam_sat", buoiHocId, tu: m.ten === "giam_sat" ? m.tu : m }))), [])

  const giamSat = (buoiHocId: string) => setMan((m) => ({ ten: "giam_sat", buoiHocId, tu: m }))

  const dangXuat = async () => {
    if (!window.confirm("Đăng xuất tài khoản giáo viên khỏi máy này?")) return
    await window.cdc.gv.dangXuat()
    onDangXuat()
  }

  return (
    <div className="gv">
      <header className="gv-dau">
        <Logo sang cao={28} />
        <span className="pill" style={{ background: "#25D9BC", color: "#0B2E28" }}>Giáo viên</span>
        <nav className="gv-nav">
          <button type="button" className={man.ten !== "giam_sat" ? "chon" : ""} onClick={() => setMan({ ten: "lop" })}>Lớp của tôi</button>
          {man.ten === "giam_sat" && <button type="button" className="chon">Giám sát buổi</button>}
        </nav>
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 14, color: "#DCCDF2" }}>{phien.tenDangNhap}</span>
        <button type="button" className="gv-nut nho toi" onClick={() => void dangXuat()}>Đăng xuất</button>
      </header>

      {man.ten === "lop" && <LopCuaToi onMoLop={(lopId) => setMan({ ten: "chi_tiet", lopId })} onGiamSat={giamSat} />}
      {man.ten === "chi_tiet" && <ChiTietLop lopId={man.lopId} onQuayLai={() => setMan({ ten: "lop" })} onGiamSat={giamSat} />}
      {man.ten === "giam_sat" && (
        <GiamSat key={man.buoiHocId} buoiHocId={man.buoiHocId} coDieuKhien={coDieuKhien} onQuayLai={() => setMan(man.tu)} />
      )}
      <VungToast />
    </div>
  )
}
