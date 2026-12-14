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
 * Google trong app nhúng bị Google chặn, em bấm nhầm là kẹt. App tự bấm "khách" và điền sẵn tên đúng (một lần, em sửa
 * được); em chỉ còn bấm "Join now" / "Ask to join". Không bao giờ tự bấm tham gia.
 */
export const scriptVaoKhach = (ten: string) => `(() => {
  try {
    const nut = Array.from(document.querySelectorAll("button, [role=button]"))
    const nhan = (el) => ((el.getAttribute("aria-label") || "") + " " + (el.textContent || "")).toLowerCase()
    if (document.querySelector('[jsname="CQylAd"]') || nut.some((b) => /leave call|rời khỏi cuộc gọi|rời cuộc gọi/.test(nhan(b))))
      return ""
    const khach = nut.find((b) => /continue as guest|tiếp tục với tư cách khách|tham gia với tư cách khách|join as a guest/.test(nhan(b)))
    if (khach) { khach.click(); return "khach" }
    const o = Array.from(document.querySelectorAll('input[type="text"]')).find((i) =>
      /name|tên/i.test((i.getAttribute("aria-label") || "") + " " + (i.getAttribute("placeholder") || "")))
    if (o && !o.value && !o.dataset.cdcDaDien) {
      o.dataset.cdcDaDien = "1"
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(o, ${JSON.stringify(ten)})
      o.dispatchEvent(new Event("input", { bubbles: true }))
      return "dien"
    }
  } catch (e) {}
  return ""
})()`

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

  private async vaoKhach() {
    const wc = this.layMeet()
    if (!this.tenTrenMeet || !wc || wc.isDestroyed() || wc.isLoading()) return
    await wc.executeJavaScript(scriptVaoKhach(this.tenTrenMeet), false).catch(() => undefined)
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
