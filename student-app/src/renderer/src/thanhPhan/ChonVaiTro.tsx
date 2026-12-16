/** Công tắc Học sinh / Giáo viên ở đầu màn đăng nhập: hai màn đăng nhập chuyển qua lại bằng một chỗ duy nhất */
export function ChonVaiTro({ vaiTro, onDoi }: { vaiTro: "hoc_sinh" | "giao_vien"; onDoi: () => void }) {
  return (
    <div className="chon-vai-tro" role="radiogroup" aria-label="Đăng nhập với vai trò">
      {([["hoc_sinh", "Học sinh"], ["giao_vien", "Giáo viên"]] as const).map(([v, ten]) => (
        <button key={v} type="button" role="radio" aria-checked={vaiTro === v} className={vaiTro === v ? "chon" : ""}
          onClick={() => { if (vaiTro !== v) onDoi() }}>{ten}</button>
      ))}
    </div>
  )
}
