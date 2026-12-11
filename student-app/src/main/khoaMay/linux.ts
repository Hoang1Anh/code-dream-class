import { existsSync, readFileSync, readdirSync, readlinkSync, rmSync, writeFileSync } from "node:fs"
import { basename, join } from "node:path"
import { app } from "electron"
import type { IdeInfo } from "@shared/types"
import { type NenTang, type TienTrinh, chuanHoaTen } from "./chung"
import { chay, giet, moTachRoi } from "./chay"

/** Phím tắt GNOME bị tắt trong giờ học (Alt+Tab, Super, Ctrl+Alt+T, Show desktop...) — lưu giá trị cũ để khôi phục */
const PHIM_GNOME: [string, string, string][] = [
  ...["switch-applications", "switch-applications-backward", "switch-windows", "switch-windows-backward", "switch-group",
    "switch-group-backward", "switch-panels", "cycle-windows", "cycle-group", "panel-main-menu", "panel-run-dialog",
    "show-desktop", "minimize", "close", "toggle-fullscreen", "switch-to-workspace-left", "switch-to-workspace-right",
    "switch-to-workspace-up", "switch-to-workspace-down"].map((k): [string, string, string] => ["org.gnome.desktop.wm.keybindings", k, "[]"]),
  ["org.gnome.mutter", "overlay-key", "''"],
  ["org.gnome.shell.keybindings", "toggle-overview", "[]"],
  ["org.gnome.shell.keybindings", "toggle-application-view", "[]"],
  ["org.gnome.shell.keybindings", "toggle-message-tray", "[]"],
  ["org.gnome.settings-daemon.plugins.media-keys", "terminal", "[]"],
  ["org.gnome.desktop.lockdown", "disable-command-line", "true"],
]
const TRINH_THONG_DICH = /^(python[\d.]*|perl|ruby|node|bash|sh|dash|java)$/

const fileGoc = () => join(app.getPath("userData"), "phim_goc_gnome.json")

/**
 * Linux: tắt phím tắt của desktop (GNOME/Cinnamon qua gsettings), đọc /proc, cửa sổ trước qua xdotool (X11),
 * USB qua lsblk/udisksctl. Wayland không cho app biết cửa sổ trước — các phần khác vẫn chạy.
 */
export class NenTangLinux implements NenTang {
  readonly ten = "linux" as const
  private chaCuaThietBi = new Map<string, string>()

  async khoiDong() {
    if (!existsSync(fileGoc())) {
      const goc: [string, string, string][] = []
      for (const [schema, key] of PHIM_GNOME) {
        const v = (await chay("gsettings", ["get", schema, key])).trim()
        if (v) goc.push([schema, key, v])
      }
      writeFileSync(fileGoc(), JSON.stringify(goc))
    }
    for (const [schema, key, v] of PHIM_GNOME) await chay("gsettings", ["set", schema, key, v])
  }

  async dung() {
    if (!existsSync(fileGoc())) return
    try {
      const goc = JSON.parse(readFileSync(fileGoc(), "utf8")) as [string, string, string][]
      for (const [schema, key, v] of goc) await chay("gsettings", ["set", schema, key, v])
    } finally {
      rmSync(fileGoc(), { force: true })
    }
  }

  async layTienTrinh(): Promise<TienTrinh[]> {
    const ds: TienTrinh[] = []
    for (const ten of readdirSync("/proc")) {
      if (!/^\d+$/.test(ten)) continue
      try {
        const stat = readFileSync(`/proc/${ten}/stat`, "utf8")
        const ppid = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1])
        const comm = readFileSync(`/proc/${ten}/comm`, "utf8").trim()
        let duong: string | undefined
        try {
          duong = readlinkSync(`/proc/${ten}/exe`)
        } catch {
          // tiến trình của user khác
        }
        const tenExe = duong ? basename(duong) : comm
        ds.push({ pid: Number(ten), ppid, ten: chuanHoaTen(TRINH_THONG_DICH.test(tenExe) ? comm : tenExe), duong })
      } catch {
        // tiến trình vừa thoát
      }
    }
    return ds
  }

  async layPidCuaSoTruoc() {
    if (process.env.XDG_SESSION_TYPE === "wayland") return null
    const out = (await chay("xdotool", ["getactivewindow", "getwindowpid"])).trim()
    return out ? Number(out) : null
  }

  async layOUsb() {
    const out = await chay("lsblk", ["-J", "-o", "NAME,RM,MOUNTPOINT,TYPE,PKNAME"])
    if (!out) return []
    type Blk = { name: string; rm: boolean | string; mountpoint: string | null; pkname?: string; children?: Blk[] }
    const ds: string[] = []
    const duyet = (b: Blk, rmCha: boolean) => {
      const rm = rmCha || b.rm === true || b.rm === "1"
      if (rm && b.mountpoint) {
        ds.push(`/dev/${b.name}`)
        if (b.pkname) this.chaCuaThietBi.set(`/dev/${b.name}`, `/dev/${b.pkname}`)
      }
      for (const c of b.children ?? []) duyet(c, rm)
    }
    for (const b of (JSON.parse(out).blockdevices ?? []) as Blk[]) duyet(b, false)
    return ds
  }

  async thaoUsb(o: string) {
    await chay("udisksctl", ["unmount", "-b", o, "--no-user-interaction"], 15000)
    await chay("udisksctl", ["power-off", "-b", this.chaCuaThietBi.get(o) ?? o, "--no-user-interaction"], 15000)
  }

  async dongTienTrinh(pid: number) {
    giet(pid)
  }

  async dongKhiVao(ten: string[]) {
    const ds = new Set(ten.map(chuanHoaTen))
    if (ds.has("explorer")) for (const t of ["nautilus", "dolphin", "thunar", "nemo", "pcmanfm"]) ds.add(t)
    if (ds.has("notepad")) for (const t of ["gedit", "gnome-text-editor", "mousepad", "kate"]) ds.add(t)
    for (const t of await this.layTienTrinh()) if (ds.has(t.ten)) giet(t.pid)
  }

  async moIde(ide: IdeInfo, thuMuc: string) {
    const lenh = ide.duong_dan_linux
    if (!lenh) throw new Error(`Chưa cấu hình ${ide.ten} cho Linux`)
    moTachRoi(lenh, [], thuMuc)
  }

  pidPhu() {
    return []
  }
}
