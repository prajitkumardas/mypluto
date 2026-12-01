import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("pluto_intro_seen", "true"));
});

const breakpointExpectations = [
  {
    width: 390,
    values: {
      "--text-display-xl": "2.5rem",
      "--text-h1": "2rem",
      "--leading-h1": "2.5rem",
      "--text-body-md": "1rem",
      "--leading-body-md": "1.5rem"
    }
  },
  {
    width: 768,
    values: {
      "--text-display-xl": "3.75rem",
      "--text-h1": "2.625rem",
      "--leading-h1": "3.125rem",
      "--text-body-md": "1rem",
      "--leading-body-md": "1.625rem"
    }
  },
  {
    width: 1280,
    values: {
      "--text-display-xl": "4.5rem",
      "--text-h1": "3rem",
      "--leading-h1": "3.5rem",
      "--text-body-md": "1rem",
      "--leading-body-md": "1.625rem"
    }
  }
] as const;

for (const expectation of breakpointExpectations) {
  test(`typography tokens match the ${expectation.width}px scale`, async ({ page }) => {
    await page.setViewportSize({ width: expectation.width, height: 900 });
    await page.goto("/design-system/typography", { waitUntil: "domcontentloaded" });

    const values = await page.evaluate((names) => {
      const styles = getComputedStyle(document.documentElement);
      return Object.fromEntries(names.map((name) => [name, styles.getPropertyValue(name).trim()]));
    }, Object.keys(expectation.values));

    expect(values).toEqual(expectation.values);
  });
}

test("semantic typography remains readable at 200% zoom", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/design-system/typography", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => { document.documentElement.style.zoom = "2"; });

  await expect(page.getByRole("heading", { name: "Responsive Typography" })).toBeVisible();
  await expect(page.getByText("Find the right AI tool for anything.")).toBeVisible();
  const widths = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth
  }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport + 1);
});
