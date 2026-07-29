import { test, expect } from "@playwright/test";

// ── 1. Homepage loads ──────────────────────────────────────────────────────────
test("homepage loads with heading and navigation links", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("CupCast");
  await expect(page.getByRole("link", { name: /view matches/i })).toBeVisible();
});

// ── 2. Match list loads ────────────────────────────────────────────────────────
test("matches page shows heading and at least one match card", async ({ page }) => {
  await page.goto("/matches");
  await expect(page.getByRole("heading", { name: "Matches" })).toBeVisible();
  await expect(page.getByTestId("match-card").first()).toBeVisible();
});

// ── 3. User opens a match ──────────────────────────────────────────────────────
test("clicking a match card navigates to match detail page", async ({ page }) => {
  await page.goto("/matches");
  await page.getByTestId("match-card").first().click();
  await expect(page).toHaveURL(/\/matches\/\d+/);
});

// ── 4. Model probabilities are visible ────────────────────────────────────────
test("match detail shows model prediction with percentages", async ({ page }) => {
  await page.goto("/matches");
  await page.getByTestId("match-card").first().click();
  await expect(page).toHaveURL(/\/matches\/\d+/);

  const prediction = page.getByTestId("model-prediction");
  await expect(prediction).toBeVisible();
  await expect(prediction).toContainText("%");
});

// ── 5. User submits a prediction ───────────────────────────────────────────────
test("user can submit a match prediction and see success message", async ({ page }) => {
  await page.goto("/matches");
  await page.getByTestId("match-card").first().click();
  await expect(page).toHaveURL(/\/matches\/\d+/);

  // Retry click until React hydration registers it (aria-pressed flips via React state)
  const homeWin = page.getByRole("button", { name: "Home Win" });
  await expect(async () => {
    await homeWin.click();
    await expect(homeWin).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass({ timeout: 30000 });
  await page.getByRole("button", { name: "Submit Prediction" }).click();

  await expect(page.getByRole("status")).toContainText("submitted");
});

// ── 6. Community summary updates after prediction ──────────────────────────────
test("community predictions section updates after a submission", async ({ page }) => {
  await page.goto("/matches");
  // Use the second match card to avoid interference with test 7 (same first match)
  const cards = page.getByTestId("match-card");
  await cards.nth(1).click();
  await expect(page).toHaveURL(/\/matches\/\d+/);

  const awayWin = page.getByRole("button", { name: "Away Win" });
  await expect(async () => {
    await awayWin.click();
    await expect(awayWin).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass({ timeout: 30000 });
  await page.getByRole("button", { name: "Submit Prediction" }).click();
  await expect(page.getByRole("status")).toContainText("submitted");

  const community = page.getByTestId("community-predictions");
  await expect(community).toBeVisible();
  await expect(community).toContainText("prediction");
});

// ── 7. Duplicate prediction is handled ────────────────────────────────────────
test("submitting a second prediction for the same match shows already-submitted message", async ({
  page,
}) => {
  await page.goto("/matches");
  await page.getByTestId("match-card").first().click();
  await expect(page).toHaveURL(/\/matches\/\d+/);

  // First prediction
  const draw = page.getByRole("button", { name: "Draw" });
  await expect(async () => {
    await draw.click();
    await expect(draw).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass({ timeout: 30000 });
  await page.getByRole("button", { name: "Submit Prediction" }).click();
  await expect(page.getByRole("status")).toContainText("submitted");

  // Reload — localStorage persists within the same browser context
  await page.reload();

  // The form should detect the stored localStorage key and show the duplicate message
  await expect(page.getByRole("status")).toContainText("already");
});

// ── 8. Forecast page loads ────────────────────────────────────────────────────
test("forecast page loads with a sortable table containing percentages", async ({ page }) => {
  await page.goto("/forecast");
  await expect(page.getByTestId("forecast-table")).toBeVisible();
  await expect(page.getByTestId("forecast-table")).toContainText("%");
});

// ── 9. News / team page loads ─────────────────────────────────────────────────
test("teams list loads and team detail page has a heading and back link", async ({ page }) => {
  await page.goto("/teams");
  // Click the first team link
  const firstTeamLink = page.getByRole("link").filter({ hasText: /Brazil|France|Spain|Germany|Argentina|England|Portugal|Netherlands/i }).first();
  await expect(firstTeamLink).toBeVisible();
  await firstTeamLink.click();
  await expect(page).toHaveURL(/\/teams\/\d+/);

  // Verify team page heading and back link
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /all teams/i })).toBeVisible();
});

// ── 10. Mobile viewport navigation works ─────────────────────────────────────
test("mobile hamburger menu opens and navigates to matches", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  // Retry click until React hydration registers it (aria-expanded flips via React state)
  const hamburger = page.getByRole("button", { name: /open menu/i });
  await expect(async () => {
    await hamburger.click();
    await expect(hamburger).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
  }).toPass({ timeout: 30000 });

  // Mobile nav becomes visible
  await expect(page.locator("#mobile-menu")).toBeVisible();

  // Click Matches in the mobile nav
  await page.locator("#mobile-menu").getByRole("link", { name: "Matches" }).click();
  await expect(page).toHaveURL(/\/matches/);
});
