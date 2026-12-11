import type { HoSoTomTat, LichSuPhuHuynh } from "@shared/types"
import { useState } from "react"
import { hhmm, ngayVn } from "../gio"
import { Logo } from "../thanhPhan/Logo"

const MAU = { tot: "#0B7A68", canh_bao: "#B35F00", xau: "#C00041" }

export function PhuHuynh({ hoSo, onQuayLai }: { hoSo: HoSoTomTat; onQuayLai: () => void }) {
  const [pin, setPin] = useState("")
  const [loi, setLoi] = useState<string>()
  const [ls, setLs] = useState<LichSuPhuHuynh>()

  const mo = async () => {
    setLoi(undefined)
    const kq = await window.cdc.lichSuPhuHuynh(hoSo.id, pin)
    if (kq.ok) setLs(kq.data)
    else setLoi(kq.loi)
  }

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", overflow: "auto" }}>
      <div style={{ height: 6, background: "linear-gradient(90deg,#7F26C4 0%,#0665BF 55%,#25D9BC 100%)" }} />
      <div style={{ display: "flex", alignItems: "center", gap: 20, padding: "16px 40px", background: "#fff", borderBottom: "1px solid #E6DCF3" }}>
        <Logo cao={30} />
        <div style={{ fontSize: 18, fontWeight: 700, flex: 1 }}>Dành cho phụ huynh · {hoSo.ho_ten}</div>
        <button type="button" onClick={onQuayLai} style={{ border: 0, background: "none", color: "#7F26C4", fontWeight: 700, fontSize: 16 }}>← Quay lại</button>
      </div>

      {!ls && (
        <form style={{ flex: 1, display: "grid", placeItems: "center" }} onSubmit={(e) => { e.preventDefault(); void mo() }}>
          <div className="the" style={{ width: 460, borderTop: "8px solid #7F26C4", display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="mat-mo">Lịch sử học tập</div>
            <div style={{ fontSize: 28, fontWeight: 800 }}>Nhập mã PIN phụ huynh</div>
            <div style={{ fontSize: 15, color: "#6B5F7E" }}>Mã PIN gồm 6 số, trung tâm gửi cho phụ huynh khi đăng ký.</div>
            <label htmlFor="pin" style={{ fontSize: 14, fontWeight: 700, color: "#4A4060" }}>Mã PIN</label>
            <input id="pin" type="password" inputMode="numeric" maxLength={6} className="o-nhap mono" style={{ fontSize: 28, letterSpacing: 8 }}
              placeholder="••••••" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} autoFocus />
            {loi && <div className="loi">{loi}</div>}
            <button type="submit" className="nut nut-chinh" disabled={pin.length < 6}>Xem lịch sử</button>
          </div>
        </form>
      )}

      {ls && (
        <div style={{ padding: "28px 40px", display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 12 }}>
            {([["Buổi tháng này", ls.thang.so_buoi, "#1E1430"], ["Đúng giờ", ls.thang.dung_gio, "#0B7A68"],
               ["Muộn", ls.thang.muon, "#B35F00"], ["Vi phạm", ls.thang.vi_pham, "#C00041"]] as const).map(([ten, so, mau]) => (
              <div key={ten} className="the" style={{ padding: "14px 18px" }}>
                <div style={{ fontSize: 14, color: "#6B5F7E", fontWeight: 600 }}>{ten}</div>
                <div style={{ fontSize: 30, fontWeight: 800, color: mau }}>{so}</div>
              </div>
            ))}
          </div>
          {ls.thieu_du_lieu.map((g) => (
            <div key={g.tu} className="bao-cam">
              <span><b>Thiếu dữ liệu</b> từ {hhmm(g.tu)} đến {hhmm(g.den)} ngày {g.tu.slice(8, 10)}/{g.tu.slice(5, 7)}. Máy mất kết nối trong khoảng này.</span>
            </div>
          ))}
          <div className="bang">
            <div className="bang-hang bang-dau"><div>NGÀY</div><div>BUỔI</div><div>VÀO</div><div>RA</div><div>GHI NHẬN</div></div>
            {ls.buoi.map((b) => (
              <div key={`${b.ngay}-${b.buoi}`} className="bang-hang">
                <div style={{ fontWeight: 600 }}>{ngayVn(b.ngay)}</div>
                <div>{b.buoi}</div>
                <div>{hhmm(b.vao)}</div>
                <div>{hhmm(b.ra)}</div>
                <div style={{ color: MAU[b.muc], fontWeight: b.muc === "tot" ? 600 : 700 }}>{b.ghi_nhan}</div>
              </div>
            ))}
            {ls.buoi.length === 0 && <div style={{ padding: 20, color: "#6B5F7E" }}>Chưa có buổi học nào.</div>}
          </div>
        </div>
      )}
    </div>
  )
}
