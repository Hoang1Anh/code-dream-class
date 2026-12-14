import { join } from "node:path"
import { BrowserWindow, app, shell } from "electron"

/**
 * Chế độ giáo viên (GV ngoài trung tâm): mở web QLTT trong cửa sổ riêng của app.
 * GV đăng nhập bằng tài khoản trung tâm cấp, tạo buổi học (mã buổi cho HS ngoài), giám sát, xem lịch sử vi phạm.
 * Cửa sổ này KHÔNG khoá máy, không dùng chung phiên với phần học sinh.
 */
const PARTITION_GV = "persist:cdc-giao-vien"
const DUONG_MO = "/qltt/lop-cua-toi"

let cuaSoGv: BrowserWindow | null = null
let cuaSoNoi: BrowserWindow | null = null
let henRoi: NodeJS.Timeout | undefined
let roiApp: (() => void) | undefined

const cungGoc = (url: string, goc: string) => {
  try {
    return new URL(url).origin === new URL(goc).origin
  } catch {
    return false
  }
}

const moNgoai = (url: string) => {
  if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
}

export const laCuaSoGiaoVien = (w: BrowserWindow | null | undefined) => !!w && (w === cuaSoGv || w === cuaSoNoi)

export function moCheDoGiaoVien(webUrl: string, onDong: () => void) {
  if (cuaSoGv && !cuaSoGv.isDestroyed()) {
    if (cuaSoGv.isMinimized()) cuaSoGv.restore()
    cuaSoGv.show()
    cuaSoGv.focus()
    return
  }
  const w = new BrowserWindow({
    width: 1366, height: 860, minWidth: 1024, minHeight: 640, show: false, title: "Code Dream Class — Giáo viên",
    autoHideMenuBar: true, backgroundColor: "#F7F4FB",
    webPreferences: { preload: join(__dirname, "../preload/giaoVien.js"), partition: PARTITION_GV, contextIsolation: true, sandbox: true },
  })
  cuaSoGv = w
  const wc = w.webContents

  // chỉ ở trong web QLTT; link ngoài (Meet, CDOJ…) mở bằng trình duyệt của máy
  const giuTrongWeb = (e: { preventDefault: () => void }, url: string) => {
    if (cungGoc(url, webUrl)) return
    e.preventDefault()
    moNgoai(url)
  }
  wc.on("will-navigate", giuTrongWeb)
  wc.on("will-redirect", giuTrongWeb)

  // window.open("") của trang giám sát = cửa sổ nổi: luôn nằm trên mọi cửa sổ khác
  wc.setWindowOpenHandler(({ url }) => {
    if (!url || url === "about:blank") {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 380, height: 300, alwaysOnTop: true, autoHideMenuBar: true, minimizable: false, fullscreenable: false,
          title: "Giám sát lớp",
        },
      }
    }
    if (cungGoc(url, webUrl)) void wc.loadURL(url)
    else moNgoai(url)
    return { action: "deny" }
  })
  wc.on("did-create-window", (noi) => {
    cuaSoNoi = noi
    noi.setAlwaysOnTop(true, "floating")
    noi.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    noi.webContents.on("will-navigate", (e) => e.preventDefault())
    noi.webContents.setWindowOpenHandler(({ url }) => { moNgoai(url); return { action: "deny" } })
    noi.on("blur", () => roiApp?.())
    noi.on("focus", () => clearTimeout(henRoi))
    noi.on("closed", () => { if (cuaSoNoi === noi) cuaSoNoi = null })
  })

  // GV rời sang app khác (Meet, Zoom…) -> báo trang để cửa sổ nổi thu nhỏ; quay lại thì mở to
  const bao = (roi: boolean) => { if (!wc.isDestroyed()) wc.send("gv:roi-cua-so", roi) }
  // rời cả cửa sổ chính lẫn cửa sổ nổi = đã sang app khác
  roiApp = () => {
    clearTimeout(henRoi)
    henRoi = setTimeout(() => {
      const dangChon = BrowserWindow.getFocusedWindow()
      if (!dangChon || (dangChon !== cuaSoNoi && dangChon !== w)) bao(true)
    }, 150)
  }
  w.on("blur", roiApp)
  w.on("focus", () => { clearTimeout(henRoi); bao(false) })

  w.once("ready-to-show", () => w.show())
  w.on("closed", () => {
    clearTimeout(henRoi)
    if (cuaSoNoi && !cuaSoNoi.isDestroyed()) cuaSoNoi.close()
    cuaSoGv = null
    onDong()
  })
  if (process.platform === "darwin") void app.dock?.show()
  void w.loadURL(new URL(DUONG_MO, webUrl).toString())
}
