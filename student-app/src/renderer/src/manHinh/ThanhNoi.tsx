import type { TrangThaiPhien } from "@shared/types"
import { useEffect, useState } from "react"
import { phutToi } from "../gio"

/** Thanh nhỏ luôn nổi khi em làm bài trong IDE. */
export function ThanhNoi() {
  const [phien, setPhien] = useState<TrangThaiPhien | null>(null)
  const [, setNhip] = useState(0)

  useEffect(() => {
    void window.cdc.phienHienTai().then(setPhien)
    const t = setInterval(() => { void window.cdc.phienHienTai().then(setPhien); setNhip((n) => n + 1) }, 15_000)
    const huy = window.cdc.onThongBao((tb) => {
      if (tb.loai === "trang_thai") setPhien(tb.trangThai)
      if (tb.loai === "ket_thuc") setPhien(null)
    })
    return () => { clearInterval(t); huy() }
  }, [])

  return (
    <div className="thanh-noi">
      <span style={{ width: 8, height: 8, borderRadius: "50%", background: phien?.ketNoi === false ? "#FFB86B" : "#25D9BC" }} />
      <div style={{ flex: 1, fontSize: 14, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {phien ? `${phien.vaoLop.ten_lop} · còn ${phutToi(phien.vaoLop.ket_thuc)}′` : "Code Dream Class"}
      </div>
      <button type="button" className="nut nut-chinh" style={{ height: 36, padding: "0 16px", fontSize: 14 }}
        onClick={() => void window.cdc.veLopHoc()}>← Về lớp học</button>
    </div>
  )
}
