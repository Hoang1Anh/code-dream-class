import type { GvHocVienCo, GvHocVienLop, GvLichSu, GvLop, GvYeuCau } from "@shared/types"
import { useState } from "react"
import { hhmm } from "../gio"
import { HopThoai, TRANG_THAI_DIEM_DANH, bao, baoLoi, gioNgay, goiApi, ngayVn, useTai } from "./chung"
import { copyTinNhan, layMaLop } from "./LopCuaToi"

const TheHv = ({ h }: { h: GvHocVienCo }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
    <span>{h.ma_hoc_sinh && <span style={{ color: "#7F26C4", fontWeight: 700, marginRight: 6 }}>{h.ma_hoc_sinh}</span>}
      <b>{h.ho_ten}</b></span>
    {h.la_hoc_sinh_ngoai && <span className="pill" style={{ alignSelf: "flex-start", color: "#8A5A00", background: "#FFF0C7" }}>Ngoài trung tâm</span>}
  </div>
)

const truong = (h: GvHocVienCo) => [h.lop && `Lớp ${h.lop}`, h.truong].filter(Boolean).join(" · ") || "—"

const PillDiemDanh = ({ v }: { v?: number | null }) => {
  const t = TRANG_THAI_DIEM_DANH.find((x) => x.value === v)
  return t ? <span className="pill" style={{ color: t.mau, background: t.nen }}>{t.label}</span> : <>—</>
}

function LichSu({ lopId, hv, onDong }: { lopId: string; hv: GvHocVienCo; onDong: () => void }) {
  const { data, loi } = useTai(() => goiApi<GvLichSu>("GET", `/api/cdc/lop_cua_toi/${lopId}/hoc_vien/${hv.hoc_sinh_id}/lich_su`),
    [lopId, hv.hoc_sinh_id])
  return (
    <HopThoai tieuDe={`Lịch sử học · ${hv.ho_ten ?? ""}`} onDong={onDong} rong={900}>
      {loi && <div className="loi">{loi}</div>}
      {!data && !loi && <div className="gv-phu">Đang tải…</div>}
      {data && <>
        <div className="gv-hang" style={{ gap: 16 }}>
          {data.ma_hoc_sinh ? <span>Mã HV <b>{data.ma_hoc_sinh}</b></span>
            : <span className="pill" style={{ color: "#8A5A00", background: "#FFF0C7" }}>Học viên ngoài trung tâm</span>}
          <span>Ngày sinh <b>{ngayVn(data.ngay_sinh)}</b></span>
        </div>
        <div className="gv-so-lieu">
          {([[data.tong.so_buoi, "Buổi", "#4A1585"], [data.tong.co_mat, "Có mặt", "#0B7A68"], [data.tong.vang, "Vắng", "#C00041"],
             [data.tong.vi_pham, "Vi phạm", "#B35F00"]] as const).map(([so, ten, mau]) => (
            <div key={ten} className="gv-so" style={{ borderTop: `4px solid ${mau}` }}><b style={{ color: mau }}>{so}</b>{ten}</div>
          ))}
        </div>
        <div className="gv-bang-boc" style={{ maxHeight: 420 }}>
          <table className="gv-bang">
            <thead><tr><th>Ngày</th><th>Buổi</th><th>Vào / ra</th><th>Meet</th><th>Điểm danh</th><th>Vi phạm</th></tr></thead>
            <tbody>
              {data.buoi.map((b) => (
                <tr key={b.buoi_hoc_id}>
                  <td>{ngayVn(b.ngay)}</td>
                  <td>{b.ten_buoi_hoc || b.ten_lop}<div className="gv-phu" style={{ fontSize: 12 }}>{hhmm(b.bat_dau)}–{hhmm(b.ket_thuc)}</div></td>
                  <td>{b.vao_luc ? `${hhmm(b.vao_luc)}${b.ra_luc ? ` – ${hhmm(b.ra_luc)}` : ""}` : "—"}</td>
                  <td>{b.meet_phut}′</td>
                  <td><PillDiemDanh v={b.diem_danh} /></td>
                  <td>{b.so_vi_pham ? <span style={{ color: "#C00041" }}>{b.so_vi_pham}: {b.vi_pham.join(", ")}</span>
                    : <span className="gv-phu">0</span>}</td>
                </tr>
              ))}
              {data.buoi.length === 0 && <tr><td colSpan={6} className="gv-phu" style={{ textAlign: "center" }}>Em chưa học buổi nào</td></tr>}
            </tbody>
          </table>
        </div>
      </>}
    </HopThoai>
  )
}

/** Một lớp: em xin vào (duyệt / từ chối), danh sách học viên, lịch sử từng em, tải Excel. */
export function ChiTietLop({ lopId, onQuayLai, onGiamSat }: { lopId: string; onQuayLai: () => void; onGiamSat: (buoiHocId: string) => void }) {
  const lop = useTai(async () => (await goiApi<GvLop[]>("GET", "/api/cdc/lop_cua_toi/")).find((l) => l.lop_id === lopId), [lopId], 30_000)
  const yeuCau = useTai(() => goiApi<GvYeuCau[]>("GET", `/api/cdc/lop_cua_toi/${lopId}/yeu_cau`), [lopId], 15_000)
  const hocVien = useTai(() => goiApi<GvHocVienLop[]>("GET", `/api/cdc/lop_cua_toi/${lopId}/hoc_vien`), [lopId], 60_000)
  const [tab, setTab] = useState<"yeu_cau" | "hoc_vien">()
  const [xem, setXem] = useState<GvHocVienCo>()
  const [dangDuyet, setDangDuyet] = useState<string>()
  const [timKiem, setTimKiem] = useState("")
  const l = lop.data
  const soCho = yeuCau.data?.length ?? 0
  const tabHienTai = tab ?? (soCho ? "yeu_cau" : "hoc_vien")

  const duyet = async (y: GvYeuCau, dongY: boolean) => {
    setDangDuyet(y.yeu_cau_id)
    try {
      await goiApi("POST", `/api/cdc/lop_cua_toi/${lopId}/yeu_cau/${y.yeu_cau_id}`, { dong_y: dongY })
      bao(dongY ? `Đã cho ${y.ho_ten} vào lớp` : `Đã từ chối ${y.ho_ten}`)
      await Promise.all([yeuCau.taiLai(), hocVien.taiLai(), lop.taiLai()])
    } catch (e) {
      baoLoi(e)
    } finally {
      setDangDuyet(undefined)
    }
  }

  const taiExcel = async () => {
    const kq = await window.cdc.gv.luuExcel(lopId, l?.ten_lop ?? "lop")
    if (!kq.ok) baoLoi(kq.loi)
    else if (kq.data) bao("Đã lưu file Excel")
  }

  const doiMa = async () => {
    if (!window.confirm("Tạo mã lớp mới? Mã cũ sẽ không dùng được nữa (em đã vào lớp vẫn giữ nguyên).")) return
    try {
      const kq = await layMaLop(lopId, true)
      bao(`Mã lớp mới: ${kq.ma_vao_lop}`)
      await lop.taiLai()
    } catch (e) {
      baoLoi(e)
    }
  }

  const tim = timKiem.trim().toLowerCase()
  const dsHv = (hocVien.data ?? []).filter((h) => !tim || `${h.ma_hoc_sinh ?? ""} ${h.ho_ten ?? ""}`.toLowerCase().includes(tim))

  return (
    <div className="gv-than">
      <div className="gv-hang" style={{ alignItems: "flex-start", gap: 16 }}>
        <button type="button" className="gv-nut" onClick={onQuayLai}>← Lớp của tôi</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="gv-tieu-de">{l?.ten_lop ?? " "}</div>
          <div className="gv-phu">{l ? [l.ma_lop, `${l.so_hoc_vien} học viên`, l.buoi_ke_tiep && `buổi tới ${gioNgay(l.buoi_ke_tiep)}`]
            .filter(Boolean).join(" · ") : lop.loi ?? "Đang tải…"}</div>
        </div>
        {l?.buoi_hom_nay && (
          <button type="button" className="gv-nut chinh" onClick={() => onGiamSat(l.buoi_hom_nay!.buoi_hoc_id)}>
            {l.buoi_hom_nay.trang_thai === "xong" ? "Xem buổi hôm nay" : "Giám sát buổi"}</button>
        )}
      </div>

      {l && (
        <div className="gv-hang" style={{ gap: 12 }}>
          <div className="gv-ma-lop" style={{ minWidth: 260 }}>
            <span className="gv-phu" style={{ fontSize: 12 }}>Mã lớp</span>
            <b>{l.ma_vao_lop ?? "—"}</b>
            {l.ma_vao_lop && <button type="button" className="gv-nut nho"
              onClick={() => void window.cdc.gv.copy(l.ma_vao_lop!).then(() => bao("Đã copy mã lớp"))}>Copy</button>}
          </div>
          <button type="button" className="gv-nut" onClick={() => void copyTinNhan(l).catch(baoLoi)}>Copy tin nhắn gửi học viên</button>
          <button type="button" className="gv-nut" onClick={() => void doiMa()}>Đổi mã lớp</button>
          <button type="button" className="gv-nut" onClick={() => void taiExcel()}>Tải Excel</button>
          {l.link_meet && <button type="button" className="gv-nut" onClick={() => void window.cdc.gv.moLink(l.link_meet!)}>Meet ↗</button>}
          {l.link_oj && <button type="button" className="gv-nut" onClick={() => void window.cdc.gv.moLink(l.link_oj!)}>OJ ↗</button>}
        </div>
      )}

      <div className="gv-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tabHienTai === "yeu_cau"} className={tabHienTai === "yeu_cau" ? "chon" : ""}
          onClick={() => setTab("yeu_cau")}>Xin vào lớp {soCho > 0 && <span className="gv-dem">{soCho}</span>}</button>
        <button type="button" role="tab" aria-selected={tabHienTai === "hoc_vien"} className={tabHienTai === "hoc_vien" ? "chon" : ""}
          onClick={() => setTab("hoc_vien")}>Học viên ({hocVien.data?.length ?? l?.so_hoc_vien ?? 0})</button>
        {tabHienTai === "hoc_vien" && (
          <input className="gv-o-nhap" style={{ marginLeft: "auto", width: 260, height: 34, alignSelf: "center" }} placeholder="Tìm theo tên / Mã HV"
            value={timKiem} onChange={(e) => setTimKiem(e.target.value)} />
        )}
      </div>

      {tabHienTai === "yeu_cau" && (
        <div className="gv-bang-boc">
          <table className="gv-bang">
            <thead><tr><th>Học viên</th><th>Ngày sinh</th><th>Lớp / Trường</th><th>SĐT PH</th><th>Xin lúc</th><th /></tr></thead>
            <tbody>
              {(yeuCau.data ?? []).map((y) => (
                <tr key={y.yeu_cau_id}>
                  <td><TheHv h={y} /></td>
                  <td>{ngayVn(y.ngay_sinh)}</td>
                  <td>{truong(y)}</td>
                  <td>{y.sdt_ph || "—"}</td>
                  <td>{gioNgay(y.xin_luc)}</td>
                  <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                    <span className="gv-hang" style={{ justifyContent: "flex-end", flexWrap: "nowrap" }}>
                      <button type="button" className="gv-nut nho chinh" disabled={dangDuyet === y.yeu_cau_id}
                        onClick={() => void duyet(y, true)}>Cho vào</button>
                      <button type="button" className="gv-nut nho vien-do" disabled={dangDuyet === y.yeu_cau_id}
                        onClick={() => void duyet(y, false)}>Từ chối</button>
                    </span>
                  </td>
                </tr>
              ))}
              {yeuCau.data?.length === 0 && <tr><td colSpan={6} className="gv-phu" style={{ textAlign: "center", padding: 24 }}>
                Không có em nào đang chờ duyệt</td></tr>}
              {!yeuCau.data && <tr><td colSpan={6} className="gv-phu">{yeuCau.loi ?? "Đang tải…"}</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tabHienTai === "hoc_vien" && (
        <div className="gv-bang-boc">
          <table className="gv-bang">
            <thead><tr><th>Học viên</th><th>Ngày sinh</th><th>Lớp / Trường</th><th>SĐT PH</th><th>Có mặt</th><th>Vắng</th><th>Vi phạm</th><th /></tr></thead>
            <tbody>
              {dsHv.map((h) => (
                <tr key={h.hoc_sinh_id}>
                  <td><TheHv h={h} /></td>
                  <td>{ngayVn(h.ngay_sinh)}</td>
                  <td>{truong(h)}</td>
                  <td>{h.sdt_ph || "—"}</td>
                  <td style={{ color: "#0B7A68", fontWeight: 700 }}>{h.so_co_mat}</td>
                  <td style={{ color: h.so_vang ? "#C00041" : undefined }}>{h.so_vang}</td>
                  <td style={{ color: h.so_vi_pham ? "#C00041" : undefined, fontWeight: h.so_vi_pham ? 700 : undefined }}>{h.so_vi_pham}</td>
                  <td style={{ textAlign: "right" }}><button type="button" className="gv-nut nho" onClick={() => setXem(h)}>Lịch sử</button></td>
                </tr>
              ))}
              {hocVien.data && dsHv.length === 0 && <tr><td colSpan={8} className="gv-phu" style={{ textAlign: "center", padding: 24 }}>
                {tim ? "Không tìm thấy học viên" : "Lớp chưa có học viên"}</td></tr>}
              {!hocVien.data && <tr><td colSpan={8} className="gv-phu">{hocVien.loi ?? "Đang tải…"}</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {xem && <LichSu lopId={lopId} hv={xem} onDong={() => setXem(undefined)} />}
    </div>
  )
}
