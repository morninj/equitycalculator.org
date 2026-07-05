import { AgreementGate } from "@/components/agreement-gate";
import { Calculator } from "@/components/calculator";

export default function Home() {
  return (
    <main className="wrap">
      <AgreementGate />
      <header style={{ marginBottom: "var(--sp-xl)" }}>
        <h1 style={{ fontSize: 28 }}>What your equity could be worth</h1>
        <p className="muted" style={{ marginTop: "var(--sp-sm)", maxWidth: 560 }}>
          An honest, pre-tax estimate of your startup stock options across exit scenarios —
          with dilution and liquidation preferences accounted for. No login, no tracking.
        </p>
      </header>
      <Calculator />
    </main>
  );
}
