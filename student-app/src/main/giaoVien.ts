import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { BrowserWindow, app, clipboard, dialog, ipcMain, shell } from "electron"
import { type KetQua, type PhienGv, type PhuongThuc, QUYEN_GV } from "@shared/types"
import { LoiApi } from "./api"
import { type PhienGvLuu, luuTru } from "./luuTru"

/**
 * Chế độ giáo viên: giao diện giáo viên nằm ngay trong app (không mở web QLTT).
 * GV đăng nhập bằng tài khoản QLTT; main giữ token (mã hoá trên máy) và gọi API thay cho giao diện.
 * Giao diện chỉ gọi được nhóm API lớp của tôi + giám sát buổi.
 */

/** Đường API giao diện GV được phép gọi (cùng phạm vi backend cho nhóm GiaoVienNgoai) */
const API_DUOC_GOI = /^\/api\/cdc\/(lop_cua_toi|buoi)(\/[\w-]+)*\/?(\?[\w=&%.:-]*)?$/

const CO_NOI = { width: 380, height: 300 }
const CO_NOI_NHO = { width: 300, height: 124 }

interface ThamSo {
  apiBaseUrl: string
  cuaSoChinh: () => BrowserWindow | null
  taiGiaoDien: (w: BrowserWindow, hash: string) => void
  /** Máy đang trong giờ học (khoá máy học sinh): không cho dùng chế độ giáo viên */
  dangHoc: () => boolean
}

const tomTat = (p: PhienGvLuu): PhienGv => ({ tenDangNhap: p.tenDangNhap, quyen: p.quyen })

export function batDauCheDoGiaoVien({ apiBaseUrl, cuaSoChinh, taiGiaoDien, dangHoc }: ThamSo) {
  let cuaSoNoi: BrowserWindow | null = null
  let henRoi: NodeJS.Timeout | undefined
  /** GV không chọn "ghi nhớ" (đăng nhập trên máy học sinh): phiên chỉ nằm trong bộ nhớ, tắt app là mất */
  let phienTam: PhienGvLuu | null = null

  const docPhien = () => phienTam ?? luuTru.docGv()
  const ghiPhien = (p: PhienGvLuu) => { if (phienTam) phienTam = p; else luuTru.ghiGv(p) }
  const xoaPhien = () => { phienTam = null; luuTru.xoaGv() }

  async function fetchApi(duong: string, init: RequestInit, token?: string) {
    try {
      return await fetch(`${apiBaseUrl}${duong}`, {
        ...init,
        headers: { ...(init.headers ?? {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        signal: AbortSignal.timeout(15_000),
      })
    } catch {
      throw new LoiApi("Không kết nối được máy chủ. Thầy cô kiểm tra mạng nhé.", 0)
    }
  }

  async function docLoi(res: Response, macDinh: string) {
    const json = (await res.json().catch(() => ({}))) as { detail?: unknown; message?: unknown }
    if (typeof json.detail === "string") return json.detail
    if (Array.isArray(json.detail)) return "Dữ liệu gửi lên chưa đúng"
    return typeof json.message === "string" ? json.message : macDinh
  }

  /** access token hết hạn: đổi bằng refresh token (thất bại = đăng xuất) */
  async function lamMoiToken(p: PhienGvLuu): Promise<PhienGvLuu | null> {
    if (!p.refreshToken) return null
    const res = await fetchApi("/api/auth/refresh", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ refresh_token: p.refreshToken }).toString(),
    })
    if (!res.ok) return null
    const json = (await res.json()) as { data?: { token?: { access_token: string }; quyen_list?: string[] } }
    if (!json.data?.token?.access_token) return null
    const moi = { ...p, accessToken: json.data.token.access_token, quyen: json.data.quyen_list ?? p.quyen }
    ghiPhien(moi)
    return moi
  }

  function hetPhien() {
    xoaPhien()
    dongNoi()
    cuaSoChinh()?.webContents.send("gv:het-phien", "Phiên đăng nhập giáo viên đã hết hạn, thầy cô đăng nhập lại nhé.")
  }

  /** Gọi API bằng token GV, tự làm mới token một lần khi bị 401 */
  async function goi(method: PhuongThuc, duong: string, init: RequestInit = {}): Promise<Response> {
    if (!API_DUOC_GOI.test(duong) || duong.includes("..")) throw new LoiApi("Đường API không được phép", 403)
    let p = docPhien()
    if (!p) throw new LoiApi("Thầy cô cần đăng nhập lại", 401)
    let res = await fetchApi(duong, { ...init, method }, p.accessToken)
    if (res.status === 401) {
      p = await lamMoiToken(p)
      if (!p) {
        hetPhien()
        throw new LoiApi("Phiên đăng nhập đã hết hạn, thầy cô đăng nhập lại nhé", 401)
      }
      res = await fetchApi(duong, { ...init, method }, p.accessToken)
    }
    if (!res.ok) throw new LoiApi(await docLoi(res, "Máy chủ báo lỗi, thầy cô thử lại nhé"), res.status)
    return res
  }

  async function boc<T>(fn: () => Promise<T>): Promise<KetQua<T>> {
    try {
      return { ok: true, data: await fn() }
    } catch (e) {
      return { ok: false, loi: (e as Error).message }
    }
  }

  // ---------------------------------------------------------------- cửa sổ nổi

  function dongNoi() {
    if (cuaSoNoi && !cuaSoNoi.isDestroyed()) cuaSoNoi.close()
    cuaSoNoi = null
  }

  function baoThuNho(thuNho: boolean) {
    if (!cuaSoNoi || cuaSoNoi.isDestroyed()) return
    const co = thuNho ? CO_NOI_NHO : CO_NOI
    cuaSoNoi.setSize(co.width, co.height)
    cuaSoNoi.webContents.send("gv:thu-nho", thuNho)
  }

  /** Rời cả cửa sổ chính lẫn cửa sổ nổi = GV đã sang app khác (Meet, Zoom…) -> thu nhỏ cửa sổ nổi */
  function khiRoi() {
    clearTimeout(henRoi)
    henRoi = setTimeout(() => {
      const dangChon = BrowserWindow.getFocusedWindow()
      if (!dangChon) baoThuNho(true)
    }, 200)
  }
  function khiVe() {
    clearTimeout(henRoi)
    baoThuNho(false)
  }

  let daGanChinh = false
  function ganCuaSoChinh() {
    const w = cuaSoChinh()
    if (!w || daGanChinh) return
    daGanChinh = true
    w.on("blur", khiRoi)
    w.on("focus", khiVe)
    // không ghi nhớ đăng nhập: đóng cửa sổ (lui xuống khay hoặc huỷ hẳn) là đăng xuất GV, em học sinh mở lại không thấy màn GV
    const dongPhienTam = () => {
      if (!phienTam) return
      xoaPhien()
      dongNoi()
      if (!w.isDestroyed()) w.webContents.send("gv:het-phien")
    }
    w.on("hide", dongPhienTam)
    w.on("closed", () => {
      daGanChinh = false
      dongPhienTam()
    })
  }

  function moNoi(buoiHocId: string) {
    ganCuaSoChinh()
    if (cuaSoNoi && !cuaSoNoi.isDestroyed()) {
      cuaSoNoi.close()
    }
    const noi = new BrowserWindow({
      ...CO_NOI, minWidth: 260, minHeight: 110, alwaysOnTop: true, frame: false, resizable: true, maximizable: false,
      minimizable: false, fullscreenable: false, skipTaskbar: true, show: false, backgroundColor: "#240844",
      title: "Giám sát lớp",
      webPreferences: { preload: join(__dirname, "../preload/index.js"), contextIsolation: true, sandbox: true },
    })
    cuaSoNoi = noi
    noi.setAlwaysOnTop(true, "floating")
    noi.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    // đặt ở góc phải trên màn hình
    const chinh = cuaSoChinh()
    if (chinh) {
      const { x, y, width } = chinh.getBounds()
      noi.setPosition(Math.max(0, x + width - CO_NOI.width - 24), y + 72)
    }
    noi.once("ready-to-show", () => noi.showInactive())
    noi.on("blur", khiRoi)
    noi.on("focus", khiVe)
    noi.on("closed", () => { if (cuaSoNoi === noi) cuaSoNoi = null })
    taiGiaoDien(noi, `gv-noi?buoi=${encodeURIComponent(buoiHocId)}`)
  }

  // ---------------------------------------------------------------- IPC

  ipcMain.handle("gv:phien", () => {
    const p = docPhien()
    return p ? tomTat(p) : null
  })

  ipcMain.handle("gv:dang-nhap", (_e, tenDangNhap: string, matKhau: string, ghiNho: boolean) => boc(async () => {
    if (dangHoc()) throw new Error("Máy đang trong giờ học, chưa dùng được chế độ giáo viên")
    const res = await fetchApi("/api/auth/login-json", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ten_dang_nhap: tenDangNhap.trim(), password: matKhau }),
    })
    if (!res.ok) throw new LoiApi(await docLoi(res, "Đăng nhập không thành công"), res.status)
    const json = (await res.json()) as { data?: { token: { access_token: string; refresh_token?: string }; quyen_list?: string[] } }
    const quyen = json.data?.quyen_list ?? []
    if (!json.data?.token?.access_token) throw new Error("Máy chủ trả dữ liệu đăng nhập không đúng")
    if (!quyen.includes(QUYEN_GV.XEM)) {
      throw new Error("Tài khoản này chưa được cấp quyền dạy lớp trên Code Dream Class. Thầy cô báo trung tâm nhé.")
    }
    const p: PhienGvLuu = { tenDangNhap: tenDangNhap.trim(), accessToken: json.data.token.access_token,
                            refreshToken: json.data.token.refresh_token, quyen }
    xoaPhien()
    if (ghiNho) luuTru.ghiGv(p)
    else phienTam = p
    ganCuaSoChinh()
    return tomTat(p)
  }))

  ipcMain.handle("gv:dang-xuat", () => {
    xoaPhien()
    dongNoi()
  })

  ipcMain.handle("gv:goi", (_e, method: PhuongThuc, duong: string, body?: unknown) => boc(async () => {
    const res = await goi(method, duong, body === undefined ? {} : {
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    const json = (await res.json().catch(() => ({}))) as { message?: string; data?: unknown }
    return { message: json.message ?? "", data: json.data }
  }))

  ipcMain.handle("gv:luu-excel", (_e, lopId: string, tenLop: string) => boc(async () => {
    const res = await goi("GET", `/api/cdc/lop_cua_toi/${encodeURIComponent(lopId)}/excel`)
    const data = Buffer.from(await res.arrayBuffer())
    const ten = `${tenLop.replace(/[\\/:*?"<>|]+/g, " ").trim() || "lop"}.xlsx`
    const w = cuaSoChinh()
    const opts = { defaultPath: join(app.getPath("downloads"), ten), filters: [{ name: "Excel", extensions: ["xlsx"] }] }
    const kq = w ? await dialog.showSaveDialog(w, opts) : await dialog.showSaveDialog(opts)
    if (kq.canceled || !kq.filePath) return undefined
    writeFileSync(kq.filePath, data)
    return kq.filePath
  }))

  ipcMain.handle("gv:copy", (_e, text: string) => clipboard.writeText(String(text)))
  ipcMain.handle("gv:mo-link", (_e, url: string) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
  })
  ipcMain.handle("gv:mo-cua-so-noi", (_e, buoiHocId: string) => {
    if (docPhien()) moNoi(buoiHocId)
  })
  ipcMain.handle("gv:dong-cua-so-noi", () => dongNoi())
  ipcMain.handle("gv:ve-cua-so-chinh", (_e, buoiHocId: string) => {
    const w = cuaSoChinh()
    if (!w) return
    if (w.isMinimized()) w.restore()
    if (process.platform === "darwin") void app.dock?.show()
    w.show()
    w.focus()
    w.webContents.send("gv:mo-buoi", buoiHocId)
  })

  return { dongNoi }
}
