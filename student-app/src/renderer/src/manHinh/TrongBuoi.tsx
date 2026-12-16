import type { ThongBaoPhien, TrangLop, TrangThaiPhien } from "@shared/types"
import { useEffect, useRef, useState } from "react"
import { phutToi } from "../gio"
import { Logo } from "../thanhPhan/Logo"

type HopThoai =
  | { loai: "canh_bao"; tieuDe: string; noiDung: string }
  | { loai: "nhac_nho"; noiDung: string }
  | { loai: "thong_bao_lop"; noiDung: string }
  | { loai: "ket_thuc_som" }

const IconCode = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#7F26C4" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 7l-5 5 5 5M16 7l5 5-5 5" />
  </svg>
)

export function TrongBuoi({ phien }: { phien: TrangThaiPhien }) {
  const v = phien.vaoLop
  // tab trang web: Meet, OJ của lớp, rồi trang mở sẵn theo lớp (server cũ không gửi `trang` thì dựng Meet + CDOJ)
  const dsTrang: TrangLop[] = v.trang?.length ? v.trang : [
    { ma: "meet", ten: "Google Meet", url: v.link_meet || "https://meet.google.com/" },
    { ma: "oj", ten: "CDOJ — Luyện tập", url: v.link_oj || phien.cdojUrl },
  ]
  const [tab, setTab] = useState<string>(dsTrang[0].ma)
  const webviewRef = useRef<Record<string, (HTMLElement & { loadURL?: (u: string) => Promise<void> }) | null>>({})
  const [hopThoai, setHopThoai] = useState<HopThoai[]>([])
  const [ma, setMa] = useState("")
  const [loiMa, setLoiMa] = useState<string>()
  const [loiIde, setLoiIde] = useState<string>()
  const [daCopy, setDaCopy] = useState(false)
  const [conPhut, setConPhut] = useState(phutToi(v.ket_thuc))

  useEffect(() => window.cdc.onThongBao((tb: ThongBaoPhien) => {
    if (tb.loai === "canh_bao" || tb.loai === "nhac_nho" || tb.loai === "thong_bao_lop") setHopThoai((ds) => [...ds, tb])
  }), [])
  useEffect(() => {
    setConPhut(phutToi(v.ket_thuc)) // GV gia hạn: giờ kết thúc đổi thì cập nhật ngay
    const t = setInterval(() => setConPhut(phutToi(v.ket_thuc)), 15_000)
    return () => clearInterval(t)
  }, [v.ket_thuc])

  const hienTai = hopThoai[0]
  const dong = () => setHopThoai((ds) => ds.slice(1))
  const chuyenTab = (t: TrangLop) => {
    setTab(t.ma)
    void window.cdc.baoChuyenTab(t.ten)
  }
  /** Nút ↺: tab về đúng trang đầu (em bấm lung tung đi lạc thì quay về) */
  const veTrangDau = (t: TrangLop) => {
    setTab(t.ma)
    void webviewRef.current[t.ma]?.loadURL?.(t.url)
  }
  const moIde = async (ten: string) => {
    setLoiIde(undefined)
    const kq = await window.cdc.moIde(ten)
    if (!kq.ok) setLoiIde(kq.loi)
  }
  const thoat = async () => {
    setLoiMa(undefined)
    const kq = await window.cdc.ketThucSom(ma)
    if (!kq.ok) setLoiMa(kq.loi)
  }
  const copyTen = async () => {
    await navigator.clipboard.writeText(v.ten_tren_meet)
    setDaCopy(true)
    setTimeout(() => setDaCopy(false), 2000)
  }

  return (
    <div className="trong-buoi">
      <div className="thanh-tren">
        <Logo sang cao={22} />
        <div style={{ fontSize: 15, fontWeight: 700 }}>{v.ten_lop} · {v.ten_buoi_hoc}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14, fontWeight: 700, color: phien.ketNoi ? "#25D9BC" : "#FFB86B" }}>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: phien.ketNoi ? "#25D9BC" : "#FFB86B" }} />
          {phien.ketNoi ? "Đã kết nối" : "Mất mạng — máy vẫn ghi lại, sẽ gửi khi có mạng"}
        </div>
        {phien.khongKhoa && <div style={{ fontSize: 13, color: "#C9A7F5" }}>Chế độ không khoá máy</div>}
        <div style={{ flex: 1 }} />
        <div style={{ fontSize: 14, color: "#DCCDF2" }}>Còn <b style={{ color: "#fff", fontSize: 16 }}>{conPhut} phút</b></div>
        <button type="button" className="nut" style={{ height: 36, fontSize: 14, background: "transparent", color: "#fff", borderColor: "rgba(255,255,255,.35)" }}
          onClick={() => { setMa(""); setLoiMa(undefined); setHopThoai((ds) => [...ds, { loai: "ket_thuc_som" }]) }}>Kết thúc buổi</button>
      </div>

      <div style={{ flex: 1, display: "flex", minHeight: 0 }}>
        <div className="cot-ide">
          <div className="mat-mo" style={{ fontSize: 12, letterSpacing: 2, textAlign: "center" }}>Mở IDE</div>
          {v.chinh_sach.ide.map((ide) => (
            <button type="button" key={ide.ten} className="nut-ide" disabled={phien.ideBiKhoa} onClick={() => void moIde(ide.ten)}>
              <IconCode />{ide.ten}
            </button>
          ))}
          {phien.ideBiKhoa && <div style={{ fontSize: 12, color: "#C00041", fontWeight: 700, textAlign: "center" }}>IDE đang bị khoá — báo thầy cô</div>}
          {loiIde && <div style={{ fontSize: 12, color: "#C00041", textAlign: "center" }}>{loiIde}</div>}
          <div style={{ marginTop: "auto", fontSize: 12, color: "#6B5F7E", textAlign: "center", lineHeight: 1.4, wordBreak: "break-all" }}>
            Lưu bài vào<br /><b style={{ color: "#4A1585" }}>{phien.thuMucLamBai}</b>
          </div>
        </div>

        <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
          <div className="tab-bar">
            {dsTrang.map((t) => (
              <span key={t.ma} className={`tab ${tab === t.ma ? "chon" : ""}`} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <button type="button" onClick={() => chuyenTab(t)}
                  style={{ border: 0, background: "none", color: "inherit", font: "inherit", padding: 0, cursor: "pointer" }}>{t.ten}</button>
                <button type="button" title={`Về trang đầu của ${t.ten}`} aria-label={`Về trang đầu của ${t.ten}`} onClick={() => veTrangDau(t)}
                  style={{ border: 0, background: "none", color: "inherit", fontSize: 16, padding: "0 2px", cursor: "pointer", opacity: 0.75 }}>↺</button>
              </span>
            ))}
          </div>
          {tab === "meet" && (
            <div className="ten-meet">
              Không cần tài khoản Google: app tự vào Meet với tên <b>{v.ten_tren_meet}</b> (mic tắt sẵn). Em vào phòng Meet mới được điểm danh — nếu kẹt, bấm ↺ để thử lại.
              <button type="button" className="nut nut-chinh" style={{ height: 34, padding: "0 16px", fontSize: 14 }} onClick={() => void copyTen()}>
                {daCopy ? "Đã sao chép" : "Sao chép tên"}</button>
            </div>
          )}
          <div className="vung-web">
            {dsTrang.map((t) => (
              <webview key={t.ma} ref={(el: HTMLElement | null) => { webviewRef.current[t.ma] = el }} src={t.url} partition="persist:cdc"
                style={{ visibility: tab === t.ma ? "visible" : "hidden" }} />
            ))}
          </div>
        </div>
      </div>

      {hienTai?.loai === "canh_bao" && (
        <div className="phu-mo">
          <div role="alertdialog" aria-labelledby="cb-tieu-de" className="hop-thoai">
            <div style={{ height: 10, background: "linear-gradient(90deg,#C00041,#EE8D22)" }} />
            <div style={{ padding: "32px 36px", display: "flex", flexDirection: "column", gap: 16, alignItems: "flex-start" }}>
              <div style={{ width: 56, height: 56, borderRadius: "50%", background: "#FFDCE6", display: "grid", placeItems: "center" }}>
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#C00041" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 3l9 16H3z" /><path d="M12 10v4M12 17h.01" /></svg>
              </div>
              <div id="cb-tieu-de" style={{ fontSize: 30, fontWeight: 800, color: "#C00041", lineHeight: 1.2 }}>{hienTai.tieuDe}</div>
              <div style={{ fontSize: 19, lineHeight: 1.5, color: "#4A4060" }}>{hienTai.noiDung}</div>
              <button type="button" className="nut nut-chinh" style={{ height: 56, fontSize: 19, marginTop: 8 }}
                onClick={() => { void window.cdc.daHieuCanhBao(hienTai.tieuDe); dong() }}>Em đã hiểu</button>
            </div>
          </div>
        </div>
      )}

      {(hienTai?.loai === "nhac_nho" || hienTai?.loai === "thong_bao_lop") && (
        <div className="phu-mo">
          <div role="alertdialog" aria-labelledby="nn-tieu-de" className="hop-thoai"
            style={{ borderTop: `10px solid ${hienTai.loai === "thong_bao_lop" ? "#0665BF" : "#7F26C4"}`, padding: "32px 36px", gap: 16 }}>
            <div className="mat-mo" style={hienTai.loai === "thong_bao_lop" ? { color: "#0665BF" } : undefined}>
              {hienTai.loai === "thong_bao_lop" ? "Thông báo cho cả lớp" : "Lời nhắc của thầy cô"}</div>
            <div id="nn-tieu-de" style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.3 }}>{hienTai.noiDung}</div>
            <button type="button" className="nut nut-chinh" style={{ alignSelf: "flex-start" }}
              onClick={() => {
                void window.cdc.daHieuCanhBao(`${hienTai.loai === "thong_bao_lop" ? "thông báo lớp" : "lời nhắc"}: ${hienTai.noiDung}`)
                dong()
              }}>Em đã hiểu</button>
          </div>
        </div>
      )}

      {hienTai?.loai === "ket_thuc_som" && (
        <div className="phu-mo">
          <form role="dialog" aria-labelledby="kt-tieu-de" className="hop-thoai" style={{ width: 520, padding: "32px 36px", gap: 14, borderTop: "10px solid #7F26C4" }}
            onSubmit={(e) => { e.preventDefault(); void thoat() }}>
            <div id="kt-tieu-de" style={{ fontSize: 26, fontWeight: 800 }}>Kết thúc buổi sớm?</div>
            <div style={{ fontSize: 16, lineHeight: 1.5, color: "#4A4060" }}>
              Thầy cô sẽ đọc cho em mã thoát. Nếu thầy cô bấm kết thúc buổi, máy tự mở — em không cần nhập mã.
            </div>
            <label htmlFor="ma" style={{ fontSize: 14, fontWeight: 700, color: "#4A4060" }}>Mã thoát hoặc mã khẩn cấp</label>
            <input id="ma" className="o-nhap mono" style={{ fontSize: 24, letterSpacing: 2 }} placeholder="XXXX-XXXX-XX" autoFocus
              value={ma} onChange={(e) => setMa(e.target.value)} />
            <div style={{ fontSize: 13, color: "#6B5F7E" }}>Nhập sai 5 lần, ô nhập sẽ tạm khoá 1 phút.</div>
            {loiMa && <div className="loi">{loiMa}</div>}
            <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
              <button type="submit" className="nut nut-chinh" disabled={!ma.trim()}>Mở khoá máy</button>
              <button type="button" className="nut" onClick={dong}>Học tiếp</button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
