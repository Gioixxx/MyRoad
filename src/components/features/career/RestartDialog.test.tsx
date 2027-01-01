import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RestartDialog } from "./RestartDialog";

function setup() {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(<RestartDialog onConfirm={onConfirm} onCancel={onCancel} />);
  return {
    onConfirm,
    onCancel,
    cancel: screen.getByRole("button", { name: /continua a giocare/i }),
    confirm: screen.getByRole("button", { name: /^ricomincia$/i }),
  };
}

describe("RestartDialog", () => {
  it("dovrebbe mettere il focus sulla scelta che non perde la carriera", () => {
    expect(setup().cancel).toHaveFocus();
  });

  it("dovrebbe ricominciare solo se si conferma", () => {
    const { confirm, onConfirm, onCancel } = setup();
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("dovrebbe annullare se si preme Escape", () => {
    const { onConfirm, onCancel } = setup();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("dovrebbe tenere il focus tra i due bottoni se si preme Tab", () => {
    const { cancel, confirm } = setup();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(confirm).toHaveFocus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(cancel).toHaveFocus();
  });
});
