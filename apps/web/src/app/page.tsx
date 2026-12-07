export default function HomePage() {
  return (
    <main style={{ maxWidth: 1100, margin: "64px auto", padding: 24 }}>
      <p style={{ color: "#477386", fontWeight: 700, letterSpacing: 2 }}>CAMPAIGN COMMAND</p>
      <h1 style={{ fontSize: 42, marginBottom: 8 }}>Campaign operations, connected.</h1>
      <p style={{ color: "#53636b", maxWidth: 680, lineHeight: 1.7 }}>
        The development workspace is ready for campaign administration, geographic
        intelligence, personnel, finance and accountable field operations.
      </p>
      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 16, marginTop: 36 }}>
        {["Campaigns", "Geographic intelligence", "Personnel", "Finance", "Field operations", "Reports"].map((name) => (
          <article key={name} style={{ background: "white", padding: 22, borderRadius: 12, border: "1px solid #e0e6e8" }}>
            <strong>{name}</strong>
            <p style={{ color: "#687980", fontSize: 14 }}>Module foundation pending implementation</p>
          </article>
        ))}
      </section>
    </main>
  );
}
