import type { HoSoTomTat, LichHocBuoi, LopCuaEm } from "@shared/types"
import { useEffect, useState } from "react"
import { hhmm, ngayHomNay, ngayVn, phutToi } from "../gio"
import { Logo } from "../thanhPhan/Logo"

interface Props {
  dsHoSo: HoSoTomTat[]
  hoSoMacDinh?: string
  thongBao?: string
  /** kết quả xin vào lớp vừa gửi (vd "Em đã xin vào lớp …, chờ thầy cô duyệt") */
  thongBaoXin?: string
  onDaVaoLop: () => void
  onThemHoSo: () => void
  onPhuHuynh: (hoSo: HoSoTomTat) => void
  onLichHoc: (hoSo: HoSoTomTat) => void
  onDaDangXuat: () => void
  onGiaoVien: () => void
}

export function VaoLop({ dsHoSo, hoSoMacDinh, thongBao, thongBaoXin, onDaVaoLop, onThemHoSo, onPhuHuynh, onLichHoc, onDaDangXuat, onGiaoVien }: Props) {
  const me = dsHoSo.find((h) => h.id === hoSoMacDinh) ?? dsHoSo[0]
  const [dsLop, setDsLop] = useState<LopCuaEm[]>()
  const [chonLop, setChonLop] = useState<string>()
  const [loi, setLoi] = useState<string>()
  const [thuMuc, setThuMuc] = useState<string>("")
  const [dsThuMuc, setDsThuMuc] = useState<string[]>([])
  const [dangVao, setDangVao] = useState(false)
  const [, setNhip] = useState(0)
  const [keTiep, setKeTiep] = useState<LichHocBuoi>()
  const [moXin, setMoXin] = useState(false)
  const [maXin, setMaXin] = useState("")
  const [baoXin, setBaoXin] = useState(thongBaoXin)
  const [taiLaiLop, setTaiLaiLop] = useState(0)

  useEffect(() => {
    let huy = false
    const tai = async () => {
      const kq = await window.cdc.lopCuaEm(me.id)
      if (huy) return
      if (kq.ok) { setDsLop(kq.data ?? []); setLoi(undefined) } else setLoi(kq.loi)
    }
    setDsLop(undefined)
    setChonLop(undefined)
    void tai()
    void window.cdc.dsThuMucGoiY(me.id).then((ds) => { setDsThuMuc(ds); setThuMuc(ds[0] ?? "") })
    const t = setInterval(() => { void tai(); setNhip((n) => n + 1) }, 30_000)
    return () => { huy = true; clearInterval(t) }
  }, [me.id, taiLaiLop])

  const xinVao = async () => {
    setLoi(undefined)
    const kq = await window.cdc.xinVaoLop(me.id, maXin)
    if (!kq.ok || !kq.data) { setLoi(kq.loi); return }
    setBaoXin(kq.data.thong_bao)
    setMoXin(false)
    setMaXin("")
    setTaiLaiLop((n) => n + 1)
  }

  // buổi kế tiếp từ lịch đã lưu (hiện khi hôm nay không còn buổi)
  useEffect(() => {
    const tai = () => void window.cdc.lichHoc(me.id, false).then((l) =>
      setKeTiep(l?.buoi.find((b) => b.trang_thai === "sap" && b.ngay > ngayHomNay())))
    tai()
    return window.cdc.onLichDoi(tai)
  }, [me.id])

  const coBuoi = (dsLop ?? []).filter((l) => l.buoi)
  const lop = coBuoi.find((l) => l.lop_id === chonLop) ?? (coBuoi.length === 1 ? coBuoi[0] : undefined)
  const buoi = lop?.buoi ?? (dsLop && coBuoi.length === 0 ? null : undefined)

  const vao = async () => {
    if (!buoi) return
    setDangVao(true)
    const kq = await window.cdc.vaoLop(me.id, buoi.buoi_hoc_id, thuMuc)
    setDangVao(false)
    if (kq.ok) onDaVaoLop()
    else setLoi(kq.loi)
  }

  const dangXuat = async () => {
    if (!window.confirm(`Đăng xuất ${me.ho_ten} khỏi máy này?`)) return
    const kq = await window.cdc.dangXuat()
    if (kq.ok) onDaDangXuat()
    else setLoi(kq.loi)
  }

  const conPhutMo = buoi && !buoi.co_the_vao ? phutToi(buoi.mo_lop_luc) : 0

  return (
    <div className="vao-lop">
      <div className="vao-lop-trai">
        <Logo sang cao={44} />
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 40 }}>
          <div className="mat-mo" style={{ color: "#25D9BC" }}>Code Dream Class</div>
          <div style={{ fontSize: 40, fontWeight: 800, lineHeight: 1.15 }}>Chào em,<br />sẵn sàng vào lớp nhé!</div>
          <div style={{ fontSize: 18, lineHeight: 1.5, color: "#DCCDF2" }}>Trong giờ học, máy sẽ chỉ mở Meet, trang luyện tập và IDE để em tập trung học.</div>
        </div>
        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
          <div className="mat-mo" style={{ color: "#C9A7F5", letterSpacing: 2 }}>Đang đăng nhập</div>
          <div className="ho-so chon">
            <span className="ho-so-chu">{me.ho_ten.trim().split(" ").pop()?.[0] ?? "?"}</span>
            <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontSize: 16, fontWeight: 700 }}>{me.ho_ten}</span>
              <span style={{ fontSize: 13, color: "#DCCDF2" }}>{me.la_hoc_sinh_ngoai ? "Học viên ngoài trung tâm" : `${me.ma_hoc_sinh} · Code Dream`}</span>
            </span>
          </div>
          <button type="button" onClick={() => void dangXuat()} style={{ height: 44, borderRadius: 999, border: "1px solid rgba(255,255,255,.5)",
            background: "transparent", color: "#fff", fontSize: 15, fontWeight: 600 }}>Đăng xuất</button>
          <button type="button" className="lien-ket-gv" onClick={onGiaoVien}>Thầy cô dạy lớp? Đăng nhập giáo viên →</button>
        </div>
      </div>

      <div className="vao-lop-phai">
        <div style={{ height: 6, width: 120, borderRadius: 999, background: "linear-gradient(90deg,#0665BF,#25D9BC)" }} />
        <div style={{ fontSize: 44, fontWeight: 800, lineHeight: 1.15 }}>Bạn là {me.ho_ten}?</div>
        <div style={{ fontSize: 18, color: "#6B5F7E" }}>
          {me.la_hoc_sinh_ngoai ? "Học viên ngoài trung tâm" : `Mã học viên ${me.ma_hoc_sinh}`} · Máy đã được ghi nhớ đến {me.ghi_nho_den.slice(8, 10)}/{me.ghi_nho_den.slice(5, 7)}/{me.ghi_nho_den.slice(0, 4)}
        </div>
        {thongBao && <div className="bao-xanh">{thongBao}. Máy đã mở khoá.</div>}
        {baoXin && <div className="bao-xanh">{baoXin}</div>}

        <div className="the" style={{ borderTop: "8px solid #7F26C4", display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="mat-mo">Lớp của em · bấm vào lớp để vào học</div>
          {dsLop === undefined && <div style={{ fontSize: 18, color: "#6B5F7E" }}>Đang tải…</div>}
          {dsLop?.length === 0 && <div style={{ fontSize: 20, fontWeight: 700 }}>Em chưa có lớp nào. Bấm “Xin vào lớp” và nhập mã lớp thầy cô gửi.</div>}
          <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: 300, overflowY: "auto" }}>
            {(dsLop ?? []).map((l) => {
              const chon = lop?.lop_id === l.lop_id
              return (
                <button key={l.lop_id} type="button" disabled={!l.buoi || l.cho_duyet} onClick={() => setChonLop(l.lop_id)}
                  style={{ textAlign: "left", padding: "12px 16px", borderRadius: 14, cursor: l.buoi ? "pointer" : "default",
                    border: chon ? "2px solid #7F26C4" : "1px solid #E6DCF3", background: chon ? "#F6EEFF" : "#fff",
                    opacity: l.buoi ? 1 : 0.65, display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                  <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontSize: 18, fontWeight: 800 }}>{l.ten_lop}</span>
                    <span style={{ fontSize: 14, color: "#6B5F7E" }}>
                      {l.cho_duyet ? "Đang chờ thầy cô duyệt cho em vào lớp" : l.buoi
                        ? `Hôm nay ${hhmm(l.buoi.bat_dau)} – ${hhmm(l.buoi.ket_thuc)} · ${l.buoi.giao_vien || "—"}`
                        : l.buoi_ke_tiep ? `Buổi tới: ${ngayVn(l.buoi_ke_tiep.slice(0, 10))} · ${hhmm(l.buoi_ke_tiep)}` : "Chưa có lịch học"}
                    </span>
                  </span>
                  {l.buoi && <span className="mat-mo" style={{ color: l.buoi.co_the_vao ? "#0A8F6A" : "#C26A00" }}>
                    {l.buoi.co_the_vao ? "Vào được" : `Mở lúc ${hhmm(l.buoi.mo_lop_luc)}`}</span>}
                </button>
              )
            })}
          </div>
          {buoi === null && keTiep && (
            <div style={{ fontSize: 17, color: "#4A4060" }}>
              Hôm nay em không còn buổi học nào. Buổi tới: <b>{ngayVn(keTiep.ngay)} · {hhmm(keTiep.bat_dau)} – {hhmm(keTiep.ket_thuc)}</b> · {keTiep.ten_lop}.
            </div>
          )}
          {buoi && (
            <div><label htmlFor="o-dia" style={{ fontSize: 14, color: "#6B5F7E" }}>Thư mục làm bài</label>
              <select id="o-dia" value={thuMuc} onChange={(e) => setThuMuc(e.target.value)} style={{ height: 40, width: "100%",
                border: "1px solid #E6DCF3", borderRadius: 10, padding: "0 10px", fontSize: 16, fontWeight: 700, background: "#fff" }}>
                {dsThuMuc.map((d) => <option key={d}>{d}</option>)}
              </select></div>
          )}
          {moXin ? (
            <form style={{ display: "flex", gap: 10, alignItems: "center" }} onSubmit={(e) => { e.preventDefault(); void xinVao() }}>
              <input className="o-nhap mono" style={{ height: 44, fontSize: 18 }} placeholder="Mã lớp" maxLength={14} autoFocus
                value={maXin} onChange={(e) => setMaXin(e.target.value.toUpperCase())} />
              <button type="submit" className="nut nut-chinh" style={{ height: 44 }} disabled={!maXin.trim()}>Xin vào</button>
              <button type="button" className="nut" style={{ height: 44 }} onClick={() => setMoXin(false)}>Huỷ</button>
            </form>
          ) : (
            <button type="button" className="nut" style={{ height: 40, fontSize: 15, alignSelf: "flex-start" }} onClick={() => setMoXin(true)}>
              + Xin vào lớp (nhập mã lớp)</button>
          )}
          {coBuoi.length > 1 && !lop && <div style={{ fontSize: 15, color: "#6B5F7E" }}>Hôm nay em có {coBuoi.length} lớp, chọn lớp em sắp học.</div>}
        </div>

        {buoi && !buoi.co_the_vao && (
          <div className="bao-cam"><span>Lớp mở lúc <b>{hhmm(buoi.mo_lop_luc)}</b>. Còn {conPhutMo} phút nữa em mới vào được nhé.</span></div>
        )}
        {loi && <div className="loi">{loi}</div>}

        <div style={{ display: "flex", gap: 16, marginTop: "auto", alignItems: "center", flexWrap: "wrap" }}>
          {/* tên lớp đã hiện ở thẻ lớp đang chọn: nút chỉ ghi "Vào lớp" (trước cắt chữ đầu tên lớp, vd "Vào lớp E2E") */}
          <button type="button" className="nut nut-chinh nut-lon" style={{ whiteSpace: "nowrap" }}
            disabled={!buoi || !buoi.co_the_vao || dangVao || !thuMuc} onClick={() => void vao()}>{dangVao ? "Đang vào…" : "Vào lớp"}</button>
          <button type="button" className="nut" style={{ height: 64, whiteSpace: "nowrap" }} onClick={onThemHoSo}>Không phải em</button>
          <div style={{ flex: 1 }} />
          <button type="button" className="nut" style={{ height: 44, fontSize: 15, whiteSpace: "nowrap" }} onClick={() => onLichHoc(me)}>Lịch học</button>
          {!me.la_hoc_sinh_ngoai && (
            <div style={{ fontSize: 14, color: "#6B5F7E", whiteSpace: "nowrap" }}>Phụ huynh ·{" "}
              <button type="button" onClick={() => onPhuHuynh(me)} style={{ border: 0, background: "none", color: "#7F26C4", fontWeight: 700, padding: 0 }}>
                Xem lịch sử học</button></div>
          )}
        </div>
      </div>
    </div>
  )
}
