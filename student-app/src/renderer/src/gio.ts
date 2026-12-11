/** Chuỗi giờ VN từ server ("2026-11-27T19:30:00") -> "19:30" */
export const hhmm = (iso?: string | null) => (iso ? iso.slice(11, 16) : "—")

export const ngayVn = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`)
  const thu = ["CN", "Th 2", "Th 3", "Th 4", "Th 5", "Th 6", "Th 7"][d.getDay()]
  return `${thu}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

/** Phút còn lại tới mốc giờ VN (đồng hồ máy học sinh coi như giờ VN) */
export const phutToi = (iso: string) => {
  const muc = Date.parse(`${iso.slice(0, 19)}+07:00`)
  return Math.max(0, Math.ceil((muc - Date.now()) / 60000))
}

/** Ngày hôm nay theo đồng hồ máy (máy học sinh để giờ VN), dạng "YYYY-MM-DD" */
export const ngayHomNay = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
