import { type FSWatcher, existsSync, watch } from "node:fs"
import { join, relative, resolve } from "node:path"
import { app } from "electron"

const DUOI_BAI = /\.(c|cc|cpp|cxx|h|hpp|py|java|pas|js)$/i

/** Phát hiện em lưu bài ra ngoài thư mục làm bài (Desktop, Documents, Downloads). */
export class GiamSatThuMuc {
  private ds: FSWatcher[] = []

  constructor(private readonly thuMucLamBai: string, private readonly onNgoaiThuMuc: (duong: string) => void) {}

  batDau() {
    const goc = resolve(this.thuMucLamBai).toLowerCase()
    for (const ten of ["desktop", "documents", "downloads"] as const) {
      let dir: string
      try {
        dir = app.getPath(ten)
      } catch {
        continue
      }
      if (!existsSync(dir)) continue
      try {
        this.ds.push(watch(dir, { recursive: true }, (_e, file) => {
          if (!file || !DUOI_BAI.test(file)) return
          const day = resolve(join(dir, file.toString()))
          if (day.toLowerCase().startsWith(goc)) return
          this.onNgoaiThuMuc(relative(app.getPath("home"), day))
        }))
      } catch {
        // hệ thống không hỗ trợ theo dõi đệ quy thư mục này
      }
    }
  }

  dung() {
    for (const w of this.ds) w.close()
    this.ds = []
  }
}
