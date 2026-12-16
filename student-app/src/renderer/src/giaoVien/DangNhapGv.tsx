import type { HoSoTomTat, PhienGv } from "@shared/types"
import { useState } from "react"
import { ChonVaiTro } from "../thanhPhan/ChonVaiTro"
import { Logo } from "../thanhPhan/Logo"

const NHAN = { fontSize: 16, fontWeight: 700, color: "#4A4060" } as const

/** Đăng nhập giáo viên bằng tài khoản QLTT trung tâm cấp (cả GV trung tâm lẫn GV ngoài). */
export function DangNhapGv({ hoSoHocSinh, onXong, onQuayLai }: {
  /** học sinh đang đăng nhập trên máy (đăng nhập GV không đụng tới em) */
  hoSoHocSinh?: HoSoTomTat; onXong: (p: PhienGv) => void; onQuayLai: () => void
}) {
  const [ten, setTen] = useState("")
  const [matKhau, setMatKhau] = useState("")
  const [ghiNho, setGhiNho] = useState(!hoSoHocSinh)
  const [loi, setLoi] = useState<string>()
  const [dangGui, setDangGui] = useState(false)

  const gui = async () => {
    setDangGui(true)
    setLoi(undefined)
    try {
      const kq = await window.cdc.gv.dangNhap(ten, matKhau, ghiNho)
      if (kq.ok && kq.data) onXong(kq.data)
      else setLoi(kq.loi)
    } finally {
      setDangGui(false)
    }
  }

  return (
    <div className="vao-lop">
      <div className="vao-lop-trai">
        <Logo sang cao={40} />
        <div style={{ marginTop: 40, display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="mat-mo" style={{ color: "#25D9BC" }}>Code Dream Class · Giáo viên</div>
          <div style={{ fontSize: 40, fontWeight: 800, lineHeight: 1.15 }}>Dạy lớp ngay trên app</div>
          <div style={{ fontSize: 18, lineHeight: 1.5, color: "#DCCDF2" }}>
            Xem lớp của thầy cô, duyệt học viên xin vào lớp, giám sát buổi học, điểm danh — không cần mở trình duyệt.
          </div>
        </div>
        <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 8, color: "#DCCDF2", fontSize: 15 }}>
          <li>Cửa sổ nổi luôn nằm trên Meet, báo ngay khi có em vi phạm</li>
          <li>Nhắc nhở, mở lại IDE, mở khoá máy từng em</li>
          <li>Điểm danh tự gợi ý theo giờ em vào lớp</li>
        </ul>
      </div>
      <form className="vao-lop-phai" style={{ maxWidth: 640 }} onSubmit={(e) => { e.preventDefault(); void gui() }}>
        <ChonVaiTro vaiTro="giao_vien" onDoi={onQuayLai} />
        <div style={{ fontSize: 36, fontWeight: 800, lineHeight: 1.2 }}>Đăng nhập giáo viên</div>
        <div style={{ fontSize: 15, color: "#6B5F7E" }}>Dùng tài khoản trung tâm cấp cho thầy cô (tài khoản đăng nhập trang quản lý).</div>
        <label htmlFor="gv-ten" style={NHAN}>Tên đăng nhập</label>
        <input id="gv-ten" className="o-nhap" autoComplete="username" spellCheck={false} autoFocus value={ten}
          onChange={(e) => setTen(e.target.value)} />
        <label htmlFor="gv-mk" style={NHAN}>Mật khẩu</label>
        <input id="gv-mk" className="o-nhap" type="password" autoComplete="current-password" value={matKhau}
          onChange={(e) => setMatKhau(e.target.value)} />
        <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 16, color: "#4A4060", cursor: "pointer" }}>
          <input type="checkbox" checked={ghiNho} onChange={(e) => setGhiNho(e.target.checked)}
            style={{ width: 20, height: 20, accentColor: "#7F26C4" }} />
          Ghi nhớ đăng nhập trên máy này
        </label>
        <div style={{ fontSize: 14, color: "#6B5F7E", marginTop: -12, paddingLeft: 30 }}>
          {ghiNho ? "Lần sau mở app sẽ vào thẳng màn giáo viên. Chỉ chọn trên máy riêng của thầy cô."
            : "Đóng cửa sổ app là tự đăng xuất — nên dùng khi đăng nhập trên máy của học sinh."}
        </div>
        {hoSoHocSinh && (
          <div className="bao-xanh" style={{ fontSize: 15 }}>
            Máy đang đăng nhập cho học sinh {hoSoHocSinh.ho_ten}. Em vẫn giữ nguyên đăng nhập; thầy cô đăng xuất giáo viên là về lại màn của em.
          </div>
        )}
        {loi && <div className="loi">{loi}</div>}
        <div style={{ display: "flex", gap: 16, marginTop: 12 }}>
          <button type="submit" className="nut nut-chinh nut-lon" disabled={dangGui || !ten.trim() || !matKhau}>
            {dangGui ? "Đang đăng nhập…" : "Đăng nhập"}</button>
        </div>
        <div style={{ fontSize: 14, color: "#6B5F7E" }}>Quên mật khẩu: thầy cô liên hệ trung tâm để được cấp lại.</div>
      </form>
    </div>
  )
}
