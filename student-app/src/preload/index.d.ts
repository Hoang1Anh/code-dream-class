import type { CdcApi } from "@shared/types"

declare global {
  interface Window {
    cdc: CdcApi
  }
}
