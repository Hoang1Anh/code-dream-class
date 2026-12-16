import type { GvBuoi, GvDiemDanh, GvDoiChieuMeet, GvLoaiLenh, GvSuKien, GvTrangThaiHs } from "@shared/types"
import { useEffect, useMemo, useRef, useState } from "react"
import { hhmm } from "../gio"
import {
  HopThoai, PHUT_GIA_HAN_NHANH, PillTrangThai, PillVien, TEN_TRANG_THAI, TRANG_THAI_DIEM_DANH, bao, baoLoi, docAmBao, ghiAmBao,
  giaHanBuoi, goiApi, goiApiThongBao, khoaCanhBao, phatAmBao, pillMeet, sapHetGio, useTai,
} from "./chung"

const LAM_MOI_MS = 3000
const BO_LOC: ("all" | GvTrangThaiHs)[] = ["all", "vp", "mat", "chua", "ide", "hoc"]
const MAU_CHAM = { info: "#0B7A68", canh_bao: "#B35F00", vi_pham: "#C00041" }
const NHAN_BUOI = { dang: "Đang diễn ra", sap: "Sắp diễn ra", xong: "Đã kết thúc" }

type HopMo =
  | { loai: "nhac_nho" } | { loai: "thong_bao" } | { loai: "ma_thoat" } | { loai: "meet" } | { loai: "ket_thuc" } | { loai: "diem_danh" }
  | { loai: "gia_han" }

/** Dòng thời gian một em: lần đầu tải đủ, sau đó chỉ hỏi sự kiện mới (`sau`) rồi gộp theo id */
function useDongThoiGian(buoiHocId: string, hsbId?: string) {
  const [ds, setDs] = useState<GvSuKien[]>([])
  const dsRef = useRef<GvSuKien[]>([])
  useEffect(() => {
    dsRef.current = []
    setDs([])
    if (!hsbId) return
    let huy = false
    const tai = async () => {
      const cu = dsRef.current
      const sau = cu.reduce<string | undefined>((m, x) => (!m || x.tao_luc > m ? x.tao_luc : m), undefined)
      try {
        const moi = await goiApi<GvSuKien[]>("GET",
          `/api/cdc/buoi/${buoiHocId}/hoc_sinh/${hsbId}/dong_thoi_gian${sau ? `?sau=${encodeURIComponent(sau)}` : ""}`)
        if (huy) return
        const theoId = new Map(cu.map((x) => [x.id, x]))
        for (const x of moi) theoId.set(x.id, x)
        const gop = [...theoId.values()].sort((a, b) => a.luc.localeCompare(b.luc) || a.tao_luc.localeCompare(b.tao_luc))
        dsRef.current = gop
        setDs(gop)
      } catch { /* lần sau tải lại */ }
    }
    void tai()
    const t = setInterval(() => void tai(), LAM_MOI_MS)
    return () => { huy = true; clearInterval(t) }
  }, [buoiHocId, hsbId])
  return ds
}

function DiemDanh({ buoiHocId, onDong }: { buoiHocId: string; onDong: () => void }) {
  const { data, loi } = useTai(() => goiApi<GvDiemDanh[]>("GET", `/api/cdc/buoi/${buoiHocId}/goi_y_diem_danh`), [buoiHocId])
  const [sua, setSua] = useState<Record<string, number>>({})
  const [dangLuu, setDangLuu] = useState(false)
  const soSua = Object.keys(sua).length

  const luu = async (thongBao: string) => {
    if (!data) return onDong()
    setDangLuu(true)
    try {
      await goiApi("POST", `/api/cdc/buoi/${buoiHocId}/chot_diem_danh`,
        { items: data.map((d) => ({ hoc_sinh_id: d.hoc_sinh_id, status: sua[d.hoc_sinh_id] ?? d.status })) })
      bao(thongBao)
      onDong()
    } catch (e) {
      baoLoi(e)
    } finally {
      setDangLuu(false)
    }
  }

  return (
    <HopThoai tieuDe="Điểm danh cuối buổi" rong={760} onDong={() => void luu("Đã lưu điểm danh theo gợi ý")}
      chan={<>
        <button type="button" className="gv-nut" disabled={dangLuu} onClick={() => void luu("Đã lưu điểm danh theo gợi ý")}>
          Đóng (lưu như hiện tại)</button>
        <button type="button" className="gv-nut chinh" disabled={dangLuu || !data} onClick={() => void luu("Đã lưu điểm danh")}>
          {dangLuu ? "Đang lưu…" : soSua ? `Lưu (${soSua} thay đổi)` : "Lưu điểm danh"}</button>
      </>}>
      <div>Em vào lớp qua app đã được ghi Có mặt / Đi muộn; em không vào ghi Vắng. Thầy cô sửa nếu cần rồi bấm Lưu.</div>
      {loi && <div className="loi">{loi}</div>}
      {!data && !loi && <div className="gv-phu">Đang tải…</div>}
      {data && (
        <div className="gv-bang-boc" style={{ maxHeight: 440 }}>
          <table className="gv-bang">
            <thead><tr><th>Mã HV</th><th>Họ tên</th><th>Vào lớp</th><th>Điểm danh</th></tr></thead>
            <tbody>
              {data.map((r) => {
                const v = sua[r.hoc_sinh_id] ?? r.status
                const t = TRANG_THAI_DIEM_DANH.find((x) => x.value === v)
                return (
                  <tr key={r.hoc_sinh_id}>
                    <td>{r.ma_hoc_sinh || <span className="pill" style={{ color: "#8A5A00", background: "#FFF0C7" }}>HS ngoài</span>}</td>
                    <td>{r.ho_ten}</td>
                    <td>{hhmm(r.vao_luc)}</td>
                    <td>
                      <select className="gv-o-nhap" value={v} style={{ color: t?.mau, background: t?.nen, fontWeight: 700 }}
                        onChange={(e) => setSua((s) => ({ ...s, [r.hoc_sinh_id]: Number(e.target.value) }))}>
                        {TRANG_THAI_DIEM_DANH.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
                      </select>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </HopThoai>
  )
}

/** Màn giám sát một buổi: lưới học sinh, chi tiết + dòng thời gian từng em, điều khiển máy, điểm danh. */
export function GiamSat({ buoiHocId, coDieuKhien, onQuayLai }: { buoiHocId: string; coDieuKhien: boolean; onQuayLai: () => void }) {
  const { data: buoi, loi, taiLai } = useTai(() => goiApi<GvBuoi>("GET", `/api/cdc/buoi/${buoiHocId}`), [buoiHocId], LAM_MOI_MS)
  const [loc, setLoc] = useState<"all" | GvTrangThaiHs>("all")
  const [chonId, setChonId] = useState<string>()
  const [hop, setHop] = useState<HopMo>()
  const [noiDung, setNoiDung] = useState("")
  const [lyDo, setLyDo] = useState("")
  const [dangGui, setDangGui] = useState(false)
  const [amBao, setAmBao] = useState(docAmBao)
  const [maThoat, setMaThoat] = useState<string>()
  const [kqMeet, setKqMeet] = useState<GvDoiChieuMeet>()
  const daBiet = useRef<Set<string> | null>(null)
  const trangThaiTruoc = useRef<string>()
  const [soPhutGiaHan, setSoPhutGiaHan] = useState(15)
  const daCanhBaoHetGio = useRef<string>()
  const sapHet = sapHetGio(buoi)
  const conGiaHan = buoi?.gia_han_con_lai_phut ?? 0

  const chon = buoi?.hoc_sinh.find((h) => h.id === chonId) ?? buoi?.hoc_sinh[0]
  const dongThoiGian = useDongThoiGian(buoiHocId, chon?.id)
  const dsLoc = useMemo(() => buoi?.hoc_sinh.filter((h) => loc === "all" || h.trang_thai === loc) ?? [], [buoi, loc])

  // âm báo + nháy khung cửa sổ khi có cảnh báo mới (lần tải đầu chỉ ghi nhận, không kêu)
  useEffect(() => {
    if (!buoi) return
    const hienTai = buoi.hoc_sinh.flatMap(khoaCanhBao)
    const moi = daBiet.current ? hienTai.filter(([k]) => !daBiet.current?.has(k)) : []
    daBiet.current = new Set(hienTai.map(([k]) => k))
    if (moi.length && amBao) phatAmBao(moi.some(([, kieu]) => kieu === "khan") ? "khan" : "thuong")
  }, [buoi, amBao])

  // hết giờ (đang diễn ra -> kết thúc) thì tự mở điểm danh
  useEffect(() => {
    const tt = buoi?.trang_thai
    if (trangThaiTruoc.current === "dang" && tt === "xong") setHop({ loai: "diem_danh" })
    trangThaiTruoc.current = tt
  }, [buoi?.trang_thai])

  // Sắp hết giờ: kêu + thông báo hệ thống + mở hộp gia hạn, một lần cho mỗi giờ kết thúc (gia hạn rồi sắp hết lại thì báo lại)
  useEffect(() => {
    if (!sapHet || !buoi || daCanhBaoHetGio.current === buoi.ket_thuc) return
    daCanhBaoHetGio.current = buoi.ket_thuc
    if (amBao) phatAmBao("khan")
    try {
      new Notification("Sắp hết giờ dạy", { body: `${buoi.ten_lop}: còn ${buoi.con_phut} phút (kết thúc ${hhmm(buoi.ket_thuc)}).`
        + (coDieuKhien && conGiaHan > 0 ? " Mở app để gia hạn nếu cần." : "") })
    } catch { /* máy tắt thông báo */ }
    if (coDieuKhien && conGiaHan > 0) setHop((h) => h ?? { loai: "gia_han" })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sapHet, buoi?.ket_thuc])

  const dongHop = () => { setHop(undefined); setNoiDung(""); setKqMeet(undefined) }

  const giaHan = (soPhut: number) => lam(async () => {
    const tb = await giaHanBuoi(buoiHocId, soPhut)
    await taiLai()
    return tb
  }).then((ok) => ok && dongHop())

  const lam = async (fn: () => Promise<string | void>) => {
    setDangGui(true)
    try {
      const tb = await fn()
      if (tb) bao(tb)
      return true
    } catch (e) {
      baoLoi(e)
      return false
    } finally {
      setDangGui(false)
    }
  }

  const lenh = async (loai: GvLoaiLenh, thongBao: string, extra: { noi_dung?: string; ly_do?: string } = {}) => {
    if (!chon) return false
    return lam(async () => {
      await goiApi("POST", `/api/cdc/buoi/${buoiHocId}/hoc_sinh/${chon.id}/lenh`,
        { loai, noi_dung: extra.noi_dung ?? "", ly_do: extra.ly_do ?? "" })
      return thongBao
    })
  }

  const moMaThoat = async () => {
    setMaThoat(undefined)
    setHop({ loai: "ma_thoat" })
    try {
      setMaThoat((await goiApi<{ ma_thoat: string }>("GET", `/api/cdc/buoi/${buoiHocId}/ma_thoat`)).ma_thoat)
    } catch (e) {
      baoLoi(e)
      dongHop()
    }
  }

  if (!buoi) {
    return (
      <div className="gv-than">
        <button type="button" className="gv-nut" style={{ alignSelf: "flex-start" }} onClick={onQuayLai}>← Lớp của tôi</button>
        {loi ? <div className="loi">{loi}</div> : <div className="gv-phu">Đang tải buổi học…</div>}
      </div>
    )
  }

  const soLieu: [number, string, string][] = [
    [buoi.dem.hoc + buoi.dem.ide, "Đang học", "#0B7A68"], [buoi.dem.vp, "Vi phạm", "#C00041"],
    [buoi.dem.mat, "Mất liên lạc", "#B35F00"], [buoi.dem.chua, "Chưa vào", "#4A4060"],
  ]

  return (
    <>
      <div className="gv-gs-dau">
        <button type="button" className="gv-nut" onClick={onQuayLai}>←</button>
        <div style={{ flex: "1 1 280px", minWidth: 0 }}>
          <div className="mat-mo">Giám sát lớp · {NHAN_BUOI[buoi.trang_thai]}</div>
          <div style={{ fontSize: 22, fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {buoi.ten_lop} · {buoi.ten_buoi_hoc}</div>
          <div className="gv-phu">{hhmm(buoi.bat_dau)} – {hhmm(buoi.ket_thuc)}
            {buoi.giao_vien && ` · GV ${buoi.giao_vien}`}{buoi.trang_thai === "dang" && ` · còn ${buoi.con_phut} phút`}</div>
        </div>
        <div className="gv-hang">
          <button type="button" className="gv-nut" onClick={() => void window.cdc.gv.moCuaSoNoi(buoiHocId)}>⧉ Cửa sổ nổi</button>
          <button type="button" className="gv-nut" onClick={() => { ghiAmBao(!amBao); setAmBao(!amBao) }}>
            {amBao ? "🔔 Âm báo bật" : "🔕 Âm báo tắt"}</button>
          <button type="button" className="gv-nut" onClick={() => setHop({ loai: "meet" })}>Đối chiếu Meet</button>
          {coDieuKhien && <>
            {buoi.trang_thai === "dang" && conGiaHan > 0 &&
              <button type="button" className="gv-nut" onClick={() => setHop({ loai: "gia_han" })}>⏱ Gia hạn giờ</button>}
            {buoi.trang_thai !== "xong" &&
              <button type="button" className="gv-nut chinh" onClick={() => setHop({ loai: "thong_bao" })}>Thông báo cả lớp</button>}
            <button type="button" className="gv-nut" onClick={() => void moMaThoat()}>Mã thoát</button>
            <button type="button" className="gv-nut" onClick={() => setHop({ loai: "diem_danh" })}>Điểm danh</button>
            {buoi.trang_thai !== "xong" &&
              <button type="button" className="gv-nut do" onClick={() => setHop({ loai: "ket_thuc" })}>Kết thúc buổi</button>}
          </>}
        </div>
      </div>

      {sapHet && (
        <div className="gv-het-gio" role="alert">
          <span style={{ flex: 1 }}>⏰ Còn <b>{buoi.con_phut} phút</b> là hết giờ (kết thúc {hhmm(buoi.ket_thuc)})
            {buoi.gia_han_phut ? ` · đã gia hạn ${buoi.gia_han_phut} phút` : ""}</span>
          {coDieuKhien && conGiaHan > 0 && <>
            {PHUT_GIA_HAN_NHANH.filter((p) => p <= conGiaHan).slice(0, 3).map((p) => (
              <button key={p} type="button" className="gv-nut nho" disabled={dangGui} onClick={() => void giaHan(p)}>+{p} phút</button>
            ))}
            <button type="button" className="gv-nut nho chinh" onClick={() => setHop({ loai: "gia_han" })}>Gia hạn khác…</button>
          </>}
          {coDieuKhien && conGiaHan <= 0 && <span>Buổi đã gia hạn tối đa</span>}
        </div>
      )}

      <div className="gv-gs">
        <main className="gv-gs-chinh">
          <div className="gv-so-lieu">
            {soLieu.map(([so, ten, mau]) => (
              <div key={ten} className="gv-so" style={{ borderTop: `4px solid ${mau}` }}><b style={{ color: mau }}>{so}</b>{ten}</div>
            ))}
          </div>
          <div className="gv-hang">
            {BO_LOC.map((k) => (
              <button type="button" key={k} className={`gv-chip ${loc === k ? "chon" : ""}`} onClick={() => setLoc(k)}>
                {k === "all" ? "Tất cả" : TEN_TRANG_THAI[k]} · {k === "all" ? buoi.hoc_sinh.length : buoi.dem[k]}
              </button>
            ))}
            <span className="gv-phu" style={{ marginLeft: "auto", fontSize: 12 }}>
              {loi ? <span style={{ color: "#B35F00" }}>Mất kết nối máy chủ, đang thử lại…</span> : `Cập nhật ${buoi.cap_nhat_luc.slice(11, 19)}`}
            </span>
          </div>
          <div className="gv-luoi-hs">
            {dsLoc.map((h) => {
              const p = pillMeet(h)
              return (
                <button type="button" key={h.id} onClick={() => setChonId(h.id)}
                  className={`gv-hs ${h.trang_thai === "vp" || h.canh_bao_do ? "vp" : ""} ${chon?.id === h.id ? "chon" : ""}`}>
                  <div className="gv-hang" style={{ gap: 6 }}>
                    <PillTrangThai tt={h.trang_thai} />
                    {h.khong_khoa && <PillVien mau="#0665BF">Không khoá máy</PillVien>}
                    {p && <PillVien mau={p[1]}>{p[0]}</PillVien>}
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{h.ho_ten}</div>
                  <div className="gv-hang" style={{ gap: 8, color: "#6B5F7E" }}>
                    {h.ma_hoc_sinh && <span>{h.ma_hoc_sinh}</span>}
                    <span className="gv-ma-meet">{h.ma_meet}</span>
                    {h.so_vi_pham > 0 && <b style={{ color: "#C00041" }}>{h.so_vi_pham} vi phạm</b>}
                  </div>
                  {h.canh_bao_do
                    ? <div style={{ color: "#C00041", fontWeight: 700, lineHeight: 1.35 }}>⚠ {h.canh_bao_do}</div>
                    : <div style={{ color: "#4A4060", lineHeight: 1.35 }}>{h.dong_cuoi}</div>}
                </button>
              )
            })}
            {dsLoc.length === 0 && <div className="gv-phu">{buoi.hoc_sinh.length ? "Không có học sinh nào ở trạng thái này." : "Lớp chưa có học sinh."}</div>}
          </div>
        </main>

        {chon && (
          <aside className="gv-gs-ben">
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div className="mat-mo">Chi tiết học sinh</div>
              <div style={{ fontSize: 22, fontWeight: 800 }}>{chon.ho_ten}</div>
              <div className="gv-hang gv-phu">
                <PillTrangThai tt={chon.trang_thai} />
                {chon.ma_hoc_sinh && <span>{chon.ma_hoc_sinh}</span>}
                <span>Tên trên Meet: <span className="gv-ma-meet">{chon.ma_meet}</span></span>
              </div>
              {chon.canh_bao_do && <div className="gv-mo-khoa" style={{ color: "#C00041", fontWeight: 600, fontSize: 14 }}>
                ⚠ {chon.canh_bao_do}. Thầy cô hỏi lại em lý do; nếu không mất mạng thật, báo trung tâm để đổi khoá máy.</div>}
              {chon.vao_luc && <div className="gv-phu">
                Vào lớp lúc {hhmm(chon.vao_luc)}{chon.ra_luc && ` · ra lúc ${hhmm(chon.ra_luc)}`}<br />
                {chon.meet_vao_luc ? `Google Meet: vào lúc ${hhmm(chon.meet_vao_luc)} · ${chon.meet_phut} phút trong phòng`
                  : chon.meet_trang_thai ? "Google Meet: chưa vào phòng" : "Google Meet: máy chưa đọc được trạng thái"}
              </div>}
            </div>

            {coDieuKhien && chon.vao_luc && !chon.ra_luc && <>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <button type="button" className="gv-nut chinh" onClick={() => setHop({ loai: "nhac_nho" })}>Nhắc nhở</button>
                <button type="button" className="gv-nut" disabled={dangGui} onClick={() => void lenh("mo_lai_ide", "Đã mở lại IDE")}>
                  Mở lại IDE</button>
              </div>
              <div className="gv-mo-khoa">
                <label htmlFor="gv-ly-do" style={{ fontSize: 13, fontWeight: 700, color: "#C00041" }}>Mở khoá máy này — bắt buộc ghi lý do</label>
                <input id="gv-ly-do" className="gv-o-nhap" value={lyDo} onChange={(e) => setLyDo(e.target.value)}
                  placeholder="Ví dụ: máy em bị treo, cần khởi động lại" />
                <button type="button" className="gv-nut vien-do" disabled={!lyDo.trim() || dangGui}
                  onClick={() => void lenh("mo_khoa", "Máy sẽ mở khoá trong vài giây", { ly_do: lyDo }).then((ok) => ok && setLyDo(""))}>
                  Mở khoá máy</button>
              </div>
            </>}

            <div>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Dòng thời gian</div>
              {dongThoiGian.length === 0 && <div className="gv-phu">Chưa có sự kiện.</div>}
              {[...dongThoiGian].reverse().map((t) => (
                <div key={t.id} className="gv-dtg">
                  <span style={{ fontWeight: 700, color: "#4A4060" }}>{hhmm(t.luc)}</span>
                  <span className="gv-cham" style={{ background: MAU_CHAM[t.muc_do] }} />
                  <span style={{ wordBreak: "break-word" }}>{t.noi_dung}</span>
                </div>
              ))}
            </div>
          </aside>
        )}
      </div>

      {hop?.loai === "nhac_nho" && chon && (
        <HopThoai tieuDe={`Nhắc nhở ${chon.ho_ten}`} onDong={dongHop} chan={<>
          <button type="button" className="gv-nut" onClick={dongHop}>Huỷ</button>
          <button type="button" className="gv-nut chinh" disabled={dangGui}
            onClick={() => void lenh("nhac_nho", "Đã gửi nhắc nhở", { noi_dung: noiDung }).then((ok) => ok && dongHop())}>Gửi nhắc nhở</button>
        </>}>
          <div>Hiện trên máy em trong vài giây.</div>
          <textarea className="gv-o-nhap" rows={3} autoFocus value={noiDung} maxLength={500} onChange={(e) => setNoiDung(e.target.value)}
            placeholder="Để trống: “Thầy cô nhắc em tập trung vào bài học nhé!”" />
        </HopThoai>
      )}

      {hop?.loai === "thong_bao" && (
        <HopThoai tieuDe="Thông báo cho cả lớp" onDong={dongHop} chan={<>
          <button type="button" className="gv-nut" onClick={dongHop}>Huỷ</button>
          <button type="button" className="gv-nut chinh" disabled={dangGui || !noiDung.trim()}
            onClick={() => void lam(() => goiApiThongBao("POST", `/api/cdc/buoi/${buoiHocId}/thong_bao_lop`, { noi_dung: noiDung }))
              .then((ok) => ok && dongHop())}>Gửi cả lớp</button>
        </>}>
          <div>Hiện trên máy mọi em đang trong lớp (≤ 10 giây), em bấm “Em đã hiểu” để đóng.</div>
          <textarea className="gv-o-nhap" rows={3} autoFocus value={noiDung} maxLength={500} onChange={(e) => setNoiDung(e.target.value)}
            placeholder="Ví dụ: Cả lớp mở bài 3 trên CDOJ nhé!" />
        </HopThoai>
      )}

      {hop?.loai === "ma_thoat" && (
        <HopThoai tieuDe="Mã thoát của buổi" onDong={dongHop}>
          <div>Đọc cho học sinh cần kết thúc sớm. Khi thầy cô bấm “Kết thúc buổi”, máy tự mở — không cần mã.</div>
          <div className="gv-ma-to">{maThoat ?? "…"}</div>
        </HopThoai>
      )}

      {hop?.loai === "meet" && (
        <HopThoai tieuDe="Đối chiếu danh sách Meet" onDong={dongHop} chan={<>
          <button type="button" className="gv-nut" onClick={dongHop}>Đóng</button>
          <button type="button" className="gv-nut chinh" disabled={dangGui || !noiDung.trim()}
            onClick={() => void lam(async () => {
              setKqMeet(await goiApi<GvDoiChieuMeet>("POST", `/api/cdc/buoi/${buoiHocId}/doi_chieu_meet`, { danh_sach: noiDung.split("\n") }))
            })}>Đối chiếu</button>
        </>}>
          <div>Trên Meet mở “Mọi người”, chọn và copy danh sách tên, dán vào đây (mỗi dòng một người).</div>
          <textarea className="gv-o-nhap" rows={7} autoFocus value={noiDung} onChange={(e) => setNoiDung(e.target.value)}
            placeholder={"HV000123 – Nguyễn Văn An · K7\nHV000141 – Trần Minh Khang · Q2"} />
          {kqMeet && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
              <div><b>Vào Meet nhưng không qua app:</b> {kqMeet.ngoai_cdc.join(", ") || "không có"}</div>
              <div><b>Vào app nhưng không thấy trên Meet:</b> {kqMeet.vao_cdc_khong_co_trong_meet.join(", ") || "không có"}</div>
              <div><b>Gõ sai tên trên Meet:</b> {kqMeet.sai_ma_meet.map((s) => `${s.ten_tren_meet} (đúng: ${s.ma_dung})`).join(", ") || "không có"}</div>
              <div><b>Không nhận ra:</b> {kqMeet.khong_nhan_ra.join(", ") || "không có"}</div>
            </div>
          )}
        </HopThoai>
      )}

      {hop?.loai === "ket_thuc" && (
        <HopThoai tieuDe="Kết thúc buổi?" onDong={dongHop} chan={<>
          <button type="button" className="gv-nut" onClick={dongHop}>Huỷ</button>
          <button type="button" className="gv-nut do" disabled={dangGui}
            onClick={() => void lam(() => goiApiThongBao("POST", `/api/cdc/buoi/${buoiHocId}/ket_thuc`))
              .then((ok) => { if (ok) { trangThaiTruoc.current = "xong"; setHop({ loai: "diem_danh" }) } })}>Kết thúc buổi</button>
        </>}>
          <div>Mọi máy học sinh sẽ tự mở khoá trong vài giây, sau đó thầy cô kiểm tra điểm danh.</div>
        </HopThoai>
      )}

      {hop?.loai === "diem_danh" && <DiemDanh buoiHocId={buoiHocId} onDong={dongHop} />}

      {hop?.loai === "gia_han" && (
        <HopThoai tieuDe="Gia hạn giờ dạy" onDong={dongHop} chan={<>
          <button type="button" className="gv-nut" onClick={dongHop}>Không gia hạn</button>
          <button type="button" className="gv-nut chinh" disabled={dangGui || soPhutGiaHan < 1 || soPhutGiaHan > conGiaHan}
            onClick={() => void giaHan(soPhutGiaHan)}>Gia hạn {soPhutGiaHan} phút</button>
        </>}>
          <div>Buổi kết thúc lúc <b>{hhmm(buoi.ket_thuc)}</b> (còn {buoi.con_phut} phút). Gia hạn thì máy mọi em đang trong lớp nhận
            giờ kết thúc mới và thông báo trong ≤ 10 giây.</div>
          <div className="gv-hang">
            {PHUT_GIA_HAN_NHANH.filter((p) => p <= conGiaHan).map((p) => (
              <button key={p} type="button" className={`gv-chip ${soPhutGiaHan === p ? "chon" : ""}`} onClick={() => setSoPhutGiaHan(p)}>
                +{p} phút</button>
            ))}
            <label className="gv-hang" style={{ gap: 6, marginLeft: 8 }}>Khác
              <input className="gv-o-nhap" type="number" min={1} max={conGiaHan} value={soPhutGiaHan} style={{ width: 90, height: 34 }}
                onChange={(e) => setSoPhutGiaHan(Math.max(0, Math.floor(Number(e.target.value) || 0)))} /> phút</label>
          </div>
          <div className="gv-phu">
            Kết thúc mới: <b>{hhmm(new Date(Date.parse(`${buoi.ket_thuc.slice(0, 19)}+07:00`) + soPhutGiaHan * 60000 + 7 * 3600000).toISOString())}</b>
            {" · "}còn gia hạn được tối đa {conGiaHan} phút{buoi.gia_han_phut ? ` (đã gia hạn ${buoi.gia_han_phut} phút)` : ""}.
          </div>
          {soPhutGiaHan > conGiaHan && <div className="loi">Chỉ còn gia hạn được tối đa {conGiaHan} phút</div>}
        </HopThoai>
      )}
    </>
  )
}
