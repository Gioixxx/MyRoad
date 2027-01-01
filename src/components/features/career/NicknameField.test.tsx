import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NicknameField, type NicknameState } from "./NicknameField";

const { saveProfileNickname, requestProfileCode, redeemProfileCode } = vi.hoisted(() => ({
  saveProfileNickname: vi.fn(),
  requestProfileCode: vi.fn(),
  redeemProfileCode: vi.fn(),
}));
vi.mock("@/lib/leaderboard/client", () => ({ saveProfileNickname, requestProfileCode, redeemProfileCode }));

const onProfile = vi.fn();

function Harness() {
  const [nickname, setNickname] = useState("");
  const [state, setState] = useState<NicknameState>("idle");
  return (
    <NicknameField
      id="nick"
      label="Nickname"
      placeholder=""
      nickname={nickname}
      onNicknameChange={setNickname}
      deviceId="device"
      state={state}
      onStateChange={setState}
      onProfile={onProfile}
    />
  );
}

function typeNickname(value: string) {
  const input = screen.getByLabelText("Nickname");
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

describe("NicknameField", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    render(<Harness />);
  });

  it("dovrebbe riservare il nickname uscendo dal campo", async () => {
    saveProfileNickname.mockResolvedValue({ ok: true, value: { nickname: "Nick", emailLinked: false } });
    typeNickname("Nick");
    await waitFor(() => expect(screen.getByText(/riservato a te/i)).toBeInTheDocument());
    expect(onProfile).toHaveBeenCalledWith({ nickname: "Nick", emailLinked: false });
  });

  it("non dovrebbe chiamare il server se il formato non è valido", () => {
    typeNickname("a");
    expect(saveProfileNickname).not.toHaveBeenCalled();
  });

  it("dovrebbe ignorare la risposta se nel frattempo si è ripreso a scrivere", async () => {
    let answer: (value: unknown) => void = () => {};
    saveProfileNickname.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    typeNickname("Primo");
    fireEvent.change(screen.getByLabelText("Nickname"), { target: { value: "Secondo" } });
    answer({ ok: true, value: { nickname: "Primo", emailLinked: false } });
    await Promise.resolve();
    expect(onProfile).not.toHaveBeenCalled();
  });

  it("dovrebbe collegare il dispositivo con email e codice se il nickname è già in uso", async () => {
    saveProfileNickname.mockResolvedValue({ ok: false, error: "nickname-taken" });
    requestProfileCode.mockResolvedValue({ ok: true, value: true });
    redeemProfileCode.mockResolvedValue({ ok: true, value: { nickname: "Nick", emailLinked: true } });

    typeNickname("Nick");
    fireEvent.click(await screen.findByRole("button", { name: /è il tuo/i }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "gioco@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: /inviami il codice/i }));
    fireEvent.change(await screen.findByLabelText(/codice ricevuto/i), { target: { value: "AAAA-BBBB-CCCC" } });
    fireEvent.click(screen.getByRole("button", { name: /^collega$/i }));

    await waitFor(() => expect(onProfile).toHaveBeenCalledWith({ nickname: "Nick", emailLinked: true }));
  });
});
