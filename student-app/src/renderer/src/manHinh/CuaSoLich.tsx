import type { CaiDatMay, HoSoTomTat, LichHocBuoi, LichHocDaLuu } from "@shared/types"
import { useEffect, useMemo, useState } from "react"
import { hhmm, ngayHomNay } from "../gio"
import { Logo } from "../thanhPhan/Logo"

const KET_QUA: Record<string, [string, string, string]> = {
  co_mat: ["Có mặt", "#0B7A68", "#D3F6EE"],
  muon: ["Đi muộn", "#7A4100", "#FFE3C7"],
  vang: ["Vắng", "#C00041", "#FFDCE6"],
  chua_ro: ["Chưa có dữ liệu", "#4A4060", "#EFEAF5"],
}
const THU = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]
const NGAY_MS = 86_400_000

/** "YYYY-MM-DD" theo lịch (không lệch múi giờ) */
const sangNgay = (d: Date) => d.toISOString().slice(0, 10)
const tuNgay = (s: string) => new Date(`${s}T00:00:00Z`)
const congNgay = (s: string, n: number) => sangNgay(new Date(tuNgay(s).getTime() + n * NGAY_MS))
const dauTuan = (s: string) => congNgay(s, -((tuNgay(s).getUTCDay() + 6) % 7))
const msMoc = (iso: string) => Date.parse(`${iso.slice(0, 19)}+07:00`)

function demNguoc(b: LichHocBuoi, now: number): string {
  const batDau = msMoc(b.bat_dau)
  const ketThuc = msMoc(b.ket_thuc)
  if (now >= batDau) return `Đang diễn ra · còn ${Math.max(0, Math.ceil((ketThuc - now) / 60000))} phút`
  const phut = Math.ceil((batDau - now) / 60000)
  if (phut >= 24 * 60) return `Còn ${Math.floor(phut / 1440)} ngày ${Math.floor((phut % 1440) / 60)} giờ`
  if (phut >= 60) return `Còn ${Math.floor(phut / 60)} giờ ${phut % 60} phút`
  return `Còn ${phut} phút`
}

/**
 * Cửa sổ lịch học riêng (mở từ khay hệ thống, thông báo nhắc lịch hoặc nút “Lịch học”):
 * buổi tới + đếm ngược, lịch theo tuần, kết quả buổi đã học, cài đặt nhắc lịch.
 */
export function CuaSoLich() {
  const [dsHoSo, setDsHoSo] = useState<HoSoTomTat[]>([])
  const [hoSoId, setHoSoId] = useState<string>()
  const [lich, setLich] = useState<LichHocDaLuu | null>()
  const [dangTai, setDangTai] = useState(false)
  const [caiDat, setCaiDat] = useState<CaiDatMay>()
  const [ngayChon, setNgayChon] = useState(ngayHomNay)
  const [tuan, setTuan] = useState(() => dauTuan(ngayHomNay()))
  const [now, setNow] = useState(Date.now)

  useEffect(() => {
    void window.cdc.dsHoSo().then((ds) => {
      setDsHoSo(ds)
      setHoSoId((id) => id ?? ds[0]?.id)
    })
    void window.cdc.docCaiDat().then(setCaiDat)
    const t = setInterval(() => setNow(Date.now()), 30_000)
    const huy = window.cdc.onMoManHinh((m) => {
      if (m.hoSoId) setHoSoId(m.hoSoId)
      const homNay = ngayHomNay()
      setNgayChon(homNay)
      setTuan(dauTuan(homNay))
    })
    return () => { clearInterval(t); huy() }
  }, [])

  const tai = async (id: string, lamMoi: boolean) => {
    if (lamMoi) setDangTai(true)
    setLich(await window.cdc.lichHoc(id, lamMoi))
    setDangTai(false)
  }

  useEffect(() => {
    if (!hoSoId) return
    void tai(hoSoId, false).then(() => tai(hoSoId, true))
    return window.cdc.onLichDoi(() => void tai(hoSoId, false))
  }, [hoSoId])

  const theoNgay = useMemo(() => {
    const m = new Map<string, LichHocBuoi[]>()
    for (const b of lich?.buoi ?? []) m.set(b.ngay, [...(m.get(b.ngay) ?? []), b])
    return m
  }, [lich])

  const keTiep = lich?.buoi.find((b) => msMoc(b.ket_thuc) > now)
  const lopDangMo = keTiep && now >= msMoc(keTiep.mo_lop_luc) && !keTiep.vao_luc
  const homNay = ngayHomNay()
  const ngayTuan = Array.from({ length: 7 }, (_, i) => congNgay(tuan, i))
  const coTuanTruoc = !!lich && tuan > dauTuan(lich.tu)
  const coTuanSau = !!lich && congNgay(tuan, 7) <= lich.den
  const dsNgay = theoNgay.get(ngayChon) ?? []
  const hoSo = dsHoSo.find((h) => h.id === hoSoId)
  const doi = async (c: Partial<CaiDatMay>) => setCaiDat(await window.cdc.ghiCaiDat(c))
  const doiTuan = (n: number) => {
    const moi = congNgay(tuan, 7 * n)
    setTuan(moi)
    setNgayChon(moi <= homNay && homNay < congNgay(moi, 7) ? homNay : moi)
  }

  return (
    <div className="cs-lich">
      <header className="cs-lich-dau">
        <Logo sang cao={24} />
        <div style={{ flex: 1 }} />
        {dsHoSo.length > 1
          ? <select className="cs-lich-ho-so" value={hoSoId} onChange={(e) => setHoSoId(e.target.value)} aria-label="Chọn học sinh">
              {dsHoSo.map((h) => <option key={h.id} value={h.id}>{h.ho_ten}</option>)}
            </select>
          : <span style={{ fontSize: 14, fontWeight: 700 }}>{hoSo?.ho_ten}</span>}
      </header>

      <div className="cs-lich-than">
        <section className={`cs-ke-tiep ${lopDangMo ? "mo" : ""}`}>
          <div className="mat-mo" style={{ color: lopDangMo ? "#0B4F44" : "#C9A7F5", fontSize: 11 }}>
            {lopDangMo ? "Lớp đã mở" : "Buổi tới"}</div>
          {keTiep ? <>
            <div style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.2 }}>{keTiep.ten_lop}</div>
            <div style={{ fontSize: 14, opacity: 0.85 }}>
              {keTiep.ngay === homNay ? "Hôm nay" : keTiep.ngay === congNgay(homNay, 1) ? "Ngày mai" : `${THU[(tuNgay(keTiep.ngay).getUTCDay() + 6) % 7]}, ${keTiep.ngay.slice(8, 10)}/${keTiep.ngay.slice(5, 7)}`}
              {" · "}{hhmm(keTiep.bat_dau)} – {hhmm(keTiep.ket_thuc)}{keTiep.giao_vien && ` · GV ${keTiep.giao_vien}`}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6 }}>
              <div style={{ fontSize: 18, fontWeight: 800, flex: 1 }}>{keTiep.vao_luc ? "Em đã vào lớp" : demNguoc(keTiep, now)}</div>
              {lopDangMo && hoSoId &&
                <button type="button" className="nut nut-chinh" style={{ height: 40, padding: "0 20px", fontSize: 15 }}
                  onClick={() => void window.cdc.vaoLopTuLich(hoSoId)}>Vào lớp</button>}
            </div>
          </> : <div style={{ fontSize: 17, fontWeight: 700 }}>{lich === undefined ? "Đang tải…" : "Chưa có buổi học sắp tới"}</div>}
        </section>

        <section className="cs-tuan">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button type="button" className="cs-mui" disabled={!coTuanTruoc} onClick={() => doiTuan(-1)} aria-label="Tuần trước">‹</button>
            <div style={{ flex: 1, textAlign: "center", fontWeight: 700, fontSize: 14 }}>
              {tuan === dauTuan(homNay) ? "Tuần này" : `${tuan.slice(8, 10)}/${tuan.slice(5, 7)} – ${congNgay(tuan, 6).slice(8, 10)}/${congNgay(tuan, 6).slice(5, 7)}`}
            </div>
            <button type="button" className="cs-mui" disabled={!coTuanSau} onClick={() => doiTuan(1)} aria-label="Tuần sau">›</button>
          </div>
          <div className="cs-ngay-luoi">
            {ngayTuan.map((n, i) => {
              const ds = theoNgay.get(n) ?? []
              return (
                <button type="button" key={n} onClick={() => setNgayChon(n)}
                  className={`cs-ngay ${n === ngayChon ? "chon" : ""} ${n === homNay ? "hom-nay" : ""}`}>
                  <span style={{ fontSize: 11, fontWeight: 700 }}>{THU[i]}</span>
                  <span style={{ fontSize: 17, fontWeight: 800 }}>{n.slice(8, 10)}</span>
                  <span className="cs-cham-hang">
                    {ds.slice(0, 3).map((b) => <span key={b.buoi_hoc_id} className="cs-cham"
                      style={{ background: b.ket_qua ? KET_QUA[b.ket_qua][1] : "#7F26C4" }} />)}
                  </span>
                </button>
              )
            })}
          </div>
        </section>

        <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "#6B5F7E" }}>
            {ngayChon === homNay ? "Hôm nay" : `${THU[(tuNgay(ngayChon).getUTCDay() + 6) % 7]}, ${ngayChon.slice(8, 10)}/${ngayChon.slice(5, 7)}`}
          </div>
          {dsNgay.length === 0 && <div className="cs-trong">Không có buổi học.</div>}
          {dsNgay.map((b) => {
            const kq = b.trang_thai === "xong" ? KET_QUA[b.ket_qua ?? "chua_ro"] : null
            return (
              <div key={b.buoi_hoc_id} className={`cs-buoi ${b.trang_thai}`}>
                <div className="mono" style={{ fontSize: 15, fontWeight: 700, color: "#4A1585", width: 52, flex: "none" }}>
                  {hhmm(b.bat_dau)}<div style={{ fontSize: 12, fontWeight: 500, color: "#6B5F7E" }}>{hhmm(b.ket_thuc)}</div>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{b.ten_lop}</div>
                  <div style={{ fontSize: 13, color: "#6B5F7E", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {b.ten_buoi_hoc}{b.giao_vien && ` · GV ${b.giao_vien}`}</div>
                </div>
                {kq ? <span className="pill" style={{ color: kq[1], background: kq[2] }}>{kq[0]}</span>
                  : b.trang_thai === "dang" ? <span className="pill" style={{ color: "#0B7A68", background: "#D3F6EE" }}>Đang học</span>
                  : <span style={{ fontSize: 12, color: "#6B5F7E", textAlign: "right" }}>Mở lớp<br />{hhmm(b.mo_lop_luc)}</span>}
              </div>
            )
          })}
        </section>
      </div>

      <footer className="cs-lich-chan">
        {caiDat && <>
          <label><input type="checkbox" checked={caiDat.nhacLich} onChange={(e) => void doi({ nhacLich: e.target.checked })} />
            Nhắc trước giờ học</label>
          <label><input type="checkbox" checked={caiDat.chayNen} onChange={(e) => void doi({ chayNen: e.target.checked })} />
            Chạy khi mở máy</label>
        </>}
        <button type="button" className="cs-cap-nhat" disabled={dangTai || !hoSoId} onClick={() => hoSoId && void tai(hoSoId, true)}
          title={lich ? `Cập nhật lúc ${new Date(lich.cap_nhat_luc).toLocaleString("vi-VN")}` : undefined}>
          {dangTai ? "Đang cập nhật…" : "↻ Cập nhật"}</button>
      </footer>
    </div>
  )
}
