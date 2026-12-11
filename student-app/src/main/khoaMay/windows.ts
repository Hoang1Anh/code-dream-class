import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { createInterface } from "node:readline"
import { app } from "electron"
import type { IdeInfo } from "@shared/types"
import { type NenTang, type TienTrinh, chuanHoaTen } from "./chung"
import { chay, moTachRoi } from "./chay"

const duongAgent = () =>
  app.isPackaged ? join(process.resourcesPath, "windows", "CdcAgent.exe") : join(app.getAppPath(), "resources", "windows", "CdcAgent.exe")

/** Windows: dùng CdcAgent.exe (native/windows/CdcAgent) để hook bàn phím, ẩn taskbar, liệt kê tiến trình + USB. */
export class NenTangWindows implements NenTang {
  readonly ten = "windows" as const
  private agent?: ChildProcessWithoutNullStreams
  private ps: TienTrinh[] = []
  private fg: number | null = null
  private usb: string[] = []

  async khoiDong() {
    const exe = duongAgent()
    if (!existsSync(exe)) throw new Error(`Thiếu ${exe} — chạy "npm run build:agent-win" trên Windows`)
    this.batAgent(exe)
  }

  private batAgent(exe: string) {
    const agent = spawn(exe, ["run"], { windowsHide: true })
    this.agent = agent
    createInterface({ input: agent.stdout }).on("line", (dong) => {
      try {
        const m = JSON.parse(dong)
        if (m.t === "ps") {
          this.ps = (m.ds as [number, number, string, string][]).map(([pid, ppid, ten, duong]) => ({
            pid, ppid, ten: chuanHoaTen(ten), duong: duong || undefined,
          }))
        } else if (m.t === "fg") this.fg = m.pid || null
        else if (m.t === "usb") this.usb = m.ds
      } catch {
        // dòng không phải JSON
      }
    })
    // agent bị tắt giữa buổi (vd qua Ctrl+Alt+Del) -> bật lại ngay
    agent.on("exit", () => {
      if (this.agent === agent) setTimeout(() => this.agent === agent && this.batAgent(exe), 500)
    })
  }

  async dung() {
    const agent = this.agent
    this.agent = undefined
    if (agent && agent.exitCode === null) {
      agent.stdin.write("quit\n")
      await new Promise((r) => setTimeout(r, 800))
      if (agent.exitCode === null) agent.kill()
    }
    if (existsSync(duongAgent())) await chay(duongAgent(), ["restore"])
  }

  async layTienTrinh() {
    return this.ps
  }

  async layPidCuaSoTruoc() {
    return this.fg
  }

  async layOUsb() {
    return this.usb
  }

  async thaoUsb(o: string) {
    this.agent?.stdin.write(`eject ${o}\n`)
  }

  async dongTienTrinh(pid: number) {
    await chay("taskkill", ["/PID", String(pid), "/T", "/F"])
  }

  async dongKhiVao(ten: string[]) {
    const ds = ten.map(chuanHoaTen)
    for (const t of ds) {
      if (t === "explorer") continue
      await chay("taskkill", ["/IM", `${t}.exe`, "/T", "/F"])
    }
    if (ds.includes("explorer")) {
      // chỉ đóng các cửa sổ File Explorer; giữ explorer.exe (taskbar, desktop)
      await chay("powershell", ["-NoProfile", "-NonInteractive", "-Command",
        "(New-Object -ComObject Shell.Application).Windows() | ForEach-Object { try { $_.Quit() } catch {} }"], 10000)
    }
  }

  async moIde(ide: IdeInfo, thuMuc: string) {
    if (!ide.duong_dan || !existsSync(ide.duong_dan)) throw new Error(`Máy chưa cài ${ide.ten}`)
    moTachRoi(ide.duong_dan, [], thuMuc)
  }

  pidPhu() {
    return this.agent?.pid ? [this.agent.pid] : []
  }
}
