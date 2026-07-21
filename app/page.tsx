import { DisclaimerModal } from "@/components/disclaimer-modal";
import { EquityForm } from "@/components/equity-form";

export default function Home() {
  return (
    <main className="app">
      <DisclaimerModal />
      <EquityForm />
    </main>
  );
}
