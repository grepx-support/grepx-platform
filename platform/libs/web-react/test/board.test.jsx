/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Board: cards in their columns with counts; the "Move to" menu offers only allowed columns and runs onMove.
import { createElement } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Board } from "../src/board/Board.jsx";

const COLS = [{ id: "draft", label: "Draft" }, { id: "sent", label: "Sent" }, { id: "joined", label: "Joined" }];
const ITEMS = [{ id: "a", name: "Asha", state: "draft" }, { id: "b", name: "Ravi", state: "sent" }];

describe("Board", () => {
  it("lays cards out by column and moves one through its menu, only where allowed", async () => {
    const onMove = vi.fn(async () => {});
    render(createElement(Board, { columns: COLS, items: ITEMS, itemKey: (x) => x.id, columnOf: (x) => x.state, card: (x) => x.name,
      canMove: (x, to) => !(x.state === "draft" && to === "joined"), onMove }));
    expect(screen.getByRole("region", { name: "Draft" }).textContent).toContain("Asha");
    const menus = screen.getAllByLabelText("Move to");
    expect([...menus[0].options].map((o) => o.value)).toEqual(["", "sent"]);              // a draft cannot jump to joined
    fireEvent.change(menus[0], { target: { value: "sent" } });
    await waitFor(() => expect(onMove).toHaveBeenCalledWith(ITEMS[0], "sent"));
    expect(screen.getByRole("region", { name: "Joined" }).textContent).toContain("Nothing here");
  });
});
