export class LoiApi extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
  /** Không gọi được server (mất mạng, timeout) — khác với server trả lỗi */
  get matMang() {
    return this.status === 0
  }
}

export class ApiQltt {
  constructor(private readonly baseUrl: string) {}

  async goi<T>(method: "GET" | "POST", duong: string, body?: unknown, token?: string): Promise<T> {
    let res: Response
    try {
      res = await fetch(`${this.baseUrl}/api/cdc/thiet_bi${duong}`, {
        method,
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      })
    } catch {
      throw new LoiApi("Không kết nối được máy chủ. Em kiểm tra mạng nhé.", 0)
    }
    const json = (await res.json().catch(() => ({}))) as { data?: T; detail?: unknown }
    if (!res.ok) {
      const detail = typeof json.detail === "string" ? json.detail : "Máy chủ báo lỗi, em thử lại nhé."
      throw new LoiApi(detail, res.status)
    }
    return json.data as T
  }
}
