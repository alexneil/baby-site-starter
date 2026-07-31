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
  await page.getByLabel("guestbook").uncheck();
  await page.getByRole("button", { name: "Save settings" }).click();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Leave a note/ })).toHaveCount(0);
});
