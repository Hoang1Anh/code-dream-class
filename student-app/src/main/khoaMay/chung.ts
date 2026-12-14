import { basename } from "node:path"
import type { ChinhSachMay, IdeInfo } from "@shared/types"

export interface TienTrinh {
  pid: number
  ppid: number
  /** tên đã chuẩn hoá: chữ thường, bỏ đường dẫn, bỏ .exe/.app */
  ten: string
  duong?: string
}

export type ViPham =
  | { loai: "mo_app_cam"; tenApp: string; /** app đã mở nó (vd cmd do một chương trình khác chạy ngầm) */ cha?: string }
  | { loai: "usb"; o: string }
  | { loai: "can_thiep"; noiDung: string }

export interface TuyChonKhoa {
  chinhSach: ChinhSachMay
  thuMucLamBai: string
  /** pid thuộc app CDC (main, renderer, GPU...) — không bao giờ đóng */
  pidCuaApp: () => number[]
  onViPham: (v: ViPham) => void
  /** cửa sổ trước không được phép -> đưa CDC lên trước */
  onPhaiVeLop: () => void
  /**
   * Vào lớp: app bị chặn đang mở sẵn chỉ bị tắt, chưa tính vi phạm (tắt hết rồi mới bắt đầu giám sát).
   * Mở lại app giữa giờ (app bị tắt rồi tự mở lại) thì không dùng: lần quét đầu vẫn tính như bình thường.
   */
  tatImLangLanDau?: boolean
}

/** Mỗi hệ điều hành cài đặt phần “tay chân”; chính sách dùng chung ở BoKhoaMay. */
export interface NenTang {
  readonly ten: "windows" | "mac" | "linux"
  khoiDong(): Promise<void>
  dung(): Promise<void>
  layTienTrinh(): Promise<TienTrinh[]>
  /** pid sở hữu cửa sổ đang ở trước; null nếu không xác định được */
  layPidCuaSoTruoc(): Promise<number | null>
  layOUsb(): Promise<string[]>
  thaoUsb(o: string): Promise<void>
  dongTienTrinh(pid: number): Promise<void>
  /** Đóng một lần khi vào lớp: app theo tên tiến trình (đã chuẩn hoá); "explorer" = đóng cửa sổ thư mục, không tắt shell */
  dongKhiVao(ten: string[]): Promise<void>
  moIde(ide: IdeInfo, thuMuc: string): Promise<void>
  /** pid phụ của chính bộ khoá (vd agent PowerShell) */
  pidPhu(): number[]
}

export const chuanHoaTen = (ten: string) =>
  basename(ten.trim().replace(/\\/g, "/")).toLowerCase().replace(/\.(exe|app)$/, "")

/** Cùng một app có tên tiến trình khác nhau trên từng hệ điều hành */
const BI_DANH: Record<string, string[]> = {
  chrome: ["google chrome", "google-chrome", "chromium", "chromium-browser", "chrome"],
  msedge: ["microsoft edge", "microsoft-edge", "msedge"],
  firefox: ["firefox", "firefox-bin", "firefox-esr"],
  brave: ["brave browser", "brave-browser", "brave"],
  opera: ["opera", "opera gx"],
  browser: ["browser", "coc coc", "coccoc"],
  telegram: ["telegram", "telegram desktop", "telegram-desktop"],
  zalo: ["zalo"],
  discord: ["discord"],
  messenger: ["messenger"],
  teamviewer: ["teamviewer"],
  anydesk: ["anydesk"],
  ultraviewer_desktop: ["ultraviewer_desktop", "ultraviewer"],
  chatgpt: ["chatgpt"],
}

const TEN_DEP: Record<string, string> = {
  zalo: "Zalo", chrome: "Chrome", "google chrome": "Chrome", "google-chrome": "Chrome", chromium: "Chromium",
  msedge: "Edge", "microsoft edge": "Edge", firefox: "Firefox", telegram: "Telegram", "telegram desktop": "Telegram",
  discord: "Discord", messenger: "Messenger", teamviewer: "TeamViewer", anydesk: "AnyDesk", chatgpt: "ChatGPT",
  safari: "Safari", taskmgr: "Task Manager", "activity monitor": "Activity Monitor", terminal: "Terminal",
  cmd: "Command Prompt", powershell: "PowerShell", "gnome-system-monitor": "System Monitor",
}
export const tenDep = (ten: string) => TEN_DEP[ten] ?? ten

/** App hệ thống luôn bị chặn trong giờ học để không tắt được CDC */
const CONG_CU_HE_THONG: Record<NenTang["ten"], string[]> = {
  windows: ["taskmgr", "processhacker", "systeminformer", "procexp", "procexp64", "regedit", "cmd", "powershell", "pwsh",
            "windowsterminal", "resmon", "mmc"],
  mac: ["activity monitor", "terminal", "iterm2", "script editor", "safari"],
  linux: ["gnome-system-monitor", "plasma-systemmonitor", "ksysguard", "htop", "gnome-terminal-server", "gnome-terminal",
          "konsole", "xterm", "xfce4-terminal", "tilix", "terminator", "kitty", "alacritty", "lxterminal", "mate-terminal"],
}

/** Tiến trình được phép đứng trước (ngoài CDC và IDE): trình chạy chương trình của IDE, hộp thoại hệ thống */
const DUOC_PHEP_TRUOC: Record<NenTang["ten"], string[]> = {
  windows: ["cb_console_runner", "consolepauser", "conhost", "openconsole", "python", "pythonw", "gdb"],
  mac: ["python3", "python", "loginwindow", "universalaccessauthwarn", "coreservicesuiagent", "securityagent"],
  linux: ["python3", "python", "gdb"],
}

export function tapChan(chinhSach: ChinhSachMay, nenTang: NenTang["ten"]): Set<string> {
  const tap = new Set<string>()
  for (const app of chinhSach.app_chan) {
    const ten = chuanHoaTen(app)
    tap.add(ten)
    for (const bd of BI_DANH[ten] ?? []) tap.add(bd)
  }
  for (const ten of CONG_CU_HE_THONG[nenTang]) tap.add(ten)
  return tap
}

export const tapIde = (ide: IdeInfo[]) => new Set(ide.map((i) => chuanHoaTen(i.exe)))

export function laConChau(pid: number, goc: Set<number>, chaCua: Map<number, number>): boolean {
  let p: number | undefined = pid
  for (let i = 0; i < 64 && p; i++) {
    if (goc.has(p)) return true
    p = chaCua.get(p)
  }
  return false
}

/**
 * Cửa sổ dòng lệnh mà chương trình khác chạy ngầm (cập nhật phần mềm, trình gõ, driver…) chứ không phải HS mở:
 * vẫn đóng để không ai dùng nó tắt CDC, nhưng không tính vi phạm. HS tự mở thì cha là explorer hoặc nó nằm ở trước.
 */
export const DONG_LENH_NGAM: Record<NenTang["ten"], Set<string>> = {
  windows: new Set(["cmd", "powershell", "pwsh", "conhost"]),
  mac: new Set(),
  linux: new Set(),
}
export const CHA_DO_HS_MO: Record<NenTang["ten"], Set<string>> = {
  windows: new Set(["explorer", "windowsterminal", "openconsole"]),
  mac: new Set(),
  linux: new Set(),
}

export const tapDuocPhepTruoc = (nenTang: NenTang["ten"]) => new Set(DUOC_PHEP_TRUOC[nenTang])
