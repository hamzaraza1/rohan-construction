// Stage 1 frontend interaction checks. Run against a running app:
//   E2E_BASE=http://localhost:3000 node e2e-interactions.cjs
const { chromium } = require("playwright");
const BASE = process.env.E2E_BASE || "http://localhost:3000";
let pass = 0, fail = 0;
const visible = (loc) => loc.first().waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false);
const check = (name, ok, extra = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  — " + extra : ""}`); };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  const dialog = () => page.getByRole("dialog");
  const save = async (label) => {
    await dialog().getByRole("button", { name: label }).click();
  };
  const closed = () => dialog().waitFor({ state: "detached", timeout: 5000 }).then(() => true, () => false);

  // 1. Login
  await page.goto(BASE + "/login");
  await page.getByRole("button", { name: "Sign in" }).click();
  check("login shows validation errors", (await visible(page.getByText("Email is required"))) && (await visible(page.getByText("Password is required"))));
  await page.fill("#password", "secret12");
  await page.getByRole("button", { name: "Show password" }).click();
  check("show/hide password toggles", (await page.getAttribute("#password", "type")) === "text");
  await page.fill("#email", "nobody@x.pk");
  await page.getByRole("button", { name: "Sign in" }).click();
  check("unknown email rejected", await visible(page.getByText("No account with this email")));
  await page.getByRole("button", { name: /Fill demo login/ }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(BASE + "/");
  check("signs in to dashboard", await visible(page.getByRole("heading", { name: "Company overview" })));
  check("starts empty with getting-started guide", (await visible(page.getByText("Getting started"))) && (await visible(page.getByText("0 of 5 steps done"))));
  await page.getByRole("button", { name: /Create your first project/ }).click();
  check("guide opens new project form", await visible(dialog().getByText("New project")));
  await page.keyboard.press("Escape");

  // Load the sample projects for the rest of the checks
  await page.goto(BASE + "/settings");
  await page.getByRole("button", { name: "Load sample data" }).click();
  await dialog().getByRole("button", { name: "Load sample data" }).click();
  await page.waitForTimeout(1200);
  await page.goto(BASE + "/projects");
  check("sample data loads", await visible(page.getByText("DHA Phase 6 House")));

  // 2. Create project (With Material or Labour rate)
  await page.goto(BASE + "/projects");
  await page.getByRole("button", { name: "New project" }).click();
  await save("Create project");
  check("project form: validation", await visible(dialog().getByText("Project name is required")));
  await dialog().getByRole("radio", { name: "Labour rate" }).check({ force: true });
  await page.fill("#labourRate", "450");
  await page.fill("#coveredArea", "3000");
  check("labour rate × covered area fills the contract amount", (await page.inputValue("#contractAmount")) === "1350000");
  await dialog().getByRole("radio", { name: "With Material" }).check({ force: true });
  check("With Material hides the labour rate fields", (await page.locator("#labourRate").count()) === 0);
  await page.fill("#name", "Test Garden Town House");
  await page.fill("#clientName", "Nadia Hussain");
  await page.fill("#clientPhone", "0300-5556667");
  await page.fill("#location", "House 9, Garden Town, Lahore");
  await page.fill("#contractAmount", "15000000");
  await save("Create project");
  await page.waitForURL(/\/projects\/n/);
  check("project created and opened", await visible(page.getByRole("heading", { name: "Test Garden Town House" })));
  const projectUrl = page.url();

  // 3. Client payment on the new project
  await page.getByRole("button", { name: "Client payment" }).click();
  await save("Save");
  check("payment form: amount required", await visible(dialog().getByText("Amount is required")));
  await page.fill("#amount", "2000000");
  await page.fill("#note", "Booking advance");
  await save("Save");
  await closed();
  check("project shows received amount", await visible(page.getByText("Rs. 2,000,000").first()));

  // 4. Vendor payment for this site: one simple entry with material details, no balance
  await page.getByRole("button", { name: "Vendor entry" }).click();
  check("vendor form has no bill/payment choice", (await dialog().getByText("Payment (we paid)").count()) === 0 && (await dialog().getByText(/payable/).count()) === 0);
  await page.selectOption("#partyId", { label: "Al-Madina Cement Store · Cement" });
  await save("Save");
  check("vendor payment: amount required when no items", await visible(dialog().getByText("Amount is required")));
  await page.fill("#item-name-0", "Cement");
  await save("Save");
  check("partly filled item is validated", await visible(dialog().getByText("Required").first()));
  await page.fill("#item-size-0", "OPC, DG Khan");
  await page.fill("#item-qty-0", "150");
  await page.selectOption("#item-unit-0", "Bags");
  await page.fill("#item-rate-0", "1500");
  await dialog().getByRole("button", { name: "Add another item" }).click();
  await page.fill("#item-name-1", "Steel");
  await page.fill("#item-size-1", "12mm");
  await page.fill("#item-qty-1", "0.5");
  await page.selectOption("#item-unit-1", "Ton");
  check("steel in Ton is priced per Kg by default", (await page.inputValue("#item-rate-unit-1")) === "Kg");
  await page.fill("#item-rate-1", "300");
  check("amount = sum of qty x rate (0.5 Ton = 500 Kg × 300), no manual amount box", (await visible(dialog().getByText("Rs. 375,000").first())) && (await page.locator("#amount").count()) === 0);
  await page.fill("#billNo", "CH-4471");
  await save("Save");
  check("vendor payment: closes after save", await closed());
  await page.getByRole("tab", { name: /Vendors/ }).click();
  check("vendor appears on project's vendor tab", await visible(page.getByText("Al-Madina Cement Store")));
  await page.getByText("Al-Madina Cement Store").first().click();
  await page.waitForURL(/\/vendors\/v2\?site=n/);
  check("opens vendor payments for this site", await visible(page.getByText("Entries: Test Garden Town House")));
  check("ledger shows item details", (await visible(page.getByText("12mm"))) && (await visible(page.getByText(/Rs\. 300\/Kg/))) && (await visible(page.getByText(/Bill # CH-4471/))));
  check("no balance column for vendor", (await page.getByRole("columnheader", { name: "Balance" }).count()) === 0);
  check("material received summary", await visible(page.getByRole("cell", { name: "150 Bags" })));
  check("vendor page has no Add bill button", (await page.getByRole("button", { name: "Add bill" }).count()) === 0);
  await page.getByRole("button", { name: "Add entry" }).click();
  await page.fill("#amount", "50000");
  await page.fill("#description", "Advance");
  await save("Save");
  await closed();
  check("plain payment (no items) adds to total paid", await visible(page.getByText("Paid Rs. 425,000 · Unpaid Rs. 0")));
  await page.getByRole("button", { name: "Add entry" }).click();
  await page.selectOption("#status", "UNPAID");
  check("unpaid hides 'Paid by'", (await dialog().getByText("Paid by").count()) === 0);
  await page.fill("#amount", "60000");
  await save("Save");
  await closed();
  check("unpaid entry shown separately, not in paid", (await visible(page.getByText("Paid Rs. 425,000 · Unpaid Rs. 60,000"))) && (await visible(page.getByText("Unpaid", { exact: true }).first())));
  await page.getByRole("button", { name: "Add entry" }).click();
  await page.fill("#amount", "484000");
  await page.selectOption("#status", "PARTLY");
  await page.fill("#paidAmount", "500000");
  await save("Save");
  check("partly paid: paid amount must be less than total", await visible(dialog().getByText(/Must be less than the total/)));
  await page.fill("#paidAmount", "200000");
  check("partly paid: shows the rest as still unpaid", await visible(dialog().getByText("Rs. 284,000")));
  await save("Save");
  await closed();
  check("partly paid splits into paid and unpaid", (await visible(page.getByText("Paid Rs. 625,000 · Unpaid Rs. 344,000"))) && (await visible(page.getByText("Partly paid", { exact: true }).first())));
  // Advance to the vendor, then material taken from it
  await page.getByRole("button", { name: "Advance payment" }).click();
  check("advance form opens", await visible(dialog().getByText("Add advance payment")));
  await page.fill("#amount", "100000");
  await save("Save");
  await closed();
  check("advance shown as advance left", await visible(page.getByText(/Advance left Rs\. 100,000/)));
  await page.getByRole("button", { name: "Add entry" }).click();
  check("advance available shown in form", await visible(dialog().getByText(/Advance with this vendor on this site/)));
  await page.fill("#amount", "150000");
  await page.selectOption("#status", "FROM_ADVANCE");
  await save("Save");
  check("cannot take more than the advance", await visible(dialog().getByText(/Only Rs\. 100,000 advance left/)));
  await page.fill("#amount", "60000");
  check("paid-by hidden when paid from advance", (await dialog().getByText("Paid by").count()) === 0);
  await save("Save");
  await closed();
  check("advance reduced by material, paid not increased twice", await visible(page.getByText(/Paid Rs\. 725,000 · Unpaid Rs\. 344,000 · Advance left Rs\. 40,000/)));
  check("other sites shown as separate chips", (await page.getByRole("button", { pressed: false }).filter({ hasText: "RC-" }).count()) > 2);

  // 5. Contractor: add with validation, separate ledger, delete
  await page.goto(BASE + "/contractors");
  await page.getByRole("button", { name: "Add contractor" }).click();
  await save("Save");
  check("contractor form: name required, phone optional", (await visible(dialog().getByText("Name is required"))) && (await dialog().getByText("Phone number is required").count()) === 0);
  await page.fill("#name", "Test Waterproofing Co");
  await page.fill("#phone", "12345");
  await page.fill("#work", "Waterproofing");
  await save("Save");
  check("contractor form: bad phone rejected", await visible(dialog().getByText(/Pakistani number/)));
  await page.fill("#phone", "0300-1112223");
  await save("Save");
  await page.waitForURL(/\/contractors\/n/);
  check("new contractor page opens", await visible(page.getByRole("heading", { name: "Test Waterproofing Co" })));
  await page.getByRole("button", { name: "Add bill" }).click();
  await page.selectOption("#projectId", { label: "RC-2501 · DHA Phase 6 House" });
  await page.fill("#amount", "90000");
  await page.fill("#description", "Roof waterproofing");
  await save("Save");
  await closed();
  check("contractor site chip shows balance", await visible(page.getByRole("button", { name: /DHA Phase 6 House.*Rs\. 90,000/ })));
  // Contract for this contractor on that site, with what is not included
  await page.getByRole("button", { name: "DHA Phase 6 House" }).first().click();
  await page.getByRole("button", { name: "Contract", exact: true }).click();
  check("contract form opens for this site", (await visible(dialog().getByText("Add contract"))) && (await page.inputValue("#projectId")) !== "");
  await page.fill("#rate", "250");
  await page.fill("#rateQty", "2000");
  check("rate × quantity fills the contract amount", (await page.inputValue("#amount")) === "500000");
  await page.fill("#notIncluded", "Colour, steel work (grill, doors)");
  await save("Save");
  await closed();
  check("contract card: amount, extra bills, remaining", (await visible(page.getByText("Contract: DHA Phase 6 House"))) && (await visible(page.getByText("Rs. 590,000").first())));
  check("contract rate shown", await visible(page.getByText("Rate: Rs. 250 per Sq ft × 2,000 Sq ft").first()));
  check("not included text shown", await visible(page.getByText("Colour, steel work (grill, doors)").first()));
  await page.getByRole("button", { name: "Add payment" }).click();
  await page.fill("#amount", "450000");
  await save("Save");
  await closed();
  check("remaining = contract + extra bills − paid", await visible(page.getByText("Remaining to pay").locator("..").getByText("Rs. 140,000")));
  await page.getByRole("button", { name: "Delete contractor" }).click();
  check("delete blocked when ledger has entries", await visible(page.getByText(/has ledger entries/)));

  // 6. Expense with receipt, filters, sorting, pagination
  await page.goto(BASE + "/expenses");
  await page.getByRole("button", { name: "Add expense" }).click();
  await page.selectOption("#projectId", { label: "RC-2501 · DHA Phase 6 House" });
  await page.selectOption("#category", "Fuel");
  await page.fill("#description", "Test generator diesel");
  await page.fill("#amount", "12345");
  await dialog().locator('input[type=file]').setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: Buffer.from([137, 80, 78, 71]) });
  check("receipt attached", await visible(dialog().getByText("receipt.png")));
  await save("Save");
  await closed();
  // New category straight from the expense form
  await page.getByRole("button", { name: "Add expense" }).click();
  await page.selectOption("#projectId", { label: "RC-2501 · DHA Phase 6 House" });
  await page.selectOption("#category", "__new");
  await page.fill("#new-category", "Test Security");
  await dialog().getByRole("button", { name: "Add", exact: true }).click();
  check("new category added and selected", (await page.inputValue("#category")) === "Test Security");
  await page.fill("#description", "Night guard");
  await page.fill("#amount", "15000");
  await save("Save");
  await closed();
  await page.getByLabel("Category").selectOption("Test Security");
  check("expense saved under new category", await visible(page.getByRole("cell", { name: /Night guard/ })));
  await page.getByLabel("Category").selectOption("");
  await page.getByPlaceholder("Search description, paid to…").fill("Test generator");
  check("new expense listed with receipt", (await visible(page.getByRole("cell", { name: /Test generator diesel/ }))) && (await visible(page.getByText("receipt.png"))));
  await page.getByPlaceholder("Search description, paid to…").fill("");
  const firstAmount = () => page.locator("tbody tr").first().locator("td").nth(5).innerText();
  await page.getByRole("button", { name: "Amount" }).click();
  const a1 = await firstAmount();
  await page.getByRole("button", { name: "Amount" }).click();
  const a2 = await firstAmount();
  check("sorting by amount changes order", a1 !== a2, `${a1} / ${a2}`);
  await page.getByRole("button", { name: "Next page" }).click();
  check("pagination moves to page 2", await visible(page.getByText(/Page 2 of/)));
  await page.getByLabel("Category").selectOption("Miscellaneous");
  const cats = await page.locator("tbody tr td:nth-child(3)").allInnerTexts();
  check("category filter", cats.length > 0 && cats.every((c) => c.includes("Miscellaneous")));
  await page.getByLabel("Category").selectOption("");
  await page.getByLabel("Date range").selectOption("this_month");
  const dates = await page.locator("tbody tr td:first-child").allInnerTexts();
  check("date filter: this month only", dates.length > 0 && dates.every((d) => d.includes(new Date().toLocaleString("en-GB", { month: "short", year: "numeric" }).replace(/^(\w+) (\d+)$/, "$1 $2"))));

  // 6b. Market purchase (bought direct from market for one site, no vendor)
  await page.getByRole("button", { name: "Market purchase" }).click();
  check("market purchase form opens with items", (await visible(dialog().getByText("Add market purchase"))) && (await visible(page.locator("#item-name-0"))));
  await page.selectOption("#projectId", { label: "RC-2501 · DHA Phase 6 House" });
  await page.fill("#item-name-0", "Charpai");
  await page.fill("#item-qty-0", "4");
  await page.fill("#item-rate-0", "3500");
  await page.selectOption("#item-unit-0", "__new");
  await page.fill("#item-unit-0", "Test Jora");
  await dialog().getByRole("button", { name: "Add unit" }).click();
  check("new unit added from item and selected", (await page.inputValue("#item-unit-0")) === "Test Jora");
  await dialog().getByRole("button", { name: "Add another item" }).click();
  await page.fill("#item-name-1", "Membrane sheet");
  await page.fill("#item-qty-1", "2");
  await page.selectOption("#item-unit-1", "Rolls");
  await page.fill("#item-rate-1", "6500");
  check("market purchase amount from items", await visible(dialog().getByText("Rs. 27,000").first()));
  await page.fill("#paidTo", "Test Shah Alam Market");
  await save("Save");
  await closed();
  await page.getByPlaceholder("Search description, paid to…").fill("Test Shah Alam");
  check("market purchase listed with items", (await visible(page.getByRole("cell", { name: /Charpai.*4 Test Jora/ }))) && (await visible(page.getByRole("cell", { name: "Rs. 27,000" }))));
  await page.getByPlaceholder("Search description, paid to…").fill("");

  // 6c. Material page: add material from the sidebar, choose site and source
  await page.getByRole("link", { name: "Material" }).first().click();
  await page.waitForURL(/\/material/);
  await page.getByRole("button", { name: "Add material" }).click();
  check("add material asks vendor or market", (await visible(dialog().getByText("From a vendor"))) && (await visible(dialog().getByText("Bought from the market"))));
  await dialog().getByText("Bought from the market").click();
  await page.selectOption("#projectId", { label: "RC-2502 · Bahria Town Villa" });
  await page.fill("#item-name-0", "Test water cooler");
  await page.fill("#item-qty-0", "1");
  await page.fill("#item-rate-0", "9500");
  await save("Save");
  await closed();
  await page.getByPlaceholder("Search item, vendor, shop…").fill("Test water cooler");
  check("material page lists market item with site", (await visible(page.getByRole("cell", { name: /Test water cooler/ }))) && (await visible(page.getByRole("cell", { name: /Bahria Town Villa/ }))));
  await page.getByPlaceholder("Search item, vendor, shop…").fill("Al-Madina");
  check("material page lists vendor material too", await visible(page.getByRole("cell", { name: /Cement.*150 Bags/ })));
  await page.goto(BASE + "/expenses");

  // 7. Delete with confirmation
  await page.getByLabel("Date range").selectOption("all");
  await page.getByPlaceholder("Search description, paid to…").fill("Test generator");
  await page.getByRole("button", { name: "Delete" }).first().click();
  check("delete asks for confirmation", await visible(dialog().getByText("Delete this expense?")));
  await dialog().getByRole("button", { name: "Delete" }).click();
  check("expense deleted", await visible(page.getByText("No expenses")));

  // 8. Withdrawal
  await page.goto(BASE + "/withdrawals");
  await page.getByRole("button", { name: "Record withdrawal" }).click();
  await page.selectOption("#partnerId", { label: "Usman Tariq" });
  await page.selectOption("#projectId", { label: "RC-2503 · Johar Town Plaza" });
  await page.fill("#amount", "77000");
  await save("Save");
  await closed();
  check("withdrawal listed", await visible(page.getByRole("cell", { name: "Rs. 77,000" })));

  // 9. Reports: Excel export
  await page.goto(BASE + "/reports?tab=vendors");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export Excel" }).click()]);
  const csv = require("fs").readFileSync(await dl.path(), "utf8");
  check("vendor payments report exports CSV", csv.includes("Vendor,Site,Entries,Paid,Unpaid") && csv.includes("Test Garden Town House"));

  // 9b. Settings: categories list
  await page.goto(BASE + "/settings");
  await page.getByLabel("New category").fill("Test Water tanker");
  await page.getByRole("button", { name: "Add category" }).click();
  check("category added in settings", await visible(page.getByText("Test Water tanker")));
  check("used category cannot be removed", await page.getByRole("button", { name: "Remove category Test Security" }).isDisabled());
  await page.getByRole("button", { name: "Remove category Test Water tanker" }).click();
  check("unused category removed", (await page.getByRole("button", { name: "Remove category Test Water tanker" }).count()) === 0);

  check("new unit listed in settings, locked because used", await page.getByRole("button", { name: "Remove unit Test Jora" }).isDisabled());

  // 10. Persistence and search
  await page.goto(projectUrl);
  check("data kept after reload", await visible(page.getByRole("heading", { name: "Test Garden Town House" })));
  await page.getByLabel("Search everything").fill("waterproof");
  check("global search finds contractor", await visible(page.getByRole("link", { name: /Test Waterproofing Co/ })));

  // 11. Mobile
  const m = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mp = await m.newPage();
  await mp.goto(BASE + "/vendors");
  await mp.getByRole("button", { name: "Open menu" }).click();
  await mp.getByRole("link", { name: "Contractors" }).click();
  await mp.waitForURL(/\/contractors$/);
  check("mobile drawer navigation", await visible(mp.getByRole("heading", { name: "Contractors" })));
  await mp.getByRole("button", { name: "Add payment" }).click();
  check("mobile modal opens", await visible(mp.getByRole("dialog")));
  await m.close();

  // 12. Clear all data
  await page.goto(BASE + "/settings");
  await page.getByRole("button", { name: "Clear all data" }).click();
  await dialog().getByRole("button", { name: "Clear all data" }).click();
  await page.waitForTimeout(1200);
  await page.goto(BASE + "/projects");
  check("clear all data empties projects", await visible(page.getByText("No projects yet")));

  check("no page errors", errors.length === 0, errors.join(" | "));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
