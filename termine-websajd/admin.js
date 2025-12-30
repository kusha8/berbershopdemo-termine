const API_BASE = "/.netlify/functions/bookings";
const ADMIN_PASSWORD = "12345";
const BARBERS = ["Ardit", "Flamur", "Trim"];
const BLOCK_NAME = "__BLOCKED__";
const BLOCK_PHONE = "ADMIN_BLOCK";

const adminPass = document.getElementById("adminPass");
const adminLoginBtn = document.getElementById("adminLoginBtn");
const loginPanel = document.getElementById("loginPanel");
const adminPanel = document.getElementById("adminPanel");
const adminTableBody = document.getElementById("adminTableBody");
const adminStatus = document.getElementById("adminStatus");
const refreshBtn = document.getElementById("refreshBtn");
const filterDate = document.getElementById("filterDate");
const blockBarber = document.getElementById("blockBarber");
const blockDate = document.getElementById("blockDate");
const loadBlockSlotsBtn = document.getElementById("loadBlockSlotsBtn");
const blockDayBtn = document.getElementById("blockDayBtn");
const blockSlots = document.getElementById("blockSlots");
const blockStatus = document.getElementById("blockStatus");

function buildApiUrl(params) {
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value) {
      search.append(key, value);
    }
  });
  const query = search.toString();
  return query ? `${API_BASE}?${query}` : API_BASE;
}

async function fetchBookings(params) {
  const url = buildApiUrl(params);
  const res = await fetch(url);

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || "Load failed");
  }

  return await res.json();
}

function showStatus(message) {
  adminStatus.textContent = message;
  adminStatus.classList.remove("hidden");
}

function hideStatus() {
  adminStatus.textContent = "";
  adminStatus.classList.add("hidden");
}

function showBlockStatus(message) {
  blockStatus.textContent = message;
  blockStatus.classList.remove("hidden");
}

function hideBlockStatus() {
  blockStatus.textContent = "";
  blockStatus.classList.add("hidden");
}

function setTodayDate(input, setMin) {
  const t = new Date();
  const y = t.getFullYear();
  const m = String(t.getMonth() + 1).padStart(2, "0");
  const d = String(t.getDate()).padStart(2, "0");
  const today = `${y}-${m}-${d}`;
  input.value = today;
  if (setMin) {
    input.min = today;
  }
}

function generateSlots() {
  const slots = [];
  const start = 10 * 60;
  const end = 20 * 60;
  const step = 30;
  const breakStart = 13 * 60 + 10;
  const breakEnd = 13 * 60 + 50;

  for (let t = start; t <= end; t += step) {
    if (t >= breakStart && t < breakEnd) continue;

    const hh = String(Math.floor(t / 60)).padStart(2, "0");
    const mm = String(t % 60).padStart(2, "0");
    slots.push(`${hh}:${mm}`);
  }
  return slots;
}

function populateBarbers() {
  blockBarber.innerHTML = "<option value=\"\">Zgjedh berberin</option>";
  BARBERS.forEach(barber => {
    const option = document.createElement("option");
    option.value = barber;
    option.textContent = barber;
    blockBarber.appendChild(option);
  });
}

function isBlockedRow(row) {
  return row && row.name === BLOCK_NAME && row.phone === BLOCK_PHONE;
}

function normalizeDateString(value) {
  if (!value) {
    return "";
  }

  const text = String(value).trim();
  if (!text) {
    return "";
  }

  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const slashMatch = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const mm = slashMatch[1].padStart(2, "0");
    const dd = slashMatch[2].padStart(2, "0");
    return `${slashMatch[3]}-${mm}-${dd}`;
  }

  return text;
}

function toMinutes(time) {
  if (!time) {
    return null;
  }

  const parts = String(time).split(":");
  if (parts.length < 2) {
    return null;
  }

  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);

  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) {
    return null;
  }

  return hours * 60 + minutes;
}

function isBlockedDayRow(row) {
  if (!row) {
    return false;
  }

  if (row.isBlockedDay === true) {
    return true;
  }

  if (isBlockedRow(row)) {
    return true;
  }

  const text = [row.text, row.label, row.name].find(value => typeof value === "string");
  return text ? text.toLowerCase().includes("dita e bllokuar") : false;
}

function sortAppointmentsBySelectedDateFirst(items, selectedDate) {
  const targetDate = normalizeDateString(selectedDate);
  const list = items.slice();

  list.sort((a, b) => {
    const aDate = normalizeDateString(a && a.date);
    const bDate = normalizeDateString(b && b.date);
    const aIsTarget = targetDate && aDate === targetDate;
    const bIsTarget = targetDate && bDate === targetDate;

    if (aIsTarget !== bIsTarget) {
      return aIsTarget ? -1 : 1;
    }

    if (aDate !== bDate) {
      if (!aDate) return 1;
      if (!bDate) return -1;
      return aDate < bDate ? -1 : 1;
    }

    const aBlocked = isBlockedDayRow(a);
    const bBlocked = isBlockedDayRow(b);

    if (aBlocked !== bBlocked) {
      return aBlocked ? 1 : -1;
    }

    const aMinutes = toMinutes(a && a.time);
    const bMinutes = toMinutes(b && b.time);

    if (aMinutes == null && bMinutes == null) {
      return 0;
    }
    if (aMinutes == null) {
      return 1;
    }
    if (bMinutes == null) {
      return -1;
    }
    return aMinutes - bMinutes;
  });

  return list;
}

async function fetchBookingsFor(barber, date) {
  return await fetchBookings({ barber, date });
}

async function createBlocks(blocks) {
  const res = await fetch(API_BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(blocks)
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || "Save failed");
  }
}

async function deleteBlock(row) {
  const res = await fetch(API_BASE, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(row)
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || "Delete failed");
  }
}

function renderBlockSlots(rows) {
  const byTime = new Map();
  rows.forEach(row => {
    if (row.time) {
      byTime.set(row.time, row);
    }
  });

  blockSlots.innerHTML = "";

  generateSlots().forEach(time => {
    const slotEl = document.createElement("div");
    const row = byTime.get(time);
    slotEl.classList.add("slot");
    slotEl.textContent = time;

    if (row) {
      if (isBlockedRow(row)) {
        slotEl.classList.add("blocked");
        slotEl.onclick = () => unblockSlot(row);
      } else {
        slotEl.classList.add("booked");
      }
    } else {
      slotEl.classList.add("free");
      slotEl.onclick = () => blockSlot(time);
    }

    blockSlots.appendChild(slotEl);
  });
}

async function loadBlockSlots() {
  hideBlockStatus();

  const barber = blockBarber.value;
  const date = blockDate.value;

  if (!barber || !date) {
    showBlockStatus("Zgjedh berberin dhe daten.");
    return;
  }

  blockSlots.innerHTML = "<div class=\"hint\">Duke u ngarkuar oraret...</div>";

  try {
    const rows = await fetchBookingsFor(barber, date);
    renderBlockSlots(rows);
  } catch (err) {
    blockSlots.innerHTML = "";
    showBlockStatus("Nuk u lidh me serverin.");
  }
}

async function blockSlot(time) {
  hideBlockStatus();

  const barber = blockBarber.value;
  const date = blockDate.value;

  if (!barber || !date) {
    showBlockStatus("Zgjedh berberin dhe daten.");
    return;
  }

  try {
    await createBlocks([
      {
        barber,
        date,
        time,
        name: BLOCK_NAME,
        phone: BLOCK_PHONE
      }
    ]);
    showBlockStatus(`Ora ${time} u bllokua.`);
  } catch (err) {
    showBlockStatus("Ky orar eshte i zene ose nuk u bllokua.");
  }

  loadBlockSlots();
  loadBookings();
}

async function unblockSlot(row) {
  hideBlockStatus();

  try {
    await deleteBlock(row);
    showBlockStatus(`Ora ${row.time} u zhbllokua.`);
  } catch (err) {
    showBlockStatus("Nuk u zhbllokua orari.");
  }

  loadBlockSlots();
  loadBookings();
}

async function blockWholeDay() {
  hideBlockStatus();

  const barber = blockBarber.value;
  const date = blockDate.value;

  if (!barber || !date) {
    showBlockStatus("Zgjedh berberin dhe daten.");
    return;
  }

  try {
    const rows = await fetchBookingsFor(barber, date);
    const existing = new Set(rows.map(row => row.time));
    const blocks = generateSlots()
      .filter(time => !existing.has(time))
      .map(time => ({
        barber,
        date,
        time,
        name: BLOCK_NAME,
        phone: BLOCK_PHONE
      }));

    if (!blocks.length) {
      showBlockStatus("Nuk ka orare te lira per bllokim.");
      return;
    }

    await createBlocks(blocks);
    showBlockStatus(`U bllokuan ${blocks.length} orare.`);
    loadBlockSlots();
    loadBookings();
  } catch (err) {
    showBlockStatus("Nuk u bllokua dita.");
  }
}

async function loadBookings() {
  hideStatus();
  adminTableBody.innerHTML = "";

  const params = {};
  if (filterDate.value) {
    params.date = filterDate.value;
  }

  let data = [];
  try {
    data = await fetchBookings(params);
  } catch (err) {
    showStatus("Nuk u lidh me serverin.");
    return;
  }

  const sorted = sortAppointmentsBySelectedDateFirst(data, blockDate.value);
  const visibleRows = sorted.filter(row => !isBlockedRow(row));

  if (!visibleRows.length) {
    adminTableBody.innerHTML = "<tr><td colspan=\"5\">Ska rezervime.</td></tr>";
    return;
  }

  const rows = visibleRows.map(row => `
    <tr>
      <td>${row.date || ""}</td>
      <td>${row.time || ""}</td>
      <td>${row.barber || ""}</td>
      <td>${row.name || ""}</td>
      <td>${row.phone || ""}</td>
    </tr>
  `);

  adminTableBody.innerHTML = rows.join("");
}

adminLoginBtn.onclick = () => {
  if (adminPass.value !== ADMIN_PASSWORD) {
    showStatus("Fjalekalim i gabuar.");
    return;
  }

  hideStatus();
  loginPanel.classList.add("hidden");
  adminPanel.classList.remove("hidden");
  loadBookings();
};

refreshBtn.onclick = loadBookings;

populateBarbers();
setTodayDate(blockDate, true);

loadBlockSlotsBtn.onclick = () => {
  loadBlockSlots();
  loadBookings();
};
blockDayBtn.onclick = blockWholeDay;

blockBarber.onchange = () => {
  if (blockDate.value) {
    loadBlockSlots();
  }
};

blockDate.onchange = () => {
  if (blockBarber.value) {
    loadBlockSlots();
  }
  loadBookings();
};
