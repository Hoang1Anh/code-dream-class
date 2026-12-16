import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./App"
import { CuaSoNoiGv } from "./giaoVien/CuaSoNoiGv"
import { CuaSoLich } from "./manHinh/CuaSoLich"
import { ThanhNoi } from "./manHinh/ThanhNoi"
import "./styles.css"

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    {location.hash === "#thanh" ? <ThanhNoi /> : location.hash === "#lich" ? <CuaSoLich />
      : location.hash.startsWith("#gv-noi") ? <CuaSoNoiGv /> : <App />}
  </StrictMode>,
)
