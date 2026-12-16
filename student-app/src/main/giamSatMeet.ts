import type { WebContents } from "electron"

export type TrangThaiMeet = "cho" | "trong" | "ngoai"
type DocDuoc = { trangThai: TrangThaiMeet | "khong_ro"; ten?: string }

const CHU_KY_MS = 5_000
/** Cần đọc giống nhau bấy nhiêu lần liên tiếp mới coi là đổi trạng thái (tránh nháy khi Meet đang tải) */
const SO_LAN_ON_DINH = 2

/**
 * Chạy trong trang Meet (main world của webview, chỉ đọc DOM). Meet đổi giao diện thì sửa ở đây.
 * Nhận cả giao diện tiếng Anh và tiếng Việt. Không chắc chắn thì trả "khong_ro" — không báo gì.
 */
const SCRIPT_DOC_MEET = `(() => {
  try {
    const nhan = (el) => ((el.getAttribute("aria-label") || "") + " " + (el.textContent || "")).toLowerCase()
    const nut = Array.from(document.querySelectorAll("button, [role=button]"))
    const coNut = (ds) => nut.some((b) => { const t = nhan(b); return ds.some((k) => t.includes(k)) })
    const chu = (document.body && document.body.innerText || "").toLowerCase()
    const coChu = (ds) => ds.some((k) => chu.includes(k))
    if (document.querySelector('[jsname="CQylAd"]') || coNut(["leave call", "rời khỏi cuộc gọi", "rời cuộc gọi"]))
      return { trangThai: "trong" }
    const laPhong = /^\\/[a-z]{3}-[a-z]{4}-[a-z]{3}/.test(location.pathname) || location.pathname.startsWith("/lookup/")
    if (!laPhong || coChu(["you left the meeting", "bạn đã rời khỏi cuộc họp", "you've been removed", "bạn đã bị xoá",
                           "bạn đã bị xóa", "return to home screen", "quay lại màn hình chính"]))
      return { trangThai: "ngoai" }
    const o = document.querySelector('input[type="text"]')
    if (o || coNut(["ask to join", "join now", "yêu cầu tham gia", "tham gia ngay"])
        || coChu(["asking to join", "đang yêu cầu tham gia", "let you in", "cho bạn vào"]))
      return { trangThai: "cho", ten: o ? o.value : undefined }
    return { trangThai: "khong_ro" }
  } catch (e) {
    return { trangThai: "khong_ro" }
  }
})()`

/**
 * Meet cho vào không cần tài khoản ("Continue as guest"), nhưng màn đầu để chung nút "Sign in with Google" — đăng nhập
 * Google trong app nhúng bị Google chặn, em bấm nhầm là kẹt. App tự đi hết: chọn "khách" -> điền đúng tên chuẩn
 * -> tắt mic -> bấm "Join now" / "Ask to join". Meet bỏ qua button.click() và gán value bằng JS, nên script này chỉ ĐỌC
 * màn hình rồi trả toạ độ; main process bấm/gõ bằng sendInputEvent / insertText (sự kiện thật).
 */
export const scriptBuocVaoMeet = (ten: string) => `(() => {
  try {
    const hien = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.disabled
      && el.getAttribute("aria-disabled") !== "true" }
    const tam = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) } }
    const nhan = (el) => ((el.getAttribute("aria-label") || "") + " " + (el.textContent || "")).toLowerCase()
    const nut = Array.from(document.querySelectorAll("button, [role=button]")).filter(hien)
    const tim = (re) => nut.find((b) => re.test(nhan(b)))
    if (document.querySelector('[jsname="CQylAd"]') || tim(/leave call|rời khỏi cuộc gọi|rời cuộc gọi/)) return { buoc: "trong" }
    // Meet từ chối khách (vd phòng chưa có ai của tổ chức): tải lại phòng để thử lại, không để em kẹt ở màn này
    const chu = (document.body && document.body.innerText || "").toLowerCase()
    if (/you can't join this video call|you can’t join this video call|bạn không thể tham gia cuộc gọi video này/.test(chu))
      return { buoc: "thu_lai" }
    // hộp quảng cáo (hiệu ứng nền…) che nút -> đóng trước
    const deSau = tim(/^\\s*(not now|để sau|lúc khác)\\s*$/)
    if (deSau) return { buoc: "dong_hop", ...tam(deSau) }
    const khach = tim(/continue as guest|tiếp tục với tư cách khách|tham gia với tư cách khách|join as a guest/)
    if (khach) return { buoc: "khach", ...tam(khach) }
    const o = Array.from(document.querySelectorAll('input[type="text"]')).filter(hien).find((i) =>
      /name|tên/i.test((i.getAttribute("aria-label") || "") + " " + (i.getAttribute("placeholder") || "")))
    if (o && o.value.trim() !== ${JSON.stringify(ten)}) {
      o.focus(); o.select()
      return { buoc: "ten", ...tam(o) }
    }
    const vao = tim(/join now|ask to join|tham gia ngay|yêu cầu tham gia/)
    if (vao) {
      // vào phòng với mic tắt (cả lớp vào cùng lúc sẽ rất ồn), camera giữ nguyên; em tự bật mic khi cần
      const mic = tim(/turn off microphone|tắt micrô|tắt micro/)
      if (mic) return { buoc: "tat_mic", ...tam(mic) }
      return { buoc: "vao", ...tam(vao) }
    }
  } catch (e) {}
  return { buoc: "" }
})()`

type BuocVaoMeet = { buoc: "" | "trong" | "thu_lai" | "dong_hop" | "khach" | "ten" | "tat_mic" | "vao"; x?: number; y?: number }

function bamThat(wc: WebContents, x: number, y: number) {
  wc.sendInputEvent({ type: "mouseMove", x, y })
  wc.sendInputEvent({ type: "mouseDown", x, y, button: "left", clickCount: 1 })
  wc.sendInputEvent({ type: "mouseUp", x, y, button: "left", clickCount: 1 })
}

/** Sau mỗi thao tác chờ Meet chuyển màn (bấm "khách" mất ~10 giây mới hiện ô tên) rồi mới thao tác tiếp */
const CHO_SAU: Record<string, number> = { thu_lai: 30_000, dong_hop: 1_500, khach: 15_000, ten: 1_500, tat_mic: 1_500, vao: 20_000 }

export interface BaoMeet {
  (loai: "vao_meet" | "cho_meet" | "roi_meet" | "sai_ten_meet", noiDung: string, duLieu?: Record<string, string>): void
}

/**
 * Đọc trạng thái Google Meet của em (phòng chờ / đã vào / đã rời) và tên em gõ ở phòng chờ.
 * Chỉ báo khi trạng thái đổi; “rời” chỉ báo sau khi đã từng vào.
 */
export class GiamSatMeet {
  private hen?: NodeJS.Timeout
  private daBao?: TrangThaiMeet
  private ungVien?: TrangThaiMeet
  private soLan = 0
  private tenDaGo = ""

  constructor(private readonly layMeet: () => WebContents | undefined, private readonly maMeet: string,
              private readonly bao: BaoMeet, private readonly tenTrenMeet?: string) {}

  batDau() {
    this.hen = setInterval(() => void this.doc(), CHU_KY_MS)
    // màn khách của Meet hiện sau vài giây: kiểm tra dày hơn nhịp đọc trạng thái
    this.henKhach = setInterval(() => void this.vaoKhach(), 1_500)
  }

  private henKhach?: NodeJS.Timeout
  private nghiDen = 0
  private thuLaiLuc = 0
  private dangLam = false

  /** Tự đưa em vào Meet: chọn khách -> điền tên chuẩn -> tắt mic -> bấm tham gia (mỗi lần gọi làm tối đa một bước) */
  private async vaoKhach() {
    const wc = this.layMeet()
    if (!this.tenTrenMeet || !wc || wc.isDestroyed() || wc.isLoading() || this.dangLam || Date.now() < this.nghiDen) return
    this.dangLam = true
    try {
      const b = (await wc.executeJavaScript(scriptBuocVaoMeet(this.tenTrenMeet), false)) as BuocVaoMeet
      if (b?.buoc === "thu_lai") {
        // chờ một nhịp rồi mới tải lại (tránh tải liên tục khi phòng vẫn chưa cho khách vào)
        if (this.thuLaiLuc === 0) this.thuLaiLuc = Date.now() + CHO_SAU.thu_lai
        else if (Date.now() >= this.thuLaiLuc) {
          this.thuLaiLuc = 0
          void wc.loadURL(wc.getURL()).catch(() => undefined)
          this.nghiDen = Date.now() + 10_000
        }
        return
      }
      this.thuLaiLuc = 0
      if (!b?.buoc || b.buoc === "trong" || b.x === undefined || b.y === undefined) return
      bamThat(wc, b.x, b.y)
      if (b.buoc === "ten") {
        // ô đã được focus + chọn hết chữ: gõ đè bằng tên chuẩn (em gõ sai/sửa tên thì app sửa lại)
        await wc.executeJavaScript(`(() => { const o = document.activeElement; if (o && o.select) o.select() })()`, false)
        wc.insertText(this.tenTrenMeet)
      }
      this.nghiDen = Date.now() + CHO_SAU[b.buoc]
    } catch {
      // Meet đang tải lại / webview vừa đóng: lần sau thử tiếp
    } finally {
      this.dangLam = false
    }
  }

  dung() {
    if (this.hen) clearInterval(this.hen)
    if (this.henKhach) clearInterval(this.henKhach)
  }

  private async doc() {
    const wc = this.layMeet()
    if (!wc || wc.isDestroyed() || wc.isLoading()) return
    let kq: DocDuoc
    try {
      kq = (await wc.executeJavaScript(SCRIPT_DOC_MEET, false)) as DocDuoc
    } catch {
      return
    }
    if (!kq || kq.trangThai === "khong_ro") return
    if (kq.trangThai === "cho" && kq.ten?.trim()) this.tenDaGo = kq.ten.trim()
    if (kq.trangThai !== this.ungVien) {
      this.ungVien = kq.trangThai
      this.soLan = 0
    }
    this.soLan += 1
    if (this.soLan === SO_LAN_ON_DINH && kq.trangThai !== this.daBao) this.doi(kq.trangThai)
  }

  private doi(moi: TrangThaiMeet) {
    const truoc = this.daBao
    if (moi === "ngoai" && truoc !== "trong") return // chưa từng vào Meet thì “ở ngoài” không có gì để báo
    this.daBao = moi
    if (moi === "trong") {
      const ten = this.tenDaGo
      this.bao("vao_meet", truoc === "ngoai" ? "Vào lại Google Meet" : "Đã vào Google Meet", ten ? { ten } : undefined)
      if (ten && !ten.toUpperCase().includes(this.maMeet.toUpperCase())) {
        this.bao("sai_ten_meet", `Tên trên Meet thiếu mã ${this.maMeet}: “${ten}”`, { ten })
      }
    } else if (moi === "cho") {
      this.bao("cho_meet", truoc === "trong" ? "Bị đưa ra phòng chờ Meet" : "Đang ở phòng chờ Google Meet")
    } else {
      this.bao("roi_meet", "Đã rời Google Meet")
    }
  }
}
