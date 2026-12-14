import { existsSync, mkdirSync } from "node:fs"
import { hostname } from "node:os"
import { join } from "node:path"
import { BrowserWindow, Notification, type WebContents, app, ipcMain, powerMonitor, session } from "electron"
import type {
  BuoiHomNay, CachDangNhap, CaiDatMay, HoSoTomTat, KetQua, KichHoatResponse, LichSuPhuHuynh, LopCuaEm, ManHinhMo, MaLopInfo,
  ThongBaoPhien, ThongTinHocVienNgoai, VaoLopResponse, XinVaoLop,
} from "@shared/types"
import { ApiQltt, LoiApi } from "./api"
import { duocMo, tenMien } from "./boLocWeb"
import { docCauHinh } from "./cauHinh"
import { KhayHeThong } from "./khayHeThong"
import { khoiPhucHeThong } from "./khoaMay/index"
import { LichHocNen, type LoiNhac } from "./lichHoc"
import { type HoSoMay, luuTru } from "./luuTru"
import { PhienHoc, guiBuHangDoi } from "./phienHoc"
import { capNhatTuKhoiDong, moLucKhoiDong } from "./tuKhoiDong"
import { laCuaSoGiaoVien, moCheDoGiaoVien } from "./cheDoGiaoVien"

const cauHinh = docCauHinh()
const api = new ApiQltt(cauHinh.apiBaseUrl)
const PARTITION = "persist:cdc"
/** Hệ điều hành mở app lúc đăng nhập: chạy ngầm ở khay, không hiện cửa sổ */
const chayNgam = moLucKhoiDong()

let cuaSo: BrowserWindow | null = null
let thanh: BrowserWindow | null = null
let cuaSoLich: BrowserWindow | null = null
let phien: PhienHoc | null = null
let dangThoat = false
const webviews = new Set<WebContents>()

if (!app.requestSingleInstanceLock()) app.quit()
app.on("second-instance", () => moCuaSo({ ten: "vao_lop" }))
app.setAppUserModelId("vn.edu.codedream.class") // Windows: cần để hiện thông báo

// ---------------------------------------------------------------- cửa sổ

function taiGiaoDien(w: BrowserWindow, hash = "") {
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL) void w.loadURL(`${process.env.ELECTRON_RENDERER_URL}#${hash}`)
  else void w.loadFile(join(__dirname, "../renderer/index.html"), { hash })
}

function taoCuaSo() {
  cuaSo = new BrowserWindow({
    width: 1280, height: 800, minWidth: 1024, minHeight: 680, show: false, backgroundColor: "#F7F4FB",
    title: "Code Dream Class", autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, "../preload/index.js"), webviewTag: true, contextIsolation: true, sandbox: true },
  })
  cuaSo.once("ready-to-show", () => {
    if (!chayNgam || phien) cuaSo?.show()
  })
  // máy tắt / đăng xuất: không giữ cửa sổ lại (trong giờ học phiên đã lưu, mở máy sẽ khoá tiếp)
  cuaSo.on("session-end", () => { dangThoat = true })
  cuaSo.on("close", (e) => {
    if (phien && !phien.phien.khongKhoa && !dangThoat) return e.preventDefault()
    if (dangThoat) return
    // đóng cửa sổ = thu xuống khay, app vẫn chạy ngầm để nhắc lịch
    e.preventDefault()
    cuaSo?.hide()
    if (process.platform === "darwin") app.dock?.hide()
  })
  cuaSo.on("closed", () => {
    cuaSo = null
    // đang thoát dở: thoát hẳn, không để app chạy tiếp mà không còn cửa sổ
    if (dangThoat) app.quit()
  })
  chanPhimTat(cuaSo.webContents)
  taiGiaoDien(cuaSo)
}

/** Thanh nhỏ luôn nổi khi em đang làm bài trong IDE: bấm để quay lại lớp. */
function taoThanh() {
  thanh = new BrowserWindow({
    width: 380, height: 56, frame: false, resizable: false, movable: true, skipTaskbar: true, alwaysOnTop: true,
    show: false, focusable: true, backgroundColor: "#240844",
    webPreferences: { preload: join(__dirname, "../preload/index.js"), contextIsolation: true, sandbox: true },
  })
  thanh.setAlwaysOnTop(true, "screen-saver")
  thanh.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  thanh.on("close", (e) => phien && e.preventDefault())
  thanh.on("closed", () => { thanh = null })
  taiGiaoDien(thanh, "thanh")
}

function dangKhoa() {
  return !!phien && !phien.phien.khongKhoa
}

/** Màn hình lớp học: toàn màn hình, luôn ở trên. */
function veLopHoc() {
  if (!cuaSo) return
  thanh?.hide()
  if (dangKhoa()) {
    cuaSo.setKiosk(true)
    cuaSo.setAlwaysOnTop(true, "screen-saver")
  }
  if (cuaSo.isMinimized()) cuaSo.restore()
  if (process.platform === "darwin") void app.dock?.show()
  cuaSo.show()
  cuaSo.focus()
  if (process.platform === "darwin") app.focus({ steal: true })
}

/** Làm bài trong IDE: CDC lùi xuống, thanh nổi để quay lại. Bộ khoá vẫn chỉ cho phép CDC + IDE ở trước. */
function cheDoIde() {
  if (!cuaSo || !dangKhoa()) return
  cuaSo.setAlwaysOnTop(false)
  if (process.platform === "darwin") cuaSo.setKiosk(false) // kiosk macOS chiếm riêng một Space, IDE sẽ bị che
  cuaSo.minimize()
  thanh?.showInactive()
}

function thoatKhoa() {
  thanh?.hide()
  if (!cuaSo) return
  cuaSo.setAlwaysOnTop(false)
  cuaSo.setKiosk(false)
  veLopHoc()
}

/** Mở cửa sổ từ khay / thông báo nhắc lịch. Đang trong buổi thì luôn về màn hình lớp học. */
function moCuaSo(manHinh: ManHinhMo) {
  if (manHinh.ten === "lich_hoc" && !phien) return moLich(manHinh.hoSoId)
  if (!app.isReady()) return
  // lần thoát trước bị huỷ giữa chừng nên cửa sổ đã mất: dựng lại
  if (!cuaSo) {
    dangThoat = false
    taoCuaSo()
    if (!thanh) taoThanh()
  }
  veLopHoc()
  if (!phien) cuaSo?.webContents.send("cdc:mo-man-hinh", manHinh)
}

/** Cửa sổ lịch học riêng, nhỏ gọn. Không mở trong giờ học (máy đang khoá chỉ có màn hình lớp). */
function moLich(hoSoId?: string) {
  if (phien) return veLopHoc()
  const bao = () => cuaSoLich?.webContents.send("cdc:mo-man-hinh", { ten: "lich_hoc", hoSoId })
  if (process.platform === "darwin") void app.dock?.show()
  if (cuaSoLich && !cuaSoLich.isDestroyed()) {
    if (cuaSoLich.isMinimized()) cuaSoLich.restore()
    cuaSoLich.show()
    cuaSoLich.focus()
    bao()
    return
  }
  cuaSoLich = new BrowserWindow({
    width: 440, height: 720, minWidth: 380, minHeight: 560, show: false, backgroundColor: "#F7F4FB",
    title: "Lịch học — Code Dream Class", autoHideMenuBar: true, maximizable: false, fullscreenable: false,
    webPreferences: { preload: join(__dirname, "../preload/index.js"), contextIsolation: true, sandbox: true },
  })
  cuaSoLich.once("ready-to-show", () => cuaSoLich?.show())
  cuaSoLich.webContents.once("did-finish-load", bao)
  cuaSoLich.on("closed", () => {
    cuaSoLich = null
    if (process.platform === "darwin" && !cuaSo?.isVisible()) app.dock?.hide()
  })
  chanPhimTat(cuaSoLich.webContents)
  taiGiaoDien(cuaSoLich, "lich")
}

function gui(tb: ThongBaoPhien) {
  for (const w of [cuaSo, thanh]) w?.webContents.send("cdc:thong-bao", tb)
}

/** Không cho tải lại, mở DevTools, đóng cửa sổ bằng phím khi đang khoá. */
function chanPhimTat(wc: WebContents) {
  wc.on("before-input-event", (e, input) => {
    if (!dangKhoa() && !app.isPackaged) return
    const k = input.key.toLowerCase()
    const mod = input.control || input.meta
    const chan = k === "f11" || k === "f12" || k === "f5" || (input.alt && k === "f4")
      || (mod && ["r", "w", "q", "h", "m", "n", "t", "p", "s", "o"].includes(k))
      || (mod && input.shift && ["i", "j", "c"].includes(k))
    if (chan) e.preventDefault()
  })
  wc.on("devtools-opened", () => {
    if (dangKhoa() || app.isPackaged) wc.closeDevTools()
  })
}

// ---------------------------------------------------------------- Meet / CDOJ trong <webview>

function chinhSachWeb(): string[] {
  const goc = phien?.phien.vaoLop.chinh_sach.web_cho_phep ?? []
  // trang của trung tâm (CDOJ, codedream.edu.vn) luôn được mở
  return [...goc, tenMien(cauHinh.cdojUrl), "codedream.edu.vn", "*.codedream.edu.vn"]
}

function caiDatSession() {
  const ses = session.fromPartition(PARTITION)
  // Meet từ chối user-agent có chữ Electron
  ses.setUserAgent(ses.getUserAgent().replace(/\s(Electron|code-dream-class)\/\S+/gi, ""))
  ses.setPermissionRequestHandler((_wc, quyen, cb, chiTiet) =>
    cb(["media", "fullscreen", "clipboard-sanitized-write", "notifications"].includes(quyen)
       && duocMo(chiTiet.requestingUrl, chinhSachWeb())))
  ses.on("will-download", (e) => e.preventDefault())
}

/** webview đang mở Google Meet (để đọc em đã vào phòng chưa) */
function layMeet(): WebContents | undefined {
  for (const wc of webviews) {
    if (!wc.isDestroyed() && tenMien(wc.getURL()) === "meet.google.com") return wc
  }
  return undefined
}

/** Trang của chính app (file đóng gói hoặc dev server) — cửa sổ app chỉ được ở đây */
function laGiaoDienApp(url: string) {
  if (url.startsWith("file://")) return true
  const dev = !app.isPackaged && process.env.ELECTRON_RENDERER_URL
  return !!dev && url.startsWith(dev)
}

app.on("web-contents-created", (_e, wc) => {
  if (wc.getType() === "webview") return
  // Cửa sổ app có preload mở API window.cdc: không cho điều hướng / mở trang ngoài (kéo thả link, link lạ…)
  // cửa sổ chế độ giáo viên (web QLTT) có bộ lọc riêng trong cheDoGiaoVien.ts
  const laGv = () => laCuaSoGiaoVien(BrowserWindow.fromWebContents(wc))
  wc.on("will-navigate", (e, url) => {
    if (!laGiaoDienApp(url) && !laGv()) e.preventDefault()
  })
  wc.on("will-redirect", (e, url) => {
    if (!laGiaoDienApp(url) && !laGv()) e.preventDefault()
  })
  wc.setWindowOpenHandler(() => ({ action: "deny" }))
})

app.on("web-contents-created", (_e, wc) => {
  if (wc.getType() !== "webview") return
  webviews.add(wc)
  wc.once("destroyed", () => webviews.delete(wc))
  chanPhimTat(wc)
  const kiemTra = (e: { preventDefault: () => void; isMainFrame?: boolean }, url: string) => {
    if (duocMo(url, chinhSachWeb())) return
    e.preventDefault()
    // khung con (quảng cáo / đo lượt xem như *.doubleclick.net do trang tự tải) chỉ chặn, không tính là HS mở trang
    if (e.isMainFrame === false) return
    phien?.baoWebCam(tenMien(url))
  }
  wc.on("will-navigate", kiemTra)
  wc.on("will-redirect", kiemTra)
  wc.setWindowOpenHandler(({ url }) => {
    if (duocMo(url, chinhSachWeb())) void wc.loadURL(url)
    else phien?.baoWebCam(tenMien(url))
    return { action: "deny" }
  })
})

app.on("web-contents-created", (_e, wc) => {
  wc.on("will-attach-webview", (_ev, prefs, params) => {
    delete (prefs as { preload?: string }).preload
    prefs.nodeIntegration = false
    prefs.contextIsolation = true
    params.partition = PARTITION
  })
})

// ---------------------------------------------------------------- hồ sơ

const tomTat = (h: HoSoMay): HoSoTomTat => ({
  id: h.hoSo.id, ho_ten: h.hoSo.ho_ten, ma_hoc_sinh: h.hoSo.ma_hoc_sinh, ghi_nho_den: h.hoSo.ghi_nho_den,
  thu_muc_lam_bai: h.hoSo.thu_muc_lam_bai, la_hoc_sinh_ngoai: !!h.hoSo.la_hoc_sinh_ngoai,
})

// ---- Mỗi máy chỉ MỘT học sinh đăng nhập. Đăng nhập em khác = thay em cũ (server cũng thu hồi token em cũ).

/** Báo server thu hồi token qua hàng đợi gửi bù: mất mạng thì tự gửi lại sau */
function thuHoiToken(token: string) {
  luuTru.ghiHangDoi([...luuTru.docHangDoi(), { duong: "/dang_xuat", body: {}, token }])
  void guiBuHangDoi(api)
}

/** Bỏ dữ liệu của em không còn đăng nhập trên máy: lịch học đã lưu, lời nhắc đã hiện */
function donDuLieuTheoHoSo(giuId?: string) {
  const lich = luuTru.docLich()
  if (Object.keys(lich).some((id) => id !== giuId)) luuTru.ghiLich(giuId && lich[giuId] ? { [giuId]: lich[giuId] } : {})
  const daNhac = luuTru.docDaNhac()
  const conLai = Object.fromEntries(Object.entries(daNhac).filter(([k]) => !!giuId && k.startsWith(`${giuId}:`)))
  if (Object.keys(conLai).length !== Object.keys(daNhac).length) luuTru.ghiDaNhac(conLai)
}

/** Xoá em đang đăng nhập khỏi máy (đăng xuất / trung tâm gỡ máy / hết hạn), báo giao diện về màn đăng nhập */
function xoaHoSoTrenMay(lyDo?: string) {
  luuTru.ghiMay({ ...luuTru.docMay(), hoSo: [] })
  donDuLieuTheoHoSo(undefined)
  cuaSoLich?.close()
  khay.capNhat()
  cuaSo?.webContents.send("cdc:ho-so-doi", lyDo)
}

/** Bản cũ cho lưu nhiều học sinh: chỉ giữ em đang học dở (nếu có) hoặc em đăng nhập gần nhất, thu hồi token các em khác */
function chiGiuMotHoSo() {
  const may = luuTru.docMayGoc()
  const ds = may.hoSo ?? []
  const phienCu = luuTru.docPhien()
  const giu = ds.find((h) => h.hoSo.id === phienCu?.hoSoId) ?? ds[0]
  const bo = ds.filter((h) => h !== giu)
  if (bo.length) {
    luuTru.ghiMay({ ...may, hoSo: giu ? [giu] : [] })
    luuTru.ghiHangDoi([...luuTru.docHangDoi(), ...bo.map((h) => ({ duong: "/dang_xuat", body: {}, token: h.token }))])
  }
  donDuLieuTheoHoSo(giu?.hoSo.id)
}

function timHoSo(id: string) {
  const h = luuTru.docMay().hoSo.find((x) => x.hoSo.id === id)
  if (!h) throw new LoiApi("Không tìm thấy hồ sơ trên máy", 404)
  return h
}

async function boc<T>(fn: () => Promise<T>, hoSoId?: string): Promise<KetQua<T>> {
  try {
    return { ok: true, data: await fn() }
  } catch (e) {
    if (hoSoId && e instanceof LoiApi && e.status === 401 && !phien && luuTru.docHoSo()?.hoSo.id === hoSoId) {
      // máy hết hạn ghi nhớ / trung tâm đã gỡ máy / em đã đăng nhập máy này cho em khác — về màn đăng nhập
      xoaHoSoTrenMay((e as Error).message)
    }
    return { ok: false, loi: (e as Error).message }
  }
}

function heDieuHanh() {
  return process.platform === "win32" ? "windows" : process.platform === "darwin" ? "mac" : "linux"
}

function thuMucGoiY(macDinh: string): string[] {
  const home = app.getPath("home")
  const ds = process.platform === "win32"
    ? [...(existsSync("D:\\") ? ["D:\\CodeDream"] : []), join(home, "CodeDream")]
    : [join(home, "CodeDream")]
  if (process.platform === "win32" && /^[A-Za-z]:\\/.test(macDinh) && existsSync(macDinh.slice(0, 3))) ds.unshift(macDinh)
  return [...new Set(ds)]
}

function batDauPhien(h: HoSoMay, vaoLop: VaoLopResponse, thuMuc: string, khongKhoa: boolean, tiepTuc: boolean,
                     batDauMs = Date.now()) {
  const may = luuTru.docMay()
  phien = new PhienHoc({ hoSoId: h.hoSo.id, vaoLop, thuMucLamBai: thuMuc, khongKhoa, batDauMs }, {
    api, token: h.token, nhipGiay: cauHinh.nhipGiay, cdojUrl: cauHinh.cdojUrl, khoaKhanCap: may.khoaKhanCap,
    mayId: may.mayId,
    pidCuaApp: () => app.getAppMetrics().map((m) => m.pid),
    layMeet,
    guiGiaoDien: gui,
    veLopHoc,
    daKetThuc: () => {
      phien = null
      thoatKhoa()
      khay.capNhat()
      void lich.lamMoi(h.hoSo.id)
    },
  })
  khay.capNhat()
  cuaSoLich?.close()
  if (!khongKhoa) veLopHoc()
  void phien.batDau(tiepTuc)
}

// ---------------------------------------------------------------- IPC

ipcMain.handle("cdc:ds-ho-so", () => luuTru.docMay().hoSo.map(tomTat))

const thongTinMay = () => {
  const may = luuTru.docMay()
  return { may_id: may.mayId ?? null, khoa_may: may.khoaKhanCap ?? null, // chứng minh đúng máy khi gắn thêm hồ sơ
           ten_may: hostname().slice(0, 255), he_dieu_hanh: heDieuHanh(), phien_ban_app: app.getVersion() }
}

ipcMain.handle("cdc:kich-hoat", (_e, maHocSinh: string, ma: string, cach: CachDangNhap = "ma_kich_hoat") => boc(async () => {
  if (phien) throw new Error("Đang trong giờ học")
  // gửi nốt dữ liệu còn tồn của em cũ trước: đăng nhập em khác thì token em cũ bị thu hồi
  await guiBuHangDoi(api)
  const kq = await api.goi<KichHoatResponse>("POST", "/kich_hoat", {
    ma_hoc_sinh: maHocSinh.trim(), [cach]: ma.trim(), ...thongTinMay() })
  return luuHoSoMoi(kq)
}))

ipcMain.handle("cdc:kiem-tra-ma-lop", (_e, maLop: string) => boc(async () =>
  api.goi<MaLopInfo>("POST", "/ma_lop", { ma_lop: maLop.trim() })))

ipcMain.handle("cdc:vao-bang-ma-lop", (_e, maLop: string, tt: ThongTinHocVienNgoai) => boc(async () => {
  if (phien) throw new Error("Đang trong giờ học")
  await guiBuHangDoi(api)
  const sach = (v?: string) => v?.trim() || undefined
  const kq = await api.goi<KichHoatResponse>("POST", "/vao_bang_ma_lop", {
    ma_lop: maLop.trim(), ho_ten: tt.ho_ten.trim(), ngay_sinh: tt.ngay_sinh, da_hoc: tt.da_hoc,
    lop: sach(tt.lop), truong: sach(tt.truong), sdt_ph: sach(tt.sdt_ph), ...thongTinMay() })
  return { hoSo: luuHoSoMoi(kq), xinVao: kq.xin_vao }
}))

ipcMain.handle("cdc:xin-vao-lop", (_e, hoSoId: string, maLop: string) => boc(async () => {
  const h = timHoSo(hoSoId)
  return api.goi<XinVaoLop>("POST", "/xin_vao_lop", { ma_lop: maLop.trim() }, h.token)
}, hoSoId))

ipcMain.handle("cdc:lop-cua-em", (_e, hoSoId: string) => boc(async () => {
  const h = timHoSo(hoSoId)
  return api.goi<LopCuaEm[]>("GET", "/lop_cua_em", undefined, h.token)
}, hoSoId))

function luuHoSoMoi(kq: KichHoatResponse) {
  const may = luuTru.docMay()
  const cu = may.hoSo[0]
  const moi: HoSoMay = { hoSo: kq.ho_so, token: kq.token }
  // chỉ lưu token của lần đăng nhập cuối: em cũ trên máy bị thay (đăng xuất) cùng lịch, lời nhắc của em đó
  luuTru.ghiMay({ ...may, mayId: kq.may_id, khoaKhanCap: kq.khoa_khan_cap, hoSo: [moi] })
  if (cu && cu.hoSo.id !== moi.hoSo.id) {
    thuHoiToken(cu.token) // server thường đã thu hồi (cùng máy); khác máy (mất khoá máy) thì giờ mới thu hồi
    cuaSoLich?.close()
  }
  donDuLieuTheoHoSo(moi.hoSo.id)
  capNhatTuKhoiDong()
  khay.capNhat()
  void lich.lamMoi(moi.hoSo.id)
  return tomTat(moi)
}

// Đăng xuất: thu hồi token trên server, xoá token + lịch + lời nhắc trên máy (giữ mã máy để lần sau đăng nhập lại)
ipcMain.handle("cdc:dang-xuat", (): KetQua => {
  if (phien) return { ok: false, loi: "Đang trong giờ học, chưa đăng xuất được" }
  const h = luuTru.docHoSo()
  if (h) thuHoiToken(h.token)
  xoaHoSoTrenMay()
  return { ok: true }
})

ipcMain.handle("cdc:buoi-hom-nay", (_e, hoSoId: string) => boc(async () => {
  const h = timHoSo(hoSoId)
  return api.goi<BuoiHomNay | null>("GET", "/buoi_hom_nay", undefined, h.token)
}, hoSoId))

ipcMain.handle("cdc:ds-thu-muc", (_e, hoSoId: string) => thuMucGoiY(timHoSo(hoSoId).hoSo.thu_muc_lam_bai))

ipcMain.handle("cdc:vao-lop", (_e, hoSoId: string, buoiHocId: string, thuMuc: string) => boc(async () => {
  const h = timHoSo(hoSoId)
  const vaoLop = await api.goi<VaoLopResponse>("POST", "/vao_lop", { buoi_hoc_id: buoiHocId, khong_khoa: cauHinh.khongKhoa }, h.token)
  mkdirSync(thuMuc, { recursive: true })
  batDauPhien(h, vaoLop, thuMuc, cauHinh.khongKhoa, false)
  return undefined
}, hoSoId))

ipcMain.handle("cdc:phien", () => phien?.trangThai ?? null)

// Chế độ giáo viên: chỉ mở khi máy không trong giờ học (máy HS đang bị khoá thì không cho)
ipcMain.handle("cdc:mo-giao-vien", () => {
  if (phien) return { ok: false, loi: "Máy đang trong giờ học, không mở được chế độ giáo viên" }
  cuaSo?.hide()
  moCheDoGiaoVien(cauHinh.webUrl, () => { if (!dangThoat) cuaSo?.show() })
  return { ok: true }
})

ipcMain.handle("cdc:mo-ide", (_e, ten: string) => boc(async () => {
  if (!phien) throw new Error("Em chưa vào lớp")
  await phien.moIde(ten)
  cheDoIde()
  return undefined
}))

ipcMain.handle("cdc:ket-thuc-som", (_e, ma: string) => boc(async () => {
  if (!phien) return undefined
  const loi = await phien.ketThucSom(ma)
  if (loi) throw new Error(loi)
  return undefined
}))

ipcMain.handle("cdc:da-hieu", (_e, noiDung: string) => phien?.daHieu(noiDung))
ipcMain.handle("cdc:chuyen-tab", (_e, tab: string) => phien?.baoChuyenTab(tab))
ipcMain.handle("cdc:ve-lop", () => veLopHoc())

ipcMain.handle("cdc:lich-hoc", async (_e, hoSoId: string, lamMoi: boolean) => {
  if (lamMoi) await lich.lamMoi(hoSoId)
  return lich.lay(hoSoId)
})

ipcMain.handle("cdc:mo-lich", (_e, hoSoId?: string) => moLich(hoSoId))
ipcMain.handle("cdc:vao-lop-tu-lich", (_e, hoSoId: string) => {
  cuaSoLich?.close()
  moCuaSo({ ten: "vao_lop", hoSoId })
})

ipcMain.handle("cdc:doc-cai-dat", () => luuTru.docCaiDat())
ipcMain.handle("cdc:ghi-cai-dat", (_e, c: Partial<CaiDatMay>) => ghiCaiDat(c))

function ghiCaiDat(c: Partial<CaiDatMay>): CaiDatMay {
  const moi = { ...luuTru.docCaiDat(), ...c }
  luuTru.ghiCaiDat(moi)
  capNhatTuKhoiDong()
  khay.capNhat()
  return moi
}

ipcMain.handle("cdc:lich-su-ph", (_e, hoSoId: string, pin: string) => boc(async () =>
  api.goi<LichSuPhuHuynh>("POST", "/phu_huynh/lich_su", { pin }, timHoSo(hoSoId).token)))

// ---------------------------------------------------------------- chạy ngầm: lịch học + khay hệ thống

function hienNhac(n: LoiNhac) {
  // em đang nhìn màn hình vào lớp thì không cần bật thông báo “lớp đã mở”
  if ((n.loai === "mo_lop" || n.loai === "muon") && cuaSo?.isVisible() && cuaSo.isFocused()) return
  if (!Notification.isSupported()) return
  const tb = new Notification({ title: n.tieuDe, body: n.noiDung, silent: false })
  tb.on("click", () => moCuaSo({ ten: n.loai === "toi_truoc" || n.loai === "sang_nay" ? "lich_hoc" : "vao_lop", hoSoId: n.hoSoId }))
  tb.show()
}

const lich = new LichHocNen({
  api,
  dsHoSo: () => luuTru.docMay().hoSo,
  hetHieuLuc: (hoSoId, lyDo) => {
    if (!phien && luuTru.docHoSo()?.hoSo.id === hoSoId) xoaHoSoTrenMay(lyDo)
  },
  dangHoc: () => !!phien,
  nhacLich: () => luuTru.docCaiDat().nhacLich,
  hienNhac,
  daDoi: () => {
    khay.capNhat()
    for (const w of [cuaSo, cuaSoLich]) if (w && !w.isDestroyed()) w.webContents.send("cdc:lich-doi")
  },
})

const khay = new KhayHeThong({
  lich,
  moCuaSo,
  dangKhoa,
  docCaiDat: () => luuTru.docCaiDat(),
  ghiCaiDat,
  thoat: () => {
    if (dangKhoa()) return
    dangThoat = true
    app.quit()
  },
})

// ---------------------------------------------------------------- khởi động

app.whenReady().then(async () => {
  chiGiuMotHoSo()
  caiDatSession()
  taoCuaSo()
  taoThanh()
  powerMonitor.on("shutdown", () => { dangThoat = true })
  khay.batDau()
  lich.batDau()
  capNhatTuKhoiDong()
  if (chayNgam && process.platform === "darwin") app.dock?.hide()
  const cu = luuTru.docPhien()
  const h = cu && luuTru.docMay().hoSo.find((x) => x.hoSo.id === cu.hoSoId)
  if (cu && h) {
    // app bị tắt / máy khởi động lại giữa buổi: khoá tiếp ngay, không cần mạng
    batDauPhien(h, cu.vaoLop, cu.thuMucLamBai, cu.khongKhoa, true, cu.batDauMs)
  } else {
    luuTru.xoaPhien()
    await khoiPhucHeThong()
  }
  void guiBuHangDoi(api)
  setInterval(() => void guiBuHangDoi(api), 60_000)
})

app.on("before-quit", (e) => {
  if (dangKhoa() && !dangThoat) return e.preventDefault()
  dangThoat = true
})

// macOS: bấm icon trên Dock khi cửa sổ đang ẩn
app.on("activate", () => moCuaSo({ ten: "vao_lop" }))

// cửa sổ chỉ ẩn xuống khay, không đóng hẳn — app tiếp tục chạy ngầm
app.on("window-all-closed", () => undefined)
