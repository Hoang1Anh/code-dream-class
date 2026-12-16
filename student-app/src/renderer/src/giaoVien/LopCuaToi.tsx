import type { GvLop } from "@shared/types"
import { useState } from "react"
import { hhmm } from "../gio"
import { bao, baoLoi, gioNgay, goiApi, useTai } from "./chung"

const NHAN_BUOI = { dang: ["Đang học", "#0B7A68"], sap: ["Hôm nay", "#0665BF"], xong: ["Đã học hôm nay", "#6B5F7E"] } as const

const tinNhan = (tenLop: string | null | undefined, ma: string) =>
  `Lớp ${tenLop ?? ""} trên app Code Dream Class — mã lớp: ${ma}\n` +
  `Em mở app, chọn "Mã lớp", nhập mã trên. Học viên trung tâm nhập thêm Mã học viên; ` +
  `bạn chưa có Mã học viên chọn "Không có" rồi nhập họ tên + ngày sinh.`

/** Lấy (tạo nếu chưa có) mã vào lớp */
export const layMaLop = (lopId: string, taoMoi = false) =>
  goiApi<{ ma_vao_lop: string; tin_nhan?: string | null }>("POST",
    `/api/cdc/lop_cua_toi/${lopId}/ma_vao_lop${taoMoi ? "?tao_moi=true" : ""}`)

export async function copyTinNhan(l: GvLop) {
  const kq = l.ma_vao_lop ? { ma_vao_lop: l.ma_vao_lop, tin_nhan: null } : await layMaLop(l.lop_id)
  await window.cdc.gv.copy(kq.tin_nhan || tinNhan(l.ten_lop, kq.ma_vao_lop))
  bao("Đã copy tin nhắn gửi học viên")
}

/** Thứ tự: lớp đang học, lớp có buổi hôm nay, lớp có em chờ duyệt, còn lại theo tên */
const hang = (l: GvLop) =>
  (l.buoi_hom_nay?.trang_thai === "dang" ? 0 : l.buoi_hom_nay?.trang_thai === "sap" ? 1 : l.so_cho_duyet ? 2 : 3)

export function LopCuaToi({ onMoLop, onGiamSat }: { onMoLop: (lopId: string) => void; onGiamSat: (buoiHocId: string) => void }) {
  const { data, loi, dangTai, taiLai } = useTai(() => goiApi<GvLop[]>("GET", "/api/cdc/lop_cua_toi/"), [], 30_000)
  const [dangDoi, setDangDoi] = useState<string>()

  const doiCheDo = async (l: GvLop, cheDo: "duyet" | "tu_do") => {
    if (l.che_do_vao_lop === cheDo) return
    setDangDoi(l.lop_id)
    try {
      await goiApi("PUT", `/api/cdc/lop_cua_toi/${l.lop_id}/che_do`, { che_do_vao_lop: cheDo })
      bao(cheDo === "tu_do" ? "Em nhập mã lớp là vào luôn" : "Em xin vào phải chờ thầy cô duyệt")
      await taiLai()
    } catch (e) {
      baoLoi(e)
    } finally {
      setDangDoi(undefined)
    }
  }

  const taoMa = async (l: GvLop) => {
    try {
      await layMaLop(l.lop_id)
      await taiLai()
    } catch (e) {
      baoLoi(e)
    }
  }

  const ds = [...(data ?? [])].sort((a, b) => hang(a) - hang(b) || (a.ten_lop ?? "").localeCompare(b.ten_lop ?? "", "vi"))
  const homNay = ds.filter((l) => l.buoi_hom_nay && l.buoi_hom_nay.trang_thai !== "xong")

  return (
    <div className="gv-than">
      <div style={{ display: "flex", alignItems: "flex-end", gap: 16 }}>
        <div style={{ flex: 1 }}>
          <div className="mat-mo">Code Dream Class</div>
          <div className="gv-tieu-de">Lớp của tôi</div>
          <div className="gv-phu">
            {data ? `${data.length} lớp · ${homNay.length ? `${homNay.length} buổi dạy hôm nay` : "hôm nay không có buổi dạy"}` : " "}
          </div>
        </div>
        <button type="button" className="gv-nut" onClick={() => void taiLai()}>↻ Làm mới</button>
      </div>

      {homNay.length > 0 && (
        <div className="cs-ke-tiep" style={{ flexDirection: "row", alignItems: "center", gap: 16, padding: "16px 20px" }}>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 2, color: "#25D9BC" }}>
              {homNay[0].buoi_hom_nay!.trang_thai === "dang" ? "ĐANG DIỄN RA" : "BUỔI TIẾP THEO HÔM NAY"}</div>
            <div style={{ fontSize: 22, fontWeight: 800 }}>{homNay[0].ten_lop}</div>
            <div style={{ color: "#DCCDF2" }}>
              {hhmm(homNay[0].buoi_hom_nay!.bat_dau)} – {hhmm(homNay[0].buoi_hom_nay!.ket_thuc)}
              {homNay.length > 1 && ` · còn ${homNay.length - 1} buổi khác hôm nay`}</div>
          </div>
          {homNay[0].link_meet && <button type="button" className="gv-nut toi"
            onClick={() => void window.cdc.gv.moLink(homNay[0].link_meet!)}>Mở Meet</button>}
          <button type="button" className="gv-nut" style={{ height: 44, padding: "0 22px", fontSize: 15, color: "#4A1585", fontWeight: 800 }}
            onClick={() => onGiamSat(homNay[0].buoi_hom_nay!.buoi_hoc_id)}>Vào giám sát →</button>
        </div>
      )}

      {loi && !data && <div className="loi">{loi}</div>}
      {dangTai && !data && <div className="gv-phu">Đang tải lớp…</div>}
      {data && data.length === 0 && (
        <div className="gv-trong">Thầy cô chưa được xếp dạy lớp nào. Trung tâm tạo lớp và xếp thầy cô vào buổi dạy.</div>
      )}

      <div className="gv-luoi-lop">
        {ds.map((l) => {
          const b = l.buoi_hom_nay
          return (
            <div key={l.lop_id} className={`gv-the ${b?.trang_thai === "dang" ? "dang" : ""}`}>
              <div className="gv-hang">
                {b && <span className="pill" style={{ color: "#fff", background: NHAN_BUOI[b.trang_thai][1] }}>
                  {NHAN_BUOI[b.trang_thai][0]} {hhmm(b.bat_dau)}</span>}
                {!b && l.buoi_ke_tiep && <span className="pill" style={{ color: "#4A4060", background: "#EFEAF5" }}>
                  Buổi tới {gioNgay(l.buoi_ke_tiep)}</span>}
                {l.so_cho_duyet > 0 && <span className="pill" style={{ color: "#fff", background: "#C00041" }}>
                  {l.so_cho_duyet} em xin vào</span>}
              </div>
              <div>
                <div className="gv-ten-lop">{l.ten_lop}</div>
                <div className="gv-phu">{[l.ma_lop, `${l.so_hoc_vien} học viên`].filter(Boolean).join(" · ")}</div>
              </div>
              <div className="gv-ma-lop">
                {l.ma_vao_lop ? <>
                  <span className="gv-phu" style={{ fontSize: 12 }}>Mã lớp</span>
                  <b>{l.ma_vao_lop}</b>
                  <button type="button" className="gv-nut nho" onClick={() => void window.cdc.gv.copy(l.ma_vao_lop!).then(() => bao("Đã copy mã lớp"))}>
                    Copy</button>
                </> : <>
                  <span className="gv-phu" style={{ flex: 1 }}>Lớp chưa có mã cho học viên vào</span>
                  <button type="button" className="gv-nut nho chinh" onClick={() => void taoMa(l)}>Tạo mã</button>
                </>}
              </div>
              <div className="gv-hang" style={{ justifyContent: "space-between" }}>
                <span className="gv-phu">Em xin vào lớp</span>
                <div className="gv-seg" role="radiogroup">
                  {([["duyet", "Thầy cô duyệt"], ["tu_do", "Vào luôn"]] as const).map(([v, ten]) => (
                    <button key={v} type="button" role="radio" aria-checked={l.che_do_vao_lop === v} disabled={dangDoi === l.lop_id}
                      className={l.che_do_vao_lop === v ? "chon" : ""} onClick={() => void doiCheDo(l, v)}>{ten}</button>
                  ))}
                </div>
              </div>
              {(!l.link_meet || !l.link_oj) && (
                <div className="gv-canh-bao">Lớp chưa có {[!l.link_meet && "link Meet", !l.link_oj && "link OJ"].filter(Boolean).join(" và ")}
                  {" "}— thầy cô báo trung tâm bổ sung</div>
              )}
              <div className="gv-hang" style={{ marginTop: "auto" }}>
                {b && b.trang_thai !== "xong"
                  ? <button type="button" className="gv-nut chinh" onClick={() => onGiamSat(b.buoi_hoc_id)}>Giám sát buổi</button>
                  : b && <button type="button" className="gv-nut" onClick={() => onGiamSat(b.buoi_hoc_id)}>Xem buổi hôm nay</button>}
                <button type="button" className="gv-nut" onClick={() => onMoLop(l.lop_id)}>
                  Học viên {l.so_cho_duyet > 0 && <span className="gv-dem">{l.so_cho_duyet}</span>}</button>
                <button type="button" className="gv-nut" onClick={() => void copyTinNhan(l).catch(baoLoi)}>Copy tin nhắn</button>
                {l.link_meet && <button type="button" className="gv-nut" onClick={() => void window.cdc.gv.moLink(l.link_meet!)}>Meet ↗</button>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
