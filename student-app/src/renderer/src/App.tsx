import type { HoSoTomTat, TrangThaiPhien } from "@shared/types"
import { useCallback, useEffect, useState } from "react"
import { KichHoat } from "./manHinh/KichHoat"
import { PhuHuynh } from "./manHinh/PhuHuynh"
import { TrongBuoi } from "./manHinh/TrongBuoi"
import { VaoLop } from "./manHinh/VaoLop"

type ManHinh =
  | { ten: "vao_lop"; hoSoId?: string }
  | { ten: "kich_hoat" }
  | { ten: "phu_huynh"; hoSo: HoSoTomTat }

export function App() {
  const [dsHoSo, setDsHoSo] = useState<HoSoTomTat[] | null>(null)
  const [phien, setPhien] = useState<TrangThaiPhien | null>(null)
  const [manHinh, setManHinh] = useState<ManHinh>({ ten: "vao_lop" })
  const [thongBaoKetThuc, setThongBaoKetThuc] = useState<string>()
  const [thongBaoXin, setThongBaoXin] = useState<string>()

  const taiLai = useCallback(async () => {
    setPhien(await window.cdc.phienHienTai())
    setDsHoSo(await window.cdc.dsHoSo())
  }, [])

  // khay hệ thống / thông báo nhắc lịch / cửa sổ lịch mở màn hình vào lớp (lịch học có cửa sổ riêng)
  useEffect(() => window.cdc.onMoManHinh(async (m) => {
    const ds = await window.cdc.dsHoSo()
    setDsHoSo(ds)
    setManHinh({ ten: "vao_lop", hoSoId: (ds.find((h) => h.id === m.hoSoId) ?? ds[0])?.id })
  }), [])

  // em khác đăng nhập / đăng xuất / trung tâm gỡ máy: về màn đăng nhập, báo lý do
  useEffect(() => window.cdc.onHoSoDoi((lyDo) => {
    setManHinh({ ten: "vao_lop" })
    setThongBaoKetThuc(undefined)
    if (lyDo) window.alert(`Máy cần đăng nhập lại: ${lyDo}`)
    void taiLai()
  }), [taiLai])

  useEffect(() => {
    void taiLai()
    return window.cdc.onThongBao((tb) => {
      if (tb.loai === "trang_thai") setPhien(tb.trangThai)
      if (tb.loai === "ket_thuc") {
        setPhien(null)
        setThongBaoKetThuc(tb.lyDo)
      }
    })
  }, [taiLai])

  if (dsHoSo === null) return null
  if (phien) return <TrongBuoi phien={phien} />
  if (dsHoSo.length === 0 || manHinh.ten === "kich_hoat") {
    return <KichHoat hoSoHienTai={dsHoSo[0]} onXong={(tb) => { setThongBaoXin(tb); setManHinh({ ten: "vao_lop" }); void taiLai() }}
      onHuy={() => setManHinh({ ten: "vao_lop" })} />
  }
  if (manHinh.ten === "phu_huynh") {
    return <PhuHuynh hoSo={manHinh.hoSo} onQuayLai={() => setManHinh({ ten: "vao_lop", hoSoId: manHinh.hoSo.id })} />
  }
  return (
    <VaoLop key={manHinh.ten === "vao_lop" ? manHinh.hoSoId : undefined} dsHoSo={dsHoSo} hoSoMacDinh={manHinh.ten === "vao_lop" ? manHinh.hoSoId : undefined}
      thongBao={thongBaoKetThuc} thongBaoXin={thongBaoXin} onDaVaoLop={taiLai}
      onThemHoSo={() => setManHinh({ ten: "kich_hoat" })} onPhuHuynh={(hoSo) => setManHinh({ ten: "phu_huynh", hoSo })}
      onLichHoc={(hoSo) => void window.cdc.moLich(hoSo.id)}
      onDaDangXuat={() => { setThongBaoKetThuc(undefined); setManHinh({ ten: "vao_lop" }); void taiLai() }} />
  )
}
