import { existsSync, lstatSync, readdirSync } from "node:fs"
import { basename } from "node:path"
import type { IdeInfo } from "@shared/types"
import { type NenTang, type TienTrinh, chuanHoaTen } from "./chung"
import { chay, giet, moTachRoi } from "./chay"

/**
 * macOS: phím hệ thống (Cmd+Tab, Force Quit, Dock, menu) do kiosk mode của Electron khoá
 * (NSApplicationPresentationOptions). Ở đây: liệt kê tiến trình, app đang ở trước (lsappinfo, không cần quyền),
 * ổ USB trong /Volumes.
 */
export class NenTangMac implements NenTang {
  readonly ten = "mac" as const

  async khoiDong() {}

  async dung() {}

  async layTienTrinh(): Promise<TienTrinh[]> {
    const out = await chay("ps", ["-axo", "pid=,ppid=,comm="])
    const ds: TienTrinh[] = []
    for (const dong of out.split("\n")) {
      const m = dong.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/)
      if (!m) continue
      const duong = m[3]
      const goi = duong.match(/([^/]+)\.app\/Contents\/MacOS\//)
      ds.push({ pid: Number(m[1]), ppid: Number(m[2]), ten: chuanHoaTen(goi ? goi[1] : basename(duong)), duong })
    }
    return ds
  }

  async layPidCuaSoTruoc() {
    const asn = (await chay("lsappinfo", ["front"])).trim()
    if (!asn) return null
    const m = (await chay("lsappinfo", ["info", "-only", "pid", asn])).match(/"pid"\s*=\s*(\d+)/)
    return m ? Number(m[1]) : null
  }

  async layOUsb() {
    try {
      return readdirSync("/Volumes")
        .filter((ten) => !ten.startsWith("."))
        .map((ten) => `/Volumes/${ten}`)
        .filter((duong) => !lstatSync(duong).isSymbolicLink()) // ổ khởi động là symlink tới "/"
    } catch {
      return []
    }
  }

  async thaoUsb(o: string) {
    await chay("diskutil", ["eject", o], 15000)
  }

  async dongTienTrinh(pid: number) {
    giet(pid)
  }

  async dongKhiVao(ten: string[]) {
    const ds = new Set(ten.map(chuanHoaTen))
    // tên Windows -> tên app trên mac
    if (ds.has("code")) ds.add("electron").add("visual studio code")
    if (ds.has("foxitpdfreader") || ds.has("foxitreader")) ds.add("foxit pdf reader").add("foxitpdfreader")
    if (ds.has("notepad")) ds.add("textedit")
    if (ds.has("mspaint")) ds.add("preview")
    for (const t of await this.layTienTrinh()) {
      if (t.ten === "electron" && !t.duong?.includes("Visual Studio Code")) continue
      if (ds.has(t.ten)) giet(t.pid)
    }
    if (ds.has("explorer")) await chay("osascript", ["-e", 'tell application "Finder" to close every window'])
  }

  async moIde(ide: IdeInfo, thuMuc: string) {
    const duong = ide.duong_dan_mac
    if (!duong || !existsSync(duong)) throw new Error(`Máy chưa cài ${ide.ten}`)
    if (duong.endsWith(".app")) moTachRoi("open", ["-a", duong], thuMuc)
    else moTachRoi(duong, [], thuMuc)
  }

  pidPhu() {
    return []
  }
}
