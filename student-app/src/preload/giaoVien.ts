import { contextBridge, ipcRenderer } from "electron"

/** Cầu nối tối thiểu cho web QLTT chạy trong app (chế độ giáo viên): chỉ báo GV đã rời / quay lại cửa sổ. */
contextBridge.exposeInMainWorld("cdcGiaoVien", {
  onRoiCuaSo: (cb: (roi: boolean) => void) => {
    const fn = (_e: unknown, roi: boolean) => cb(roi)
    ipcRenderer.on("gv:roi-cua-so", fn)
    return () => { ipcRenderer.removeListener("gv:roi-cua-so", fn) }
  },
})
