import type { CachDangNhap, HoSoTomTat, MaLopInfo } from "@shared/types"
import { useState } from "react"
import { Logo } from "../thanhPhan/Logo"

const TAB: { id: CachDangNhap; ten: string; nhan: string; goiY: string; viDu: string }[] = [
  { id: "mat_khau", ten: "Mật khẩu", nhan: "Mật khẩu",
    goiY: "Mật khẩu do trung tâm gửi phụ huynh. Quên mật khẩu: nhờ phụ huynh nhắn CSKH để được cấp lại.", viDu: "••••••••" },
  { id: "ma_lop", ten: "Mã lớp", nhan: "Mã lớp",
    goiY: "Mã lớp thầy cô gửi (dùng chung cả lớp). Chưa có Mã học viên cũng vào được bằng họ tên + ngày sinh.", viDu: "ABC123" },
  { id: "ma_kich_hoat", ten: "Mã kích hoạt", nhan: "Mã kích hoạt",
    goiY: "Mã gồm 10 chữ và số, dùng một lần. Nhập sai 5 lần mã sẽ bị huỷ.", viDu: "XXXX-XXXX-XX" },
]

const NHAN = { fontSize: 16, fontWeight: 700, color: "#4A4060" } as const
const NUT_CHON = { height: 72, fontSize: 18, flex: 1, textAlign: "left", padding: "0 20px" } as const

/** Các bước khi vào bằng mã lớp */
type BuocMaLop = "ma" | "ai" | "ma_hv" | "da_hoc" | "thong_tin"

/**
 * Đăng nhập máy học. Mỗi máy chỉ một học sinh: đăng nhập em khác thì em đang đăng nhập bị đăng xuất.
 * Mã lớp: nhập mã → "Em có Mã học viên không?" → có: nhập Mã HV · không: "Em đã học chưa?" → họ tên + ngày sinh
 * (chưa học thì điền thêm lớp, trường, SĐT phụ huynh) → xin vào lớp (thầy cô duyệt hoặc vào luôn).
 */
export function KichHoat({ hoSoHienTai, onXong, onHuy }: {
  hoSoHienTai?: HoSoTomTat; onXong: (thongBao?: string) => void; onHuy: () => void
}) {
  const [tab, setTab] = useState<CachDangNhap>("mat_khau")
  const [maHv, setMaHv] = useState("")
  const [ma, setMa] = useState("")
  const [lop, setLop] = useState<MaLopInfo>()
  const [buoc, setBuoc] = useState<BuocMaLop>("ma")
  const [daHoc, setDaHoc] = useState(false)
  const [tt, setTt] = useState({ ho_ten: "", ngay_sinh: "", lop: "", truong: "", sdt_ph: "" })
  const [loi, setLoi] = useState<string>()
  const [dangGui, setDangGui] = useState(false)
  const t = TAB.find((x) => x.id === tab)!
  const laMaLop = tab === "ma_lop"
  const buocLop: BuocMaLop | undefined = laMaLop ? buoc : undefined
  const laForm = buocLop === "thong_tin"

  const sangBuoc = (b: BuocMaLop) => { setBuoc(b); setLoi(undefined) }

  const gui = async () => {
    setDangGui(true)
    setLoi(undefined)
    try {
      if (buocLop === "ma") {
        const kq = await window.cdc.kiemTraMaLop(ma)
        if (kq.ok && kq.data) { setLop(kq.data); setBuoc("ai") } else setLoi(kq.loi)
        return
      }
      if (laForm) {
        const kq = await window.cdc.vaoBangMaLop(ma, { ...tt, da_hoc: daHoc })
        if (kq.ok) onXong(kq.data?.xinVao?.thong_bao)
        else setLoi(kq.loi)
        return
      }
      const kq = await window.cdc.kichHoat(maHv, ma, tab)
      if (kq.ok) onXong()
      else setLoi(kq.loi)
    } finally {
      setDangGui(false)
    }
  }

  const moGiaoVien = async () => {
    const kq = await window.cdc.moGiaoVien()
    if (!kq.ok) setLoi(kq.loi)
  }

  const doiTab = (moi: CachDangNhap) => { setTab(moi); setMa(""); setLop(undefined); setBuoc("ma"); setLoi(undefined) }
  const sua = (k: keyof typeof tt) => (e: React.ChangeEvent<HTMLInputElement>) => setTt({ ...tt, [k]: e.target.value })

  const coTheGui = buocLop === "ma" ? !!ma.trim()
    : laForm ? tt.ho_ten.trim().length >= 2 && !!tt.ngay_sinh
    : !!maHv.trim() && !!ma.trim()
  const nutGui = dangGui ? "Đang gửi…" : buocLop === "ma" ? "Tiếp tục" : laForm ? (lop?.can_duyet ? "Xin vào lớp" : "Vào lớp") : "Đăng nhập"
  const quayLai: Partial<Record<BuocMaLop, BuocMaLop>> = { ai: "ma", ma_hv: "ai", da_hoc: "ai", thong_tin: "da_hoc" }
  const tieuDe = laForm ? (daHoc ? "Tìm lại hồ sơ của em" : "Thông tin của em")
    : buocLop === "ai" || buocLop === "da_hoc" ? `Lớp ${lop?.ten_lop ?? ""}` : "Em là học viên nào?"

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
          <div style={{ fontSize: 15, color: "#DCCDF2" }}>Thầy cô dạy lớp?</div>
          <button type="button" className="nut" style={{ height: 48, alignSelf: "flex-start" }} onClick={() => void moGiaoVien()}>
            Đăng nhập giáo viên
          </button>
        </div>
      </div>
      <form className="vao-lop-phai" style={{ maxWidth: 720 }} onSubmit={(e) => { e.preventDefault(); void gui() }}>
        <div style={{ height: 6, width: 120, borderRadius: 999, background: "linear-gradient(90deg,#0665BF,#25D9BC)" }} />
        <div style={{ fontSize: 36, fontWeight: 800, lineHeight: 1.2 }}>{tieuDe}</div>
        {hoSoHienTai && (
          <div className="loi" style={{ background: "#FFF6E5", color: "#8A5A00" }}>
            Máy đang đăng nhập cho {hoSoHienTai.ho_ten}. Đăng nhập em khác thì {hoSoHienTai.ho_ten} sẽ bị đăng xuất khỏi máy này.
          </div>
        )}
        {(!laMaLop || buocLop === "ma") && (
          <div role="tablist" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {TAB.map((x) => (
              <button key={x.id} type="button" role="tab" aria-selected={x.id === tab} onClick={() => doiTab(x.id)}
                className={`nut ${x.id === tab ? "nut-chinh" : ""}`} style={{ height: 40, fontSize: 15 }}>{x.ten}</button>
            ))}
          </div>
        )}

        {buocLop === "ma" && (
          <>
            <label htmlFor="o-ma" style={NHAN}>Mã lớp</label>
            <input id="o-ma" className="o-nhap mono" placeholder="ABC123" maxLength={14} autoComplete="off" spellCheck={false}
              value={ma} autoFocus onChange={(e) => setMa(e.target.value.toUpperCase())} />
          </>
        )}

        {buocLop === "ai" && (
          <>
            <div style={{ fontSize: 20, fontWeight: 700 }}>Em có Mã học viên Code Dream không?</div>
            <div style={{ display: "flex", gap: 12 }}>
              <button type="button" className="nut" style={NUT_CHON} onClick={() => sangBuoc("ma_hv")}>
                Có<br /><span style={{ fontSize: 14, fontWeight: 400 }}>Em là học viên trung tâm</span></button>
              <button type="button" className="nut" style={NUT_CHON} onClick={() => sangBuoc("da_hoc")}>
                Không có<br /><span style={{ fontSize: 14, fontWeight: 400 }}>Em vào bằng họ tên + ngày sinh</span></button>
            </div>
          </>
        )}

        {buocLop === "da_hoc" && (
          <>
            <div style={{ fontSize: 20, fontWeight: 700 }}>Em đã từng học ở Code Dream (vào lớp bằng app này) chưa?</div>
            <div style={{ display: "flex", gap: 12 }}>
              <button type="button" className="nut" style={NUT_CHON} onClick={() => { setDaHoc(true); sangBuoc("thong_tin") }}>
                Rồi, em đã học<br /><span style={{ fontSize: 14, fontWeight: 400 }}>Dùng tiếp hồ sơ cũ của em</span></button>
              <button type="button" className="nut" style={NUT_CHON} onClick={() => { setDaHoc(false); sangBuoc("thong_tin") }}>
                Chưa, lần đầu<br /><span style={{ fontSize: 14, fontWeight: 400 }}>Tạo hồ sơ mới</span></button>
            </div>
          </>
        )}

        {laForm && (
          <>
            <div style={{ fontSize: 15, color: "#6B5F7E" }}>
              {daHoc ? "Nhập đúng họ tên (có dấu) và ngày sinh em đã dùng lần trước."
                : `Thầy cô lớp ${lop?.ten_lop ?? ""} sẽ thấy thông tin này${lop?.can_duyet ? " và duyệt cho em vào lớp" : ""}.`}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }}>
              <label style={NHAN}>Họ và tên <span style={{ color: "#C0392B" }}>*</span>
                <input className="o-nhap" placeholder="Nguyễn Văn An" maxLength={255} value={tt.ho_ten} onChange={sua("ho_ten")} autoFocus /></label>
              <label style={NHAN}>Ngày sinh <span style={{ color: "#C0392B" }}>*</span>
                <input className="o-nhap" type="date" min="1950-01-01" max={new Date().toISOString().slice(0, 10)} value={tt.ngay_sinh}
                  onChange={sua("ngay_sinh")} /></label>
            </div>
            {!daHoc && (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 3fr", gap: 12 }}>
                  <label style={NHAN}>Lớp
                    <input className="o-nhap" placeholder="7A" maxLength={50} value={tt.lop} onChange={sua("lop")} /></label>
                  <label style={NHAN}>Trường
                    <input className="o-nhap" placeholder="THCS ..." maxLength={255} value={tt.truong} onChange={sua("truong")} /></label>
                </div>
                <label style={NHAN}>SĐT phụ huynh
                  <input className="o-nhap" inputMode="tel" placeholder="09..." maxLength={15} value={tt.sdt_ph}
                    onChange={(e) => setTt({ ...tt, sdt_ph: e.target.value.replace(/[^0-9+ .]/g, "") })} /></label>
              </>
            )}
          </>
        )}

        {(buocLop === "ma_hv" || !laMaLop) && (
          <>
            <label htmlFor="o-ten" style={NHAN}>Mã học viên</label>
            <input id="o-ten" className="o-nhap mono" placeholder="HV000123" value={maHv} onChange={(e) => setMaHv(e.target.value)}
              autoFocus />
            {!laMaLop && (
              <>
                <label htmlFor="o-ma" style={NHAN}>{t.nhan}</label>
                <input id="o-ma" className="o-nhap mono" placeholder={t.viDu} maxLength={tab === "mat_khau" ? 64 : 14} autoComplete="off"
                  spellCheck={false} type={tab === "mat_khau" ? "password" : "text"} value={ma}
                  onChange={(e) => setMa(tab === "mat_khau" ? e.target.value : e.target.value.toUpperCase())} />
              </>
            )}
          </>
        )}
        {(!laMaLop || buocLop === "ma") && <div style={{ fontSize: 14, color: "#6B5F7E" }}>{t.goiY}</div>}
        {loi && <div className="loi">{loi}</div>}
        <div style={{ display: "flex", gap: 16, marginTop: 12 }}>
          {buocLop !== "ai" && buocLop !== "da_hoc" && (
            <button type="submit" className="nut nut-chinh nut-lon" disabled={dangGui || !coTheGui}>{nutGui}</button>
          )}
          {buocLop && quayLai[buocLop] && (
            <button type="button" className="nut" style={{ height: 64 }} onClick={() => sangBuoc(quayLai[buocLop]!)}>Quay lại</button>
          )}
          {(!buocLop || buocLop === "ma") && hoSoHienTai && (
            <button type="button" className="nut" style={{ height: 64 }} onClick={onHuy}>Quay lại</button>
          )}
        </div>
      </form>
    </div>
  )
}
