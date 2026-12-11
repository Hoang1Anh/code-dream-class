import { execFile, spawn } from "node:child_process"

/** Chạy lệnh hệ thống, trả stdout ("" nếu lỗi/không có lệnh). */
export function chay(lenh: string, args: string[], timeoutMs = 5000): Promise<string> {
  return new Promise((resolve) => {
    execFile(lenh, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) =>
      resolve(err ? "" : stdout.toString()))
  })
}

/** Mở chương trình tách khỏi app (IDE), thư mục làm việc là thư mục làm bài. */
export function moTachRoi(lenh: string, args: string[], cwd: string) {
  const p = spawn(lenh, args, { cwd, detached: true, stdio: "ignore", windowsHide: false })
  p.on("error", () => undefined)
  p.unref()
}

export function giet(pid: number) {
  try {
    process.kill(pid, "SIGKILL")
  } catch {
    // tiến trình đã thoát hoặc không đủ quyền
  }
}
