import type { GvBuoi } from "@shared/types"
import { useEffect, useRef, useState } from "react"
import { PHUT_GIA_HAN_NHANH, giaHanBuoi, goiApi, khoaCanhBao, sapHetGio, tenHv, useTai } from "./chung"

/**
 * Cửa sổ nổi luôn nằm trên Meet: số liệu lớp + cảnh báo mới nhất. Có cảnh báo mới thì viền nháy đỏ.
 * GV sang app khác (Meet) thì app tự thu nhỏ cửa sổ này, quay lại app thì mở to.
 */
export function CuaSoNoiGv() {
  const buoiHocId = new URLSearchParams(location.hash.split("?")[1] ?? "").get("buoi") ?? ""
  const { data: buoi, loi, taiLai } = useTai(() => goiApi<GvBuoi>("GET", `/api/cdc/buoi/${buoiHocId}`), [buoiHocId], 3000)
  const [thuNho, setThuNho] = useState(false)
  const [nhay, setNhay] = useState(false)
  const [dangNhac, setDangNhac] = useState(false)
  const daBiet = useRef<Set<string> | null>(null)
  const lichSuVao = useRef<{ luc: number; so: number }[]>([])

  useEffect(() => window.cdc.gv.onThuNho(setThuNho), [])
  useEffect(() => { document.title = buoi ? `Giám sát · ${buoi.ten_lop}` : "Giám sát lớp" }, [buoi])

  const [dangGiaHan, setDangGiaHan] = useState(false)
  const [baoGiaHan, setBaoGiaHan] = useState<string>()
  const sapHet = sapHetGio(buoi)

  useEffect(() => {
    if (!buoi) return
    // sắp hết giờ cũng tính là cảnh báo mới (mỗi giờ kết thúc một lần)
    const hienTai = [...buoi.hoc_sinh.flatMap(khoaCanhBao).map(([k]) => k), ...(sapHet ? [`het_gio:${buoi.ket_thuc}`] : [])]
    const coMoi = !!daBiet.current && hienTai.some((k) => !daBiet.current?.has(k))
    daBiet.current = new Set(hienTai)
    if (!coMoi) return
    setNhay(false)
    requestAnimationFrame(() => setNhay(true))
    const t = setTimeout(() => setNhay(false), 4000)
    return () => clearTimeout(t)
  }, [buoi])

  const moLuoi = () => void window.cdc.gv.veCuaSoChinh(buoiHocId)
  const giaHan = async (p: number) => {
    setDangGiaHan(true)
    try {
      setBaoGiaHan(await giaHanBuoi(buoiHocId, p))
      await taiLai()
    } catch (e) {
      setBaoGiaHan((e as Error).message)
    } finally {
      setDangGiaHan(false)
      setTimeout(() => setBaoGiaHan(undefined), 5000)
    }
  }
  const dong = () => void window.cdc.gv.dongCuaSoNoi()

  if (!buoi) {
    return (
      <div className="gv-noi">
        <div className="gv-noi-vach" />
        <div style={{ padding: 14, fontSize: 13, color: "#DCCDF2", display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ flex: 1 }}>{loi ?? "Đang tải…"}</span>
          <button type="button" className="gv-nut nho toi" onClick={dong}>Đóng</button>
        </div>
      </div>
    )
  }

  const soDaVao = buoi.hoc_sinh.filter((h) => h.vao_luc).length
  lichSuVao.current = [...lichSuVao.current.filter((x) => Date.now() - x.luc < 15000), { luc: Date.now(), so: soDaVao }]
  const moiVao = soDaVao - (lichSuVao.current[0]?.so ?? soDaVao)
  const viPham = buoi.hoc_sinh.filter((h) => h.trang_thai === "vp")
  const tuMoKhoa = buoi.hoc_sinh.find((h) => h.canh_bao_do)
  const moiNhat = viPham[0] ?? buoi.hoc_sinh.find((h) => h.trang_thai === "mat")
  const chuaVaoMeet = buoi.hoc_sinh.filter((h) => h.vao_luc && !h.ra_luc && h.meet_trang_thai && h.meet_trang_thai !== "trong").length

  const o = (so: number, nhan: string, nen: string, chu = "#2B1A45") => (
    <div className="gv-noi-o" style={{ background: nen, color: chu }}><b>{so}</b><span>{nhan}</span></div>
  )
  const oSo = (gon: boolean) => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: gon ? 4 : 6 }}>
      {o(buoi.dem.hoc + buoi.dem.ide, gon ? "Học" : "Đang học", "#D3F6EE")}
      {o(buoi.dem.chua, gon ? "Chưa" : "Chưa vào", "#EFEAF5")}
      {o(buoi.dem.vp, gon ? "VP" : "Vi phạm", "#C00041", "#fff")}
      {o(buoi.dem.mat, gon ? "Mất" : "Mất kết nối", "#FFE3C7")}
    </div>
  )

  const nhac = async () => {
    if (!moiNhat) return
    setDangNhac(true)
    try {
      await goiApi("POST", `/api/cdc/buoi/${buoiHocId}/hoc_sinh/${moiNhat.id}/lenh`, { loai: "nhac_nho", noi_dung: "", ly_do: "" })
    } catch { /* cửa sổ nhỏ không có chỗ báo lỗi: GV mở lưới để thử lại */ } finally {
      setDangNhac(false)
    }
  }

  if (thuNho) {
    return (
      <div className={`gv-noi ${nhay ? "nhay" : ""}`} onDoubleClick={moLuoi}>
        <div className="gv-noi-vach" />
        <div style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: 6 }}>
          {oSo(true)}
          <div style={{ fontSize: 12, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
            color: sapHet ? "#FFB86B" : viPham[0] || tuMoKhoa ? "#FF8FB0" : "#C9A7F5" }}>
            {sapHet ? `⏰ Sắp hết giờ · còn ${buoi.con_phut}′` : viPham[0] || tuMoKhoa ? `⚠ ${tenHv((viPham[0] ?? tuMoKhoa)!)}`
              : `${buoi.ten_lop} · còn ${buoi.con_phut}′`}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={`gv-noi ${nhay ? "nhay" : ""}`}>
      <div className="gv-noi-vach" />
      <div style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10, flex: 1, minHeight: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ fontSize: 14, fontWeight: 700, flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {buoi.ten_lop} · {buoi.ten_buoi_hoc}</div>
          <div style={{ fontSize: 12, color: "#C9A7F5" }}>{buoi.trang_thai === "xong" ? "đã kết thúc" : `còn ${buoi.con_phut}′`}</div>
          <button type="button" aria-label="Đóng cửa sổ nổi" onClick={dong}
            style={{ border: 0, background: "transparent", color: "#C9A7F5", fontSize: 18, lineHeight: 1, padding: 2 }}>×</button>
        </div>
        {oSo(false)}
        {(sapHet || baoGiaHan) && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, background: "#FFB86B", color: "#2B1A45", borderRadius: 10,
            padding: "5px 8px", fontSize: 12, fontWeight: 700 }}>
            <span style={{ flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {baoGiaHan ?? `⏰ Còn ${buoi.con_phut}′ là hết giờ`}</span>
            {!baoGiaHan && (buoi.gia_han_con_lai_phut ?? 0) > 0 && PHUT_GIA_HAN_NHANH.filter((p) => p <= (buoi.gia_han_con_lai_phut ?? 0))
              .slice(1, 3).map((p) => (
                <button key={p} type="button" disabled={dangGiaHan} onClick={() => void giaHan(p)}
                  style={{ border: 0, borderRadius: 999, background: "#2B1A45", color: "#fff", fontSize: 12, fontWeight: 700, padding: "3px 8px" }}>
                  +{p}′</button>
              ))}
          </div>
        )}
        <div style={{ background: "rgba(255,255,255,0.1)", borderRadius: 12, padding: "8px 12px", flex: 1, minHeight: 0, overflow: "hidden" }}>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1.5, color: "#25D9BC" }}>MỚI NHẤT</div>
          <div style={{ fontSize: 13, lineHeight: 1.35 }}>{moiNhat ? `${tenHv(moiNhat)}: ${moiNhat.dong_cuoi}` : "Lớp đang ổn định"}</div>
          {tuMoKhoa && <div style={{ fontSize: 12, color: "#FF8FB0", fontWeight: 700 }}>⚠ {tenHv(tuMoKhoa)}: {tuMoKhoa.canh_bao_do}</div>}
          {moiVao > 0 && <div style={{ fontSize: 12, color: "#DCCDF2" }}>+ {moiVao} em vào lớp trong 15 giây qua</div>}
          {chuaVaoMeet > 0 && <div style={{ fontSize: 12, color: "#FFB86B" }}>{chuaVaoMeet} em đã vào lớp nhưng không ở trong Meet</div>}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="gv-nut nho" style={{ flex: 1, border: 0, color: "#4A1585", fontWeight: 700 }}
            disabled={!moiNhat || dangNhac} onClick={() => void nhac()}>
            {moiNhat ? `Nhắc ${moiNhat.ho_ten.split(" ").pop()}` : "Nhắc"}</button>
          <button type="button" className="gv-nut nho toi" style={{ flex: 1 }} onClick={moLuoi}>Mở lưới</button>
        </div>
      </div>
    </div>
  )
}
