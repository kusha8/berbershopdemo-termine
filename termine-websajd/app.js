const API_BASE = "/.netlify/functions/bookings";

const barberButtons = document.getElementById("barberButtons");
const barberButtonList = document.querySelectorAll(".barber-btn");
const datePicker = document.getElementById("datePicker");
const slotsDiv = document.getElementById("slots");
const formArea = document.getElementById("formArea");
const availabilitySection = document.getElementById("availabilitySection");
const pickBarberHint = document.getElementById("pickBarberHint");

const nameInput = document.getElementById("name");
const phoneInput = document.getElementById("phone");
const bookBtn = document.getElementById("bookBtn");

let selectedSlot = null;
let selectedBarber = "";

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

function setTodayDate() {
  const t = new Date();
  const y = t.getFullYear();
  const m = String(t.getMonth() + 1).padStart(2, "0");
  const d = String(t.getDate()).padStart(2, "0");
  const today = `${y}-${m}-${d}`;
  datePicker.value = today;
  datePicker.min = today;
}
setTodayDate();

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

async function fetchBookedSlots(barber, date) {
  const url = buildApiUrl({ barber, date });
  const res = await fetch(url);

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || "Load failed");
  }

  const data = await res.json();
  return data.map(row => row.time).filter(Boolean);
}

async function createBooking(booking) {
  const res = await fetch(API_BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(booking)
  });

  if (res.status === 409) {
    throw new Error("Slot already booked");
  }

  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || "Save failed");
  }
}

function resetSelection() {
  selectedSlot = null;
  formArea.classList.add("hidden");
  slotsDiv.classList.remove("only-selected");
}

function showAvailability(show) {
  if (show) {
    availabilitySection.classList.remove("hidden");
    pickBarberHint.classList.add("hidden");
  } else {
    availabilitySection.classList.add("hidden");
    pickBarberHint.classList.remove("hidden");
  }
}

async function loadSlots() {
  if (!selectedBarber) {
    slotsDiv.innerHTML = "";
    resetSelection();
    return;
  }

  const allSlots = generateSlots();
  slotsDiv.innerHTML = "<div class=\"hint\">Duke u ngarkuar oraret...</div>";
  resetSelection();

  let booked = [];
  try {
    booked = await fetchBookedSlots(selectedBarber, datePicker.value);
  } catch (err) {
    slotsDiv.innerHTML = "<div class=\"hint\">Nuk u lidh me serverin. Provo perseri.</div>";
    return;
  }

  const bookedSet = new Set(booked);
  slotsDiv.innerHTML = "";

  allSlots.forEach(time => {
    const div = document.createElement("div");
    div.classList.add("slot");

    if (bookedSet.has(time)) {
      div.classList.add("booked");
      div.textContent = time;
    } else {
      div.classList.add("free");
      div.textContent = time;
      div.onclick = () => selectSlot(div, time);
    }

    slotsDiv.appendChild(div);
  });
}

function selectSlot(div, time) {
  document.querySelectorAll(".slot").forEach(s => s.classList.remove("selected"));
  div.classList.add("selected");
  slotsDiv.classList.add("only-selected");

  selectedSlot = time;
  formArea.classList.remove("hidden");
}

bookBtn.onclick = async () => {
  const name = nameInput.value.trim();
  const phone = phoneInput.value.trim();

  if (!name || !phone || !selectedSlot || !selectedBarber) {
    alert("Ploteso te gjitha fushat!");
    return;
  }

  bookBtn.disabled = true;

  try {
    await createBooking({
      barber: selectedBarber,
      date: datePicker.value,
      time: selectedSlot,
      name,
      phone
    });

    alert("Termini u rezervua me sukses!");

    nameInput.value = "";
    phoneInput.value = "";
    await loadSlots();
  } catch (err) {
    alert("Ky orar u zen ose ka gabim ne server.");
    await loadSlots();
  } finally {
    bookBtn.disabled = false;
  }
};

phoneInput.addEventListener("input", () => {
  const digits = phoneInput.value.replace(/\D/g, "").slice(0, 9);
  const p1 = digits.slice(0, 3);
  const p2 = digits.slice(3, 6);
  const p3 = digits.slice(6, 9);
  let formatted = p1;
  if (p2) formatted += ` ${p2}`;
  if (p3) formatted += ` ${p3}`;
  phoneInput.value = formatted;
});

function selectBarber(barberName) {
  selectedBarber = barberName;
  barberButtonList.forEach(btn => {
    btn.classList.toggle("active", btn.dataset.barber === barberName);
  });
  showAvailability(true);
  loadSlots();
}

barberButtonList.forEach(btn => {
  btn.addEventListener("click", () => selectBarber(btn.dataset.barber));
});

datePicker.addEventListener("change", loadSlots);

showAvailability(false);
