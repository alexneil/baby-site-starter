import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Reset demo" }).click();
});

test("fictional home and navigation render", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Baby Summit" })).toBeVisible();
  await page.getByRole("link", { name: "Registry" }).click();
  await expect(page.getByRole("heading", { name: "A simple, universal registry" })).toBeVisible();
});

test("a visitor can reserve and privately manage a gift", async ({ page }) => {
  await page.goto("/registry");
  const card = page.getByRole("article").filter({ hasText: "All-season baby carrier" });
  await card.getByRole("button", { name: "Reserve" }).click();
  await page.getByLabel("Your name").fill("Portfolio visitor");
  await page.getByRole("button", { name: "Reserve this gift" }).click();
  await expect(page.getByRole("heading", { name: "It’s reserved for you." })).toBeVisible();
  await page.getByRole("button", { name: "Release it" }).click();
  await expect(card.getByRole("button", { name: "Reserve" })).toBeVisible();
});

test("a visitor can submit an RSVP locally", async ({ page }) => {
  await page.goto("/shower");
  await page.getByLabel("Your name").fill("Portfolio visitor");
  await page.getByLabel("Email").fill("visitor@example.com");
  await page.getByRole("button", { name: "Send RSVP" }).click();
  await expect(page.getByRole("heading", { name: "You’re on the list." })).toBeVisible();
});

test("admin feature switches persist in the demo", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByLabel("guestbook").uncheck();
  await page.getByRole("button", { name: "Save settings" }).click();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Leave a note/ })).toHaveCount(0);
});

test("guests can search, sort, and switch the registry layout", async ({ page }) => {
  await page.goto("/registry");
  await page.getByPlaceholder("Search gifts").fill("merino");
  await expect(page.getByRole("heading", { name: "Merino sleep sack" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "All-season baby carrier" })).toHaveCount(0);
  await page.getByPlaceholder("Search gifts").fill("");
  await page.getByRole("button", { name: "List" }).click();
  await expect(page.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.getByRole("button", { name: "List" })).toHaveAttribute("aria-pressed", "true");
});

test("a returning guest is not asked for their name twice", async ({ page }) => {
  await page.goto("/registry");
  const carrier = page.getByRole("article").filter({ hasText: "All-season baby carrier" });
  await carrier.getByRole("button", { name: "Reserve" }).click();
  await page.getByLabel("Your name").fill("Portfolio visitor");
  await page.getByRole("button", { name: "Reserve this gift" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "View shipping address" }).click();
  await expect(page.getByText("Asking as")).toContainText("Portfolio visitor");
  await page.goto("/shower");
  await expect(page.getByLabel("Your name")).toHaveValue("Portfolio visitor");
});

test("admins can edit gifts and track thank-yous", async ({ page }) => {
  await page.goto("/admin");
  await page.getByRole("button", { name: "Add gift" }).click();
  await page.getByLabel("Gift name").fill("Wool play mat");
  await page.getByLabel("Store").fill("Any store");
  await page.getByRole("button", { name: "Save gift" }).click();
  await expect(page.getByText("Wool play mat")).toBeVisible();

  await page.getByRole("button", { name: "Thank-yous" }).click();
  await expect(page.getByText("1 of 1 still to thank")).toBeVisible();
  await page.getByLabel("Thanked").check();
  await expect(page.getByText("0 of 1 still to thank")).toBeVisible();

  await page.getByRole("button", { name: "Reservations" }).click();
  await page.getByRole("button", { name: "Mark bought" }).click();
  await expect(page.getByText("No open reservations.")).toBeVisible();

  await page.goto("/registry");
  await expect(page.getByRole("heading", { name: "Wool play mat" })).toBeVisible();
});
