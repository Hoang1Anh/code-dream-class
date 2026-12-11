import type { CachDangNhap } from "@shared/types"
import { useState } from "react"
import { Logo } from "../thanhPhan/Logo"

type Tab = CachDangNhap | "ngoai"

const TAB: { id: Tab; ten: string; nhan: string; goiY: string; viDu: string }[] = [
  { id: "mat_khau", ten: "Mật khẩu", nhan: "Mật khẩu",
    goiY: "Mật khẩu do trung tâm gửi phụ huynh. Quên mật khẩu: nhờ phụ huynh nhắn CSKH để được cấp lại.", viDu: "••••••••" },
  { id: "ma_lop", ten: "Mã lớp", nhan: "Mã lớp",
    goiY: "Mã lớp thầy cô gửi trong nhóm lớp (dùng chung cả lớp). Em phải có tên trong lớp đó.", viDu: "ABC123" },
  { id: "ma_kich_hoat", ten: "Mã kích hoạt", nhan: "Mã kích hoạt",
    goiY: "Mã gồm 10 chữ và số, dùng một lần. Nhập sai 5 lần mã sẽ bị huỷ.", viDu: "XXXX-XXXX-XX" },
  { id: "ngoai", ten: "Học viên ngoài", nhan: "Mã buổi học",
    goiY: "Em không phải học viên trung tâm: nhập họ tên và mã buổi thầy cô cho.", viDu: "ABC123" },
]

export function KichHoat({ coHoSo, onXong, onHuy }: { coHoSo: boolean; onXong: () => void; onHuy: () => void }) {
  const [tab, setTab] = useState<Tab>("mat_khau")
  const [ten, setTen] = useState("")
  const [ma, setMa] = useState("")
  const [loi, setLoi] = useState<string>()
  const [dangGui, setDangGui] = useState(false)
  const t = TAB.find((x) => x.id === tab)!
  const laNgoai = tab === "ngoai"

  const gui = async () => {
    setDangGui(true)
    setLoi(undefined)
    const kq = laNgoai ? await window.cdc.thamGiaNgoai(ten, ma) : await window.cdc.kichHoat(ten, ma, tab)
    setDangGui(false)
    if (kq.ok) onXong()
    else setLoi(kq.loi)
  }

  const moGiaoVien = async () => {
    const kq = await window.cdc.moGiaoVien()
    if (!kq.ok) setLoi(kq.loi)
  }

  const doiTab = (moi: Tab) => { setTab(moi); setMa(""); setLoi(undefined) }

  return (
    <div className="vao-lop">
      <div className="vao-lop-trai">
        <Logo sang cao={40} />
        <div style={{ marginTop: 40, display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="mat-mo" style={{ color: "#25D9BC" }}>Code Dream Class</div>
          <div style={{ fontSize: 40, fontWeight: 800, lineHeight: 1.15 }}>Đăng nhập máy học</div>
          <div style={{ fontSize: 18, lineHeight: 1.5, color: "#DCCDF2" }}>
            Đăng nhập một lần, máy sẽ ghi nhớ em. Sau đó em chỉ cần chọn lớp để vào học.
          </div>
        </div>
        <div style={{ marginTop: "auto", paddingTop: 32, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 15, color: "#DCCDF2" }}>Thầy cô dạy học viên ngoài trung tâm?</div>
          <button type="button" className="nut" style={{ height: 48, alignSelf: "flex-start" }} onClick={() => void moGiaoVien()}>
            Đăng nhập giáo viên
          </button>
        </div>
      </div>
      <form className="vao-lop-phai" style={{ maxWidth: 720 }} onSubmit={(e) => { e.preventDefault(); void gui() }}>
        <div style={{ height: 6, width: 120, borderRadius: 999, background: "linear-gradient(90deg,#0665BF,#25D9BC)" }} />
        <div style={{ fontSize: 40, fontWeight: 800 }}>{laNgoai ? "Vào buổi học" : "Em là học viên nào?"}</div>
        <div role="tablist" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {TAB.map((x) => (
            <button key={x.id} type="button" role="tab" aria-selected={x.id === tab} onClick={() => doiTab(x.id)}
              className={`nut ${x.id === tab ? "nut-chinh" : ""}`} style={{ height: 40, fontSize: 15 }}>{x.ten}</button>
          ))}
        </div>
        <label htmlFor="o-ten" style={{ fontSize: 16, fontWeight: 700, color: "#4A4060" }}>{laNgoai ? "Họ và tên" : "Mã học viên"}</label>
        <input id="o-ten" className={`o-nhap ${laNgoai ? "" : "mono"}`} placeholder={laNgoai ? "Nguyễn Văn An" : "HV000123"}
          value={ten} onChange={(e) => setTen(e.target.value)} autoFocus />
        <label htmlFor="o-ma" style={{ fontSize: 16, fontWeight: 700, color: "#4A4060" }}>{t.nhan}</label>
        <input id="o-ma" className="o-nhap mono" placeholder={t.viDu} maxLength={tab === "mat_khau" ? 64 : 14} autoComplete="off"
          spellCheck={false} type={tab === "mat_khau" ? "password" : "text"} value={ma}
          onChange={(e) => setMa(tab === "mat_khau" ? e.target.value : e.target.value.toUpperCase())} />
        <div style={{ fontSize: 14, color: "#6B5F7E" }}>{t.goiY}</div>
        {loi && <div className="loi">{loi}</div>}
        <div style={{ display: "flex", gap: 16, marginTop: 12 }}>
          <button type="submit" className="nut nut-chinh nut-lon" disabled={dangGui || !ten.trim() || !ma.trim()}>
            {dangGui ? "Đang đăng nhập…" : laNgoai ? "Vào buổi" : "Đăng nhập"}
          </button>
          {coHoSo && <button type="button" className="nut" style={{ height: 64 }} onClick={onHuy}>Quay lại</button>}
        </div>
      </form>
    </div>
  )
}
