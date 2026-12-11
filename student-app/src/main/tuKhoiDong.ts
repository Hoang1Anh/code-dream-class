import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { app } from "electron"
import { luuTru } from "./luuTru"

const fileLinux = () => join(app.getPath("home"), ".config", "autostart", "code-dream-class.desktop")

/** Mở máy -> app tự chạy ngầm ở khay hệ thống (nhắc lịch học); đang có buổi dở thì khoá tiếp. */
const THAM_SO = ["--nen"]

let dangHoc = false

function dat(bat: boolean) {
  if (!app.isPackaged) return // bản dev không ghi vào danh sách tự chạy của máy
  if (process.platform === "linux") {
    if (!bat) return void rmSync(fileLinux(), { force: true })
    mkdirSync(join(app.getPath("home"), ".config", "autostart"), { recursive: true })
    writeFileSync(fileLinux(), `[Desktop Entry]\nType=Application\nName=Code Dream Class\nExec="${process.execPath}" ${THAM_SO.join(" ")}\nX-GNOME-Autostart-enabled=true\n`)
  } else {
    app.setLoginItemSettings({ openAtLogin: bat, openAsHidden: true, args: THAM_SO })
  }
}

/** Trong giờ học luôn bật (máy khởi động lại thì khoá tiếp); ngoài giờ theo cài đặt “chạy ngầm”. */
export function capNhatTuKhoiDong(trongGioHoc = dangHoc) {
  dangHoc = trongGioHoc
  dat(trongGioHoc || luuTru.docCaiDat().chayNen)
}

/** App được hệ điều hành mở lúc đăng nhập (không hiện cửa sổ) */
export function moLucKhoiDong(): boolean {
  if (process.argv.includes("--nen")) return true
  return process.platform === "darwin" && app.getLoginItemSettings().wasOpenedAtLogin === true
}
