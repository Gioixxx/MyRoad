import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PublishStatusLine } from "./PublishStatusLine";

describe("PublishStatusLine", () => {
  it("dovrebbe annunciare il nuovo record con la posizione", () => {
    render(
      <PublishStatusLine
        status={{ kind: "done", outcome: { careerScore: 940, bestScore: 940, isRecord: true, position: 3 } }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(/940 punti: è il tuo record, sei al n\. 3/i);
  });

  it("dovrebbe ricordare il record quando la carriera vale meno", () => {
    render(
      <PublishStatusLine
        status={{ kind: "done", outcome: { careerScore: 500, bestScore: 940, isRecord: false, position: 3 } }}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(/500 punti\. Il tuo record resta 940/i);
  });

  it("non dovrebbe mostrare nulla prima della pubblicazione", () => {
    render(<PublishStatusLine status={{ kind: "idle" }} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
