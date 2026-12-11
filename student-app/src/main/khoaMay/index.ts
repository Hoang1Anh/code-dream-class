import type { NenTang } from "./chung"
import { NenTangLinux } from "./linux"
import { NenTangMac } from "./mac"
import { NenTangWindows } from "./windows"

export function taoNenTang(): NenTang {
  if (process.platform === "win32") return new NenTangWindows()
  if (process.platform === "darwin") return new NenTangMac()
  return new NenTangLinux()
}

/** Gỡ các thay đổi hệ thống còn sót nếu lần trước app bị tắt giữa buổi (taskbar ẩn, phím tắt bị tắt...). */
export async function khoiPhucHeThong() {
  await taoNenTang().dung().catch(() => undefined)
}
