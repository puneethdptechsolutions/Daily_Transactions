import { auth, db } from "./firebase-config.js";
import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js";
import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js";

// DOM Elements — Sidebar & Header
const sidebarUserName = document.getElementById("sidebarUserName");
const sidebarUserEmail = document.getElementById("sidebarUserEmail");
const logoutBtn = document.getElementById("logoutBtn");

// DOM Elements — Controls & Tabs
const showingMonthInput = document.getElementById("showingMonth");
const tabButtons = document.querySelectorAll(".tab-btn");
const budgetOverviewTab = document.getElementById("budgetOverviewTab");
const dailyTransactionsTab = document.getElementById("dailyTransactionsTab");
const comingSoonModuleView = document.getElementById("comingSoonModuleView");
const comingSoonTitle = document.getElementById("comingSoonTitle");
const comingSoonDesc = document.getElementById("comingSoonDesc");
const returnFinanceBtn = document.getElementById("returnFinanceBtn");
const navCards = document.querySelectorAll(".nav-card");

// DOM Elements — Budget Overview
const overviewMonthLabel = document.getElementById("overviewMonthLabel");
const budgetAlert = document.getElementById("budgetAlert");
const donutIncomeArc = document.getElementById("donutIncomeArc");
const donutExpenseArc = document.getElementById("donutExpenseArc");
const legendIncomeVal = document.getElementById("legendIncomeVal");
const legendExpenseVal = document.getElementById("legendExpenseVal");
const summaryIncomeVal = document.getElementById("summaryIncomeVal");
const summarySpendingVal = document.getElementById("summarySpendingVal");
const summarySavingsVal = document.getElementById("summarySavingsVal");

const incomeForm = document.getElementById("incomeForm");
const incomeSourceInput = document.getElementById("incomeSource");
const incomeDateInput = document.getElementById("incomeDate");
const incomeAmountInput = document.getElementById("incomeAmount");
const saveIncomeBtn = document.getElementById("saveIncomeBtn");
const cancelIncomeEditBtn = document.getElementById("cancelIncomeEditBtn");
const incomeListEl = document.getElementById("incomeList");

// DOM Elements — Default EMIs
const emiMonthlyTotalBadge = document.getElementById("emiMonthlyTotalBadge");
const emiForm = document.getElementById("emiForm");
const emiNameInput = document.getElementById("emiName");
const emiLoanAmountInput = document.getElementById("emiLoanAmount");
const emiInterestRateInput = document.getElementById("emiInterestRate");
const emiStartDateInput = document.getElementById("emiStartDate");
const emiTenureInput = document.getElementById("emiTenure");
const emiMonthlyAmountInput = document.getElementById("emiMonthlyAmount");
const contributorsListEl = document.getElementById("contributorsList");
const addContributorBtn = document.getElementById("addContributorBtn");
const saveEmiBtn = document.getElementById("saveEmiBtn");
const cancelEmiEditBtn = document.getElementById("cancelEmiEditBtn");
const emiListEl = document.getElementById("emiList");

// DOM Elements — Daily Transactions
const monthlyTotalText = document.getElementById("monthlyTotalText");
const txAlert = document.getElementById("txAlert");
const transactionForm = document.getElementById("transactionForm");
const txDateInput = document.getElementById("txDate");
const txDescriptionInput = document.getElementById("txDescription");
const txCostInput = document.getElementById("txCost");
const txCategoryInput = document.getElementById("txCategory");
const txModeInput = document.getElementById("txMode");
const txAccountInput = document.getElementById("txAccount");
const txRemarksInput = document.getElementById("txRemarks");
const saveTxBtn = document.getElementById("saveTxBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");
const txTableBody = document.getElementById("txTableBody");

// App State
let currentUser = null;
let unsubscribeTransactions = null;
let unsubscribeIncomes = null;
let unsubscribeEmis = null;

let editingTxId = null;
let editingIncomeId = null;
let editingEmiId = null;
let emiAmountManuallyEdited = false;

let currentMonthTransactions = [];
let currentMonthIncomes = [];
let userEmis = [];
let contributorsState = [{ name: "Me", sharePercent: 100, isMyShare: true }];

const DONUT_RADIUS = 52;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getDefaultDateForMonth(monthKey) {
  const today = getTodayISO();
  if (!monthKey) return today;
  if (today.startsWith(monthKey)) return today;
  return `${monthKey}-01`;
}

function formatMonthLabel(monthKey) {
  if (!monthKey || !monthKey.includes("-")) return "";
  const [y, m] = monthKey.split("-").map(Number);
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

const todayISO = getTodayISO();
const initialMonth = todayISO.slice(0, 7);
showingMonthInput.value = initialMonth;
txDateInput.value = getDefaultDateForMonth(initialMonth);
incomeDateInput.value = getDefaultDateForMonth(initialMonth);
emiStartDateInput.value = getDefaultDateForMonth(initialMonth);

function formatDisplayDate(isoDate) {
  if (!isoDate || !isoDate.includes("-")) return isoDate || "";
  const [y, m, d] = isoDate.split("-");
  return `${d} - ${m} - ${y}`;
}

function formatINR(amount) {
  const num = Number(amount) || 0;
  const sign = num < 0 ? "-" : "";
  const formatted = Math.abs(num).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return `${sign}₹${formatted}`;
}

function escapeHTML(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showAlert(el, type, message) {
  if (!el) return;
  el.textContent = message;
  el.classList.remove("hidden", "error", "success");
  el.classList.add(type);
  setTimeout(() => {
    el.classList.add("hidden");
  }, 3500);
}

// Sidebar & Tab Switching
function showActiveFinanceTab(tabId) {
  tabButtons.forEach((btn) =>
    btn.classList.toggle("active", btn.getAttribute("data-tab") === tabId)
  );
  budgetOverviewTab.classList.toggle("hidden", tabId !== "budgetOverviewTab");
  dailyTransactionsTab.classList.toggle(
    "hidden",
    tabId !== "dailyTransactionsTab"
  );
  if (tabId === "budgetOverviewTab") {
    renderBudgetOverview();
  }
}

navCards.forEach((card) => {
  card.addEventListener("click", () => {
    const moduleName = card.getAttribute("data-module");
    navCards.forEach((c) => c.classList.remove("active"));
    card.classList.add("active");

    if (moduleName === "finance") {
      comingSoonModuleView.classList.add("hidden");
      showActiveFinanceTab("dailyTransactionsTab");
    } else {
      budgetOverviewTab.classList.add("hidden");
      dailyTransactionsTab.classList.add("hidden");
      comingSoonModuleView.classList.remove("hidden");
      comingSoonTitle.textContent =
        moduleName.charAt(0).toUpperCase() + moduleName.slice(1);
      comingSoonDesc.textContent = `${comingSoonTitle.textContent} tracking is coming soon.`;
    }
  });
});

returnFinanceBtn?.addEventListener("click", () => {
  navCards.forEach((c) =>
    c.classList.toggle("active", c.getAttribute("data-module") === "finance")
  );
  comingSoonModuleView.classList.add("hidden");
  showActiveFinanceTab("dailyTransactionsTab");
});

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.getAttribute("data-tab");
    navCards.forEach((c) =>
      c.classList.toggle("active", c.getAttribute("data-module") === "finance")
    );
    comingSoonModuleView.classList.add("hidden");
    if (target) showActiveFinanceTab(target);
  });
});

// EMI Math & Schedule Helpers
function computeStandardEMI(principal, annualRate, tenureMonths) {
  const P = Number(principal) || 0;
  const n = Math.floor(Number(tenureMonths) || 0);
  const annual = Number(annualRate) || 0;
  if (P <= 0 || n <= 0) return 0;
  if (annual <= 0) return P / n;
  const r = annual / 12 / 100;
  const factor = Math.pow(1 + r, n);
  return (P * r * factor) / (factor - 1);
}

function maybeAutoCalculateEMI() {
  if (emiAmountManuallyEdited) return;
  const principal = parseFloat(emiLoanAmountInput.value);
  const rate = parseFloat(emiInterestRateInput.value) || 0;
  const tenure = parseInt(emiTenureInput.value, 10);

  if (!isNaN(principal) && principal > 0 && !isNaN(tenure) && tenure > 0) {
    const calculated = computeStandardEMI(principal, rate, tenure);
    emiMonthlyAmountInput.value = calculated.toFixed(2);
  }
}

[emiLoanAmountInput, emiInterestRateInput, emiTenureInput].forEach((input) => {
  input?.addEventListener("input", maybeAutoCalculateEMI);
});

emiMonthlyAmountInput?.addEventListener("input", () => {
  emiAmountManuallyEdited = emiMonthlyAmountInput.value.trim() !== "";
});

// First installment is 1 month after loan start date; active for `tenureMonths`
function isEmiActiveInMonth(emi, targetMonthKey) {
  if (!emi?.startDate || !targetMonthKey || !targetMonthKey.includes("-")) {
    return false;
  }
  const [startY, startM] = emi.startDate.split("-").map(Number);
  const [targetY, targetM] = targetMonthKey.split("-").map(Number);
  const tenure = Math.floor(Number(emi.tenureMonths) || 0);
  if (!startY || !startM || !targetY || !targetM || tenure <= 0) return false;

  const startIndex = startY * 12 + (startM - 1);
  const firstInstallmentIndex = startIndex + 1;
  const lastInstallmentIndex = startIndex + tenure;
  const targetIndex = targetY * 12 + (targetM - 1);

  return (
    targetIndex >= firstInstallmentIndex && targetIndex <= lastInstallmentIndex
  );
}

function getMyMonthlyShareAmount(emi) {
  const totalEmi = Number(emi.monthlyAmount) || 0;
  const contributors = Array.isArray(emi.contributors) ? emi.contributors : [];
  if (!contributors.length) return totalEmi;

  const mySharePct = contributors
    .filter((c) => c.isMyShare)
    .reduce((sum, c) => sum + (Number(c.sharePercent) || 0), 0);

  return (totalEmi * mySharePct) / 100;
}

// Contributors UI Rendering
function renderContributors() {
  const disableRemove = contributorsState.length <= 1;

  contributorsListEl.innerHTML = contributorsState
    .map(
      (c, idx) => `
      <div class="contributor-row" data-contrib-idx="${idx}">
        <div class="form-group">
          <label>Name</label>
          <input
            type="text"
            class="contrib-name-input"
            value="${escapeHTML(c.name)}"
            placeholder="Name"
          />
        </div>

        <div class="form-group">
          <label>Share %</label>
          <input
            type="number"
            class="contrib-share-input"
            value="${escapeHTML(c.sharePercent)}"
            step="0.01"
            min="0"
            max="100"
          />
        </div>

        <label class="my-share-check">
          <input
            type="checkbox"
            class="contrib-myshare-input"
            ${c.isMyShare ? "checked" : ""}
          />
          <span>My share</span>
        </label>

        <button
          type="button"
          class="btn-remove-contributor"
          data-remove-contrib="${idx}"
          ${disableRemove ? "disabled" : ""}
        >
          Remove
        </button>
      </div>
    `
    )
    .join("");
}

renderContributors();

addContributorBtn?.addEventListener("click", () => {
  const currentSum = contributorsState.reduce(
    (sum, c) => sum + (Number(c.sharePercent) || 0),
    0
  );
  const remaining = Math.max(0, Number((100 - currentSum).toFixed(2)));
  contributorsState.push({
    name: "",
    sharePercent: remaining,
    isMyShare: false
  });
  renderContributors();
});

contributorsListEl?.addEventListener("input", (e) => {
  const row = e.target.closest(".contributor-row");
  if (!row) return;
  const idx = Number(row.getAttribute("data-contrib-idx"));
  if (isNaN(idx) || !contributorsState[idx]) return;

  if (e.target.classList.contains("contrib-name-input")) {
    contributorsState[idx].name = e.target.value;
  } else if (e.target.classList.contains("contrib-share-input")) {
    contributorsState[idx].sharePercent = parseFloat(e.target.value) || 0;
  }
});

contributorsListEl?.addEventListener("change", (e) => {
  const row = e.target.closest(".contributor-row");
  if (!row) return;
  const idx = Number(row.getAttribute("data-contrib-idx"));
  if (isNaN(idx) || !contributorsState[idx]) return;

  if (e.target.classList.contains("contrib-myshare-input")) {
    contributorsState[idx].isMyShare = e.target.checked;
  }
});

contributorsListEl?.addEventListener("click", (e) => {
  const removeBtn = e.target.closest("[data-remove-contrib]");
  if (!removeBtn || contributorsState.length <= 1) return;
  const idx = Number(removeBtn.getAttribute("data-remove-contrib"));
  if (isNaN(idx)) return;
  contributorsState.splice(idx, 1);
  renderContributors();
});

function resetEmiFormState() {
  editingEmiId = null;
  emiAmountManuallyEdited = false;
  emiForm.reset();
  const selectedMonth = showingMonthInput.value || initialMonth;
  emiStartDateInput.value = getDefaultDateForMonth(selectedMonth);
  contributorsState = [{ name: "Me", sharePercent: 100, isMyShare: true }];
  renderContributors();
  saveEmiBtn.textContent = "Add EMI";
  cancelEmiEditBtn.classList.add("hidden");
}

cancelEmiEditBtn?.addEventListener("click", resetEmiFormState);

// Create or Update EMI
emiForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const name = emiNameInput.value.trim();
  const loanAmount = parseFloat(emiLoanAmountInput.value) || 0;
  const interestRate = parseFloat(emiInterestRateInput.value) || 0;
  const startDate = emiStartDateInput.value;
  const tenureMonths = parseInt(emiTenureInput.value, 10);
  const monthlyAmount = parseFloat(emiMonthlyAmountInput.value);

  if (
    !name ||
    !startDate ||
    isNaN(tenureMonths) ||
    tenureMonths <= 0 ||
    isNaN(monthlyAmount) ||
    monthlyAmount <= 0
  ) {
    showAlert(
      budgetAlert,
      "error",
      "Please enter Lender/Name, Loan start date, Tenure (> 0), and Monthly EMI amount (> 0)."
    );
    return;
  }

  const cleanedContributors = contributorsState.map((c) => ({
    name: String(c.name || "").trim(),
    sharePercent: Number(c.sharePercent) || 0,
    isMyShare: Boolean(c.isMyShare)
  }));

  if (cleanedContributors.some((c) => !c.name || c.sharePercent < 0)) {
    showAlert(
      budgetAlert,
      "error",
      "Please enter a name and valid share percentage for every contributor."
    );
    return;
  }

  const totalShare = cleanedContributors.reduce(
    (sum, c) => sum + c.sharePercent,
    0
  );
  if (Math.abs(totalShare - 100) > 0.01) {
    showAlert(
      budgetAlert,
      "error",
      `Contributor shares must total 100% (currently ${totalShare.toFixed(2)}%).`
    );
    return;
  }

  saveEmiBtn.disabled = true;
  saveEmiBtn.textContent = editingEmiId ? "Updating..." : "Saving...";

  try {
    const payload = {
      name,
      loanAmount,
      interestRate,
      startDate,
      tenureMonths,
      monthlyAmount,
      contributors: cleanedContributors
    };

    if (editingEmiId) {
      const docRef = doc(db, "users", currentUser.uid, "emis", editingEmiId);
      await updateDoc(docRef, {
        ...payload,
        updatedAt: serverTimestamp()
      });
      showAlert(budgetAlert, "success", "EMI updated.");
    } else {
      const colRef = collection(db, "users", currentUser.uid, "emis");
      await addDoc(colRef, {
        ...payload,
        createdAt: serverTimestamp()
      });
      showAlert(budgetAlert, "success", "EMI added.");
    }

    resetEmiFormState();
  } catch (err) {
    console.error("EMI save error:", err);
    showAlert(
      budgetAlert,
      "error",
      "Failed to save EMI. Check Firestore rules."
    );
  } finally {
    saveEmiBtn.disabled = false;
    saveEmiBtn.textContent = editingEmiId ? "Update EMI" : "Add EMI";
  }
});

// Edit & Delete Saved EMIs
emiListEl?.addEventListener("click", async (e) => {
  if (!currentUser) return;

  const editBtn = e.target.closest("[data-edit-emi-id]");
  const deleteBtn = e.target.closest("[data-delete-emi-id]");

  if (editBtn) {
    const id = editBtn.getAttribute("data-edit-emi-id");
    const emi = userEmis.find((item) => item.id === id);
    if (!emi) return;

    editingEmiId = id;
    emiAmountManuallyEdited = true;
    emiNameInput.value = emi.name || "";
    emiLoanAmountInput.value = emi.loanAmount || "";
    emiInterestRateInput.value = emi.interestRate || "";
    emiStartDateInput.value = emi.startDate || "";
    emiTenureInput.value = emi.tenureMonths || "";
    emiMonthlyAmountInput.value = emi.monthlyAmount ?? "";

    contributorsState =
      Array.isArray(emi.contributors) && emi.contributors.length
        ? emi.contributors.map((c) => ({ ...c }))
        : [{ name: "Me", sharePercent: 100, isMyShare: true }];
    renderContributors();

    saveEmiBtn.textContent = "Update EMI";
    cancelEmiEditBtn.classList.remove("hidden");
    emiNameInput.focus();
    return;
  }

  if (deleteBtn) {
    const id = deleteBtn.getAttribute("data-delete-emi-id");
    if (!id) return;

    const confirmed = window.confirm("Delete this EMI?");
    if (!confirmed) return;

    try {
      await deleteDoc(doc(db, "users", currentUser.uid, "emis", id));
      if (editingEmiId === id) {
        resetEmiFormState();
      }
      showAlert(budgetAlert, "success", "EMI deleted.");
    } catch (err) {
      console.error("EMI delete error:", err);
      showAlert(budgetAlert, "error", "Failed to delete EMI.");
    }
  }
});

// Budget Overview Rendering (Donut + Summary + Income List + EMIs List)
function updateDonutChart(incomeTotal, spendingTotal) {
  const safeIncome = Math.max(0, Number(incomeTotal) || 0);
  const safeSpending = Math.max(0, Number(spendingTotal) || 0);
  const combined = safeIncome + safeSpending;

  if (combined <= 0) {
    donutIncomeArc.setAttribute("stroke-dasharray", `0 ${DONUT_CIRCUMFERENCE}`);
    donutExpenseArc.setAttribute("stroke-dasharray", `0 ${DONUT_CIRCUMFERENCE}`);
    donutExpenseArc.setAttribute("stroke-dashoffset", "0");
    return;
  }

  const incomeLen = (safeIncome / combined) * DONUT_CIRCUMFERENCE;
  const expenseLen = (safeSpending / combined) * DONUT_CIRCUMFERENCE;

  donutIncomeArc.setAttribute(
    "stroke-dasharray",
    `${incomeLen} ${DONUT_CIRCUMFERENCE}`
  );
  donutIncomeArc.setAttribute("stroke-dashoffset", "0");

  donutExpenseArc.setAttribute(
    "stroke-dasharray",
    `${expenseLen} ${DONUT_CIRCUMFERENCE}`
  );
  donutExpenseArc.setAttribute("stroke-dashoffset", `${-incomeLen}`);
}

function renderIncomeList(items) {
  if (!items.length) {
    incomeListEl.innerHTML = `<p class="income-empty">No income sources added for this month yet.</p>`;
    return;
  }

  incomeListEl.innerHTML = items
    .map(
      (inc) => `
      <div class="income-item">
        <div class="income-item-info">
          <strong>${escapeHTML(inc.source)}</strong>
          <small>Received ${escapeHTML(formatDisplayDate(inc.receivedDate))}</small>
        </div>
        <div class="income-item-right">
          <span class="income-item-amount">${escapeHTML(formatINR(inc.amount))}</span>
          <div class="row-actions">
            <button type="button" class="action-btn edit" data-edit-income-id="${inc.id}">Edit</button>
            <button type="button" class="action-btn delete" data-delete-income-id="${inc.id}">Delete</button>
          </div>
        </div>
      </div>
    `
    )
    .join("");
}

function renderEmiList(emis, monthKey) {
  if (!emis.length) {
    emiListEl.innerHTML = `<p class="income-empty">No EMIs saved yet.</p>`;
    return;
  }

  emiListEl.innerHTML = emis
    .map((emi) => {
      const active = isEmiActiveInMonth(emi, monthKey);
      const myShareAmt = getMyMonthlyShareAmount(emi);
      const statusBadge = active
        ? `<span class="emi-status-pill active">Active</span>`
        : `<span class="emi-status-pill inactive">Inactive</span>`;

      return `
      <div class="income-item">
        <div class="income-item-info">
          <strong>${escapeHTML(emi.name)} ${statusBadge}</strong>
          <small>
            Starts ${escapeHTML(formatDisplayDate(emi.startDate))} · ${escapeHTML(emi.tenureMonths)} mos · Full EMI ${escapeHTML(formatINR(emi.monthlyAmount))}
          </small>
        </div>
        <div class="income-item-right">
          <span class="income-item-amount">${escapeHTML(formatINR(myShareAmt))}/mo</span>
          <div class="row-actions">
            <button type="button" class="action-btn edit" data-edit-emi-id="${emi.id}">Edit</button>
            <button type="button" class="action-btn delete" data-delete-emi-id="${emi.id}">Delete</button>
          </div>
        </div>
      </div>
    `;
    })
    .join("");
}

function renderBudgetOverview() {
  const monthKey = showingMonthInput.value || initialMonth;
  overviewMonthLabel.textContent = formatMonthLabel(monthKey);

  const monthlyIncome = currentMonthIncomes.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0
  );
  const dailyTransactionsTotal = currentMonthTransactions.reduce(
    (sum, item) => sum + (Number(item.cost) || 0),
    0
  );
  const activeMonthlyEmisTotal = userEmis
    .filter((emi) => isEmiActiveInMonth(emi, monthKey))
    .reduce((sum, emi) => sum + getMyMonthlyShareAmount(emi), 0);

  const monthlySpending = dailyTransactionsTotal + activeMonthlyEmisTotal;
  const savings = monthlyIncome - monthlySpending;

  emiMonthlyTotalBadge.textContent = `${formatINR(activeMonthlyEmisTotal)} / month`;

  legendIncomeVal.textContent = formatINR(monthlyIncome);
  legendExpenseVal.textContent = formatINR(monthlySpending);

  summaryIncomeVal.textContent = formatINR(monthlyIncome);
  summarySpendingVal.textContent = formatINR(monthlySpending);
  summarySavingsVal.textContent = formatINR(savings);

  summarySavingsVal.classList.toggle("val-savings-pos", savings >= 0);
  summarySavingsVal.classList.toggle("val-savings-neg", savings < 0);

  updateDonutChart(monthlyIncome, monthlySpending);
  renderIncomeList(currentMonthIncomes);
  renderEmiList(userEmis, monthKey);
}

function resetIncomeFormState() {
  editingIncomeId = null;
  incomeForm.reset();
  const selectedMonth = showingMonthInput.value || initialMonth;
  incomeDateInput.value = getDefaultDateForMonth(selectedMonth);
  saveIncomeBtn.textContent = "Add income";
  cancelIncomeEditBtn.classList.add("hidden");
}

cancelIncomeEditBtn?.addEventListener("click", resetIncomeFormState);

// Create or Update Monthly Income
incomeForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const source = incomeSourceInput.value.trim();
  const receivedDate = incomeDateInput.value;
  const amount = parseFloat(incomeAmountInput.value);

  if (!source || !receivedDate || isNaN(amount) || amount <= 0) {
    showAlert(
      budgetAlert,
      "error",
      "Please enter an Income source, Received date, and Monthly amount (> 0)."
    );
    return;
  }

  const monthKey = receivedDate.slice(0, 7);
  saveIncomeBtn.disabled = true;
  saveIncomeBtn.textContent = editingIncomeId ? "Updating..." : "Saving...";

  try {
    if (editingIncomeId) {
      const docRef = doc(
        db,
        "users",
        currentUser.uid,
        "incomes",
        editingIncomeId
      );
      await updateDoc(docRef, {
        source,
        receivedDate,
        monthKey,
        amount,
        updatedAt: serverTimestamp()
      });
      showAlert(budgetAlert, "success", "Income entry updated.");
    } else {
      const colRef = collection(db, "users", currentUser.uid, "incomes");
      await addDoc(colRef, {
        source,
        receivedDate,
        monthKey,
        amount,
        createdAt: serverTimestamp()
      });
      showAlert(budgetAlert, "success", "Income entry added.");
    }

    if (showingMonthInput.value !== monthKey) {
      showingMonthInput.value = monthKey;
      subscribeToMonthData(currentUser.uid, monthKey);
    }

    resetIncomeFormState();
  } catch (err) {
    console.error("Income save error:", err);
    showAlert(
      budgetAlert,
      "error",
      "Failed to save income. Check Firestore rules."
    );
  } finally {
    saveIncomeBtn.disabled = false;
    saveIncomeBtn.textContent = editingIncomeId ? "Update income" : "Add income";
  }
});

// Edit & Delete Income Items
incomeListEl?.addEventListener("click", async (e) => {
  if (!currentUser) return;

  const editBtn = e.target.closest("[data-edit-income-id]");
  const deleteBtn = e.target.closest("[data-delete-income-id]");

  if (editBtn) {
    const id = editBtn.getAttribute("data-edit-income-id");
    const inc = currentMonthIncomes.find((item) => item.id === id);
    if (!inc) return;

    editingIncomeId = id;
    incomeSourceInput.value = inc.source || "";
    incomeDateInput.value = inc.receivedDate || "";
    incomeAmountInput.value = inc.amount ?? "";
    saveIncomeBtn.textContent = "Update income";
    cancelIncomeEditBtn.classList.remove("hidden");
    incomeSourceInput.focus();
    return;
  }

  if (deleteBtn) {
    const id = deleteBtn.getAttribute("data-delete-income-id");
    if (!id) return;

    const confirmed = window.confirm("Delete this income source?");
    if (!confirmed) return;

    try {
      await deleteDoc(
        doc(db, "users", currentUser.uid, "incomes", id)
      );
      if (editingIncomeId === id) {
        resetIncomeFormState();
      }
      showAlert(budgetAlert, "success", "Income entry deleted.");
    } catch (err) {
      console.error("Income delete error:", err);
      showAlert(budgetAlert, "error", "Failed to delete income entry.");
    }
  }
});

// Reset Transaction Form to Create Mode
function resetFormState() {
  editingTxId = null;
  transactionForm.reset();
  const selectedMonth = showingMonthInput.value || initialMonth;
  txDateInput.value = getDefaultDateForMonth(selectedMonth);
  txCategoryInput.value = "Housing";
  txModeInput.value = "Cash";
  saveTxBtn.textContent = "Add transaction";
  cancelEditBtn.classList.add("hidden");
}

cancelEditBtn?.addEventListener("click", resetFormState);

// Render Transactions Table & Monthly Expense Total
function renderTransactions(items) {
  const total = items.reduce((sum, item) => sum + (Number(item.cost) || 0), 0);
  monthlyTotalText.textContent = `${formatINR(total)} expenses`;

  if (!items.length) {
    txTableBody.innerHTML = `
      <tr class="empty-row">
        <td colspan="8">No transactions for this month.</td>
      </tr>
    `;
    return;
  }

  txTableBody.innerHTML = items
    .map(
      (tx) => `
      <tr>
        <td>${escapeHTML(formatDisplayDate(tx.date))}</td>
        <td>${escapeHTML(tx.description)}</td>
        <td class="cost-cell">${escapeHTML(formatINR(tx.cost))}</td>
        <td>${escapeHTML(tx.category)}</td>
        <td>${escapeHTML(tx.mode)}</td>
        <td>${escapeHTML(tx.account)}</td>
        <td>${escapeHTML(tx.remarks || "—")}</td>
        <td class="actions-col">
          <div class="row-actions">
            <button type="button" class="action-btn edit" data-edit-id="${tx.id}">Edit</button>
            <button type="button" class="action-btn delete" data-delete-id="${tx.id}">Delete</button>
          </div>
        </td>
      </tr>
    `
    )
    .join("");
}

// Subscribe to User EMIs (persists across months)
function subscribeToUserEmis(uid) {
  if (unsubscribeEmis) {
    unsubscribeEmis();
    unsubscribeEmis = null;
  }

  const emiColRef = collection(db, "users", uid, "emis");
  unsubscribeEmis = onSnapshot(
    emiColRef,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data()
      }));
      items.sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""));
      userEmis = items;
      renderBudgetOverview();
    },
    (err) => {
      console.error("Error loading EMIs:", err);
      showAlert(
        budgetAlert,
        "error",
        "Unable to load EMIs. Check Firestore rules."
      );
    }
  );
}

// Subscribe to Transactions & Incomes for Selected Month
function subscribeToMonthData(uid, monthKey) {
  if (unsubscribeTransactions) {
    unsubscribeTransactions();
    unsubscribeTransactions = null;
  }
  if (unsubscribeIncomes) {
    unsubscribeIncomes();
    unsubscribeIncomes = null;
  }

  txTableBody.innerHTML = `
    <tr class="empty-row">
      <td colspan="8">Loading transactions...</td>
    </tr>
  `;

  const txColRef = collection(db, "users", uid, "transactions");
  const txQuery = query(txColRef, where("monthKey", "==", monthKey));

  unsubscribeTransactions = onSnapshot(
    txQuery,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data()
      }));
      items.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      currentMonthTransactions = items;
      renderTransactions(items);
      renderBudgetOverview();
    },
    (err) => {
      console.error("Error loading transactions:", err);
      showAlert(
        txAlert,
        "error",
        "Unable to load transactions. Check Firestore rules."
      );
    }
  );

  const incColRef = collection(db, "users", uid, "incomes");
  const incQuery = query(incColRef, where("monthKey", "==", monthKey));

  unsubscribeIncomes = onSnapshot(
    incQuery,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => ({
        id: docSnap.id,
        ...docSnap.data()
      }));
      items.sort((a, b) =>
        (b.receivedDate || "").localeCompare(a.receivedDate || "")
      );
      currentMonthIncomes = items;
      renderBudgetOverview();
    },
    (err) => {
      console.error("Error loading incomes:", err);
      showAlert(
        budgetAlert,
        "error",
        "Unable to load monthly income. Check Firestore rules."
      );
    }
  );
}

// Month Picker Change
showingMonthInput?.addEventListener("change", () => {
  if (!currentUser) return;
  const monthKey = showingMonthInput.value;
  if (!monthKey) return;

  if (!editingTxId) {
    txDateInput.value = getDefaultDateForMonth(monthKey);
  }
  if (!editingIncomeId) {
    incomeDateInput.value = getDefaultDateForMonth(monthKey);
  }
  if (!editingEmiId) {
    emiStartDateInput.value = getDefaultDateForMonth(monthKey);
  }

  subscribeToMonthData(currentUser.uid, monthKey);
  renderBudgetOverview();
});

// Create or Update Transaction
transactionForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!currentUser) return;

  const date = txDateInput.value;
  const description = txDescriptionInput.value.trim();
  const cost = parseFloat(txCostInput.value);
  const category = txCategoryInput.value.trim();
  const mode = txModeInput.value.trim();
  const account = txAccountInput.value.trim();
  const remarks = txRemarksInput.value.trim();

  if (
    !date ||
    !description ||
    isNaN(cost) ||
    cost <= 0 ||
    !category ||
    !mode ||
    !account
  ) {
    showAlert(
      txAlert,
      "error",
      "Please fill in Date, Description, Cost (> 0), Category, Mode, and Account."
    );
    return;
  }

  const monthKey = date.slice(0, 7);
  saveTxBtn.disabled = true;
  saveTxBtn.textContent = editingTxId ? "Updating..." : "Saving...";

  try {
    if (editingTxId) {
      const docRef = doc(
        db,
        "users",
        currentUser.uid,
        "transactions",
        editingTxId
      );
      await updateDoc(docRef, {
        date,
        monthKey,
        description,
        cost,
        category,
        mode,
        account,
        remarks,
        updatedAt: serverTimestamp()
      });
      showAlert(txAlert, "success", "Transaction updated.");
    } else {
      const colRef = collection(db, "users", currentUser.uid, "transactions");
      await addDoc(colRef, {
        date,
        monthKey,
        description,
        cost,
        category,
        mode,
        account,
        remarks,
        createdAt: serverTimestamp()
      });
      showAlert(txAlert, "success", "Transaction added.");
    }

    if (showingMonthInput.value !== monthKey) {
      showingMonthInput.value = monthKey;
      subscribeToMonthData(currentUser.uid, monthKey);
    }

    resetFormState();
  } catch (err) {
    console.error("Save error:", err);
    showAlert(
      txAlert,
      "error",
      "Failed to save transaction. Please try again."
    );
  } finally {
    saveTxBtn.disabled = false;
    saveTxBtn.textContent = editingTxId
      ? "Update transaction"
      : "Add transaction";
  }
});

// Edit & Delete Transaction Row Actions
txTableBody?.addEventListener("click", async (e) => {
  if (!currentUser) return;

  const editBtn = e.target.closest("[data-edit-id]");
  const deleteBtn = e.target.closest("[data-delete-id]");

  if (editBtn) {
    const id = editBtn.getAttribute("data-edit-id");
    const tx = currentMonthTransactions.find((item) => item.id === id);
    if (!tx) return;

    editingTxId = id;
    txDateInput.value = tx.date || "";
    txDescriptionInput.value = tx.description || "";
    txCostInput.value = tx.cost ?? "";
    txCategoryInput.value = tx.category || "Housing";
    txModeInput.value = tx.mode || "Cash";
    txAccountInput.value = tx.account || "";
    txRemarksInput.value = tx.remarks || "";

    saveTxBtn.textContent = "Update transaction";
    cancelEditBtn.classList.remove("hidden");
    txDescriptionInput.focus();
    return;
  }

  if (deleteBtn) {
    const id = deleteBtn.getAttribute("data-delete-id");
    if (!id) return;

    const confirmed = window.confirm("Delete this transaction?");
    if (!confirmed) return;

    try {
      await deleteDoc(
        doc(db, "users", currentUser.uid, "transactions", id)
      );
      if (editingTxId === id) {
        resetFormState();
      }
      showAlert(txAlert, "success", "Transaction deleted.");
    } catch (err) {
      console.error("Delete error:", err);
      showAlert(txAlert, "error", "Failed to delete transaction.");
    }
  }
});

// Auth State & Logout
onAuthStateChanged(auth, (user) => {
  if (!user) {
    if (unsubscribeTransactions) unsubscribeTransactions();
    if (unsubscribeIncomes) unsubscribeIncomes();
    if (unsubscribeEmis) unsubscribeEmis();
    window.location.href = "index.html";
    return;
  }

  currentUser = user;
  sidebarUserName.textContent = user.displayName || "Signed-in User";
  sidebarUserEmail.textContent = user.email || "";

  const monthKey = showingMonthInput.value || initialMonth;
  subscribeToUserEmis(user.uid);
  subscribeToMonthData(user.uid, monthKey);
});

logoutBtn?.addEventListener("click", async () => {
  try {
    await signOut(auth);
    window.location.href = "index.html";
  } catch (err) {
    console.error("Logout error:", err);
  }
});