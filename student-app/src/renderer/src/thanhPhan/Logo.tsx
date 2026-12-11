export function Logo({ sang = false, cao = 28 }: { sang?: boolean; cao?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, height: cao }}>
      <div style={{ width: cao, height: cao, borderRadius: cao / 4, background: "linear-gradient(135deg,#7F26C4,#0665BF 60%,#25D9BC)",
        color: "#fff", fontWeight: 800, fontSize: cao * 0.5, display: "grid", placeItems: "center" }}>{"</>"}</div>
      <span style={{ fontWeight: 800, fontSize: cao * 0.6, color: sang ? "#fff" : "#4A1585", letterSpacing: 0.2 }}>Code Dream</span>
    </div>
  )
}
