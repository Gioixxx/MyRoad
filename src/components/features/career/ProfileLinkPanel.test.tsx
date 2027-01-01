import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProfileLinkPanel } from "./ProfileLinkPanel";

const { requestProfileCode, redeemProfileCode } = vi.hoisted(() => ({
  requestProfileCode: vi.fn(),
  redeemProfileCode: vi.fn(),
}));
vi.mock("@/lib/leaderboard/client", () => ({ requestProfileCode, redeemProfileCode }));

describe("ProfileLinkPanel", () => {
  beforeEach(() => vi.resetAllMocks());

  it.each([
    ["wait", /aspetta un minuto/i],
    ["limit", /riprova domani/i],
    ["network", /controlla la connessione/i],
  ])("dovrebbe spiegare l'errore di invio %s", async (error, text) => {
    requestProfileCode.mockResolvedValue({ ok: false, error });
    render(<ProfileLinkPanel nickname="Nick" deviceId="device" onLinked={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "gioco@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: /inviami il codice/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
  });

  it("dovrebbe restare aperto se il codice è sbagliato", async () => {
    const onLinked = vi.fn();
    redeemProfileCode.mockResolvedValue({ ok: false, error: "code-invalid" });
    render(<ProfileLinkPanel nickname="Nick" deviceId="device" onLinked={onLinked} />);
    fireEvent.click(screen.getByRole("button", { name: /ho già il codice/i }));
    fireEvent.change(screen.getByLabelText(/codice ricevuto/i), { target: { value: "AAAA" } });
    fireEvent.click(screen.getByRole("button", { name: /^collega$/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/codice non valido/i);
    expect(onLinked).not.toHaveBeenCalled();
  });
});
