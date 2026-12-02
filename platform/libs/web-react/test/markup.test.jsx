/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// Markup (kit HTML -> React) never carries code: no script, no event handlers, no javascript: / data: links, no frames,
// objects, base or meta tags - and ordinary kit markup (links, icons, images) comes through unchanged.
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Markup, unsafeUrl } from "../src/markup.jsx";

describe("Markup", () => {
  it("keeps ordinary kit markup", () => {
    const { container } = render(<Markup of={'<a class="k" href="#/jobs?x=1">Jobs</a><img src="/assets/i.png" alt="i"><span style="color:red">ok</span>'} />);
    expect(container.querySelector("a").getAttribute("href")).toBe("#/jobs?x=1");
    expect(container.querySelector("img").getAttribute("src")).toBe("/assets/i.png");
    expect(container.querySelector("span").style.color).toBe("red");
  });
  it("drops anything that would run code", () => {
    const bad = '<a href="javascript:alert(1)">a</a><a href=" JaVaScRiPt:alert(1)">b</a><img src="x" onerror="alert(1)"><script>alert(1)</script>'
      + '<iframe srcdoc="<script>alert(1)</script>"></iframe><object data="javascript:alert(1)"></object><base href="https://evil.example/">'
      + '<a href="data:text/html,<script>alert(1)</script>">c</a><form action="javascript:alert(1)"><button>d</button></form>';
    const { container } = render(<Markup of={bad} />);
    expect(container.querySelectorAll("script, iframe, object, base")).toHaveLength(0);
    expect(container.querySelector("form").getAttribute("action")).toBeNull();
    for (const a of container.querySelectorAll("a")) expect(a.getAttribute("href")).toBeNull();
    expect(container.querySelector("img").getAttribute("onerror")).toBeNull();
  });
  it("tells unsafe addresses from safe ones", () => {
    expect(unsafeUrl("javascript:x")).toBe(true);
    expect(unsafeUrl("java\tscript:x")).toBe(true);                     // browsers ignore tabs in a scheme - so must we
    expect(unsafeUrl("data:image/png;base64,AAA")).toBe(false);
    expect(unsafeUrl("data:image/svg+xml,<svg onload=alert(1)>")).toBe(true);
    expect(unsafeUrl("https://grepx.sg")).toBe(false);
  });
});
