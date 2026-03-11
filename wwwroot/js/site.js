const state = {
  token: localStorage.getItem('token') || '',
  username: localStorage.getItem('username') || '',
  roles: JSON.parse(localStorage.getItem('roles') || '[]'),
  editingBookingId: null,
  bookings: []
};

const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const adminRegisterForm = document.getElementById('adminRegisterForm');
const bookingForm = document.getElementById('bookingForm');
const authMessage = document.getElementById('authMessage');
const bookingMessage = document.getElementById('bookingMessage');
const bookingList = document.getElementById('bookingList');
const emptyState = document.getElementById('emptyState');
const welcomeText = document.getElementById('welcomeText');
const logoutBtn = document.getElementById('logoutBtn');
const cancelEditBtn = document.getElementById('cancelEditBtn');
const saveBookingBtn = document.getElementById('saveBookingBtn');
const adminFilters = document.getElementById('adminFilters');
const dashboardTitle = document.getElementById('dashboardTitle');

const summaryFields = {
  total: document.getElementById('totalBookings'),
  pending: document.getElementById('pendingBookings'),
  confirmed: document.getElementById('confirmedBookings'),
  cancelled: document.getElementById('cancelledBookings')
};

const fields = {
  bookingId: document.getElementById('bookingId'),
  facilityDescription: document.getElementById('facilityDescription'),
  bookingDateFrom: document.getElementById('bookingDateFrom'),
  bookingDateTo: document.getElementById('bookingDateTo'),
  bookingStatus: document.getElementById('bookingStatus')
};

const filterFields = {
  username: document.getElementById('filterUsername'),
  date: document.getElementById('filterDate'),
  status: document.getElementById('filterStatus'),
  location: document.getElementById('filterLocation')
};

function isAdmin() {
  return state.roles.includes('Admin');
}

function setMessage(element, text, isError = false) {
  element.textContent = text;
  element.style.color = isError ? '#ffb6c1' : '#8df0bf';
}

function clearMessages() {
  authMessage.textContent = '';
  bookingMessage.textContent = '';
}

function switchTab(tab) {
  document.querySelectorAll('.tab').forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
  loginForm.classList.toggle('hidden', tab !== 'login');
  registerForm.classList.toggle('hidden', tab !== 'register');
  adminRegisterForm.classList.toggle('hidden', tab !== 'admin-register');
}

async function api(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }

  const response = await fetch(path, { ...options, headers });
  const text = await response.text();
  let data = null;

  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    const message = data?.message || data?.title || data?.detail || 'Request failed.';
    throw new Error(message);
  }

  return data;
}

function getStatusClass(status) {
  const normalized = (status || 'Pending').toLowerCase();
  if (normalized === 'confirmed') return 'status-confirmed';
  if (normalized === 'cancelled') return 'status-cancelled';
  return 'status-pending';
}

function formatDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function toDateInputValue(value) {
  if (!value) return '';
  const date = new Date(value);

  if (!Number.isNaN(date.getTime())) {
    const pad = number => String(number).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  return String(value).slice(0, 16);
}

function toApiDateValue(value) {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  const pad = number => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function updateSummary(summary = {}) {
  summaryFields.total.textContent = summary.totalBookings || 0;
  summaryFields.pending.textContent = summary.pendingBookings || 0;
  summaryFields.confirmed.textContent = summary.confirmedBookings || 0;
  summaryFields.cancelled.textContent = summary.cancelledBookings || 0;
}

function buildFilterQuery() {
  const params = new URLSearchParams();

  if (filterFields.username.value.trim()) params.set('username', filterFields.username.value.trim());
  if (filterFields.date.value) params.set('date', filterFields.date.value);
  if (filterFields.status.value) params.set('status', filterFields.status.value);
  if (filterFields.location.value.trim()) params.set('location', filterFields.location.value.trim());

  const query = params.toString();
  return query ? `?${query}` : '';
}

function renderBookings() {
  bookingList.innerHTML = '';
  const loggedIn = !!state.token;
  const adminMode = loggedIn && isAdmin();

  bookingForm.classList.toggle('hidden', !loggedIn || adminMode);
  logoutBtn.classList.toggle('hidden', !loggedIn);
  adminFilters.classList.toggle('hidden', !adminMode);
  emptyState.classList.toggle('hidden', loggedIn && state.bookings.length > 0);

  if (!loggedIn) {
    emptyState.innerHTML = '<h3>No access yet</h3><p>Once you log in, your booking dashboard will appear here.</p>';
    welcomeText.textContent = 'Please log in to start managing bookings.';
    dashboardTitle.textContent = 'Booking Dashboard';
    return;
  }

  if (adminMode) {
    dashboardTitle.textContent = 'Admin Dashboard';
    welcomeText.textContent = `Welcome, ${state.username}. You can view every booking and filter by username, date, status, and location.`;
  } else {
    dashboardTitle.textContent = 'Booking Dashboard';
    welcomeText.textContent = `Welcome, ${state.username}. You can create, update, and delete your bookings below.`;
  }

  if (state.bookings.length === 0) {
    emptyState.classList.remove('hidden');
    emptyState.innerHTML = adminMode
      ? '<h3>No bookings found</h3><p>Try changing the filters or wait until users create bookings.</p>'
      : '<h3>No bookings yet</h3><p>Create your first booking using the form above.</p>';
    return;
  }

  emptyState.classList.add('hidden');

  state.bookings.forEach(booking => {
    const status = booking.bookingStatus || 'Pending';
    const card = document.createElement('article');
    card.className = 'booking-card';
    card.innerHTML = `
      <div class="booking-card-header">
        <div>
          <h3 class="booking-title">${booking.facilityDescription}</h3>
          <p class="booking-meta"><strong>User:</strong> ${booking.bookedBy}</p>
          <p class="booking-meta"><strong>Status:</strong> ${status}</p>
        </div>
        <span class="status-pill ${getStatusClass(status)}">${status}</span>
      </div>
      <p class="booking-meta"><strong>Location:</strong> ${booking.facilityDescription}</p>
      <p class="booking-meta"><strong>From:</strong> ${formatDate(booking.bookingDateFrom)}</p>
      <p class="booking-meta"><strong>To:</strong> ${formatDate(booking.bookingDateTo)}</p>
      <div class="booking-actions">
        ${adminMode ? '' : `<button class="small-btn edit-btn" data-edit="${booking.id}">Edit</button>
        <button class="small-btn delete-btn" data-delete="${booking.id}">Delete</button>`}
      </div>
    `;
    bookingList.appendChild(card);
  });
}

function resetBookingForm() {
  bookingForm.reset();
  state.editingBookingId = null;
  fields.bookingId.value = '';
  fields.bookingStatus.value = 'Pending';
  saveBookingBtn.textContent = 'Save Booking';
  cancelEditBtn.classList.add('hidden');
}

function clearFilters() {
  filterFields.username.value = '';
  filterFields.date.value = '';
  filterFields.status.value = '';
  filterFields.location.value = '';
}

async function loadSummary() {
  if (!state.token) {
    updateSummary();
    return;
  }

  try {
    const summary = await api('/api/Booking/summary');
    updateSummary(summary);
  } catch (error) {
    setMessage(bookingMessage, error.message, true);
  }
}

async function loadBookings() {
  if (!state.token) {
    state.bookings = [];
    renderBookings();
    updateSummary();
    return;
  }

  try {
    const endpoint = isAdmin() ? `/api/Booking/all${buildFilterQuery()}` : '/api/Booking/mine';
    const bookings = await api(endpoint);
    state.bookings = bookings;
    renderBookings();
    await loadSummary();
  } catch (error) {
    setMessage(bookingMessage, error.message, true);
  }
}

async function login(event) {
  event.preventDefault();
  clearMessages();

  try {
    const payload = {
      username: document.getElementById('loginUsername').value.trim(),
      password: document.getElementById('loginPassword').value
    };

    const result = await api('/api/Authenticate/login', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    state.token = result.token;
    state.username = result.username || payload.username;
    state.roles = Array.isArray(result.roles) ? result.roles : [];
    localStorage.setItem('token', state.token);
    localStorage.setItem('username', state.username);
    localStorage.setItem('roles', JSON.stringify(state.roles));

    setMessage(authMessage, isAdmin() ? 'Admin login successful.' : 'Login successful.');
    loginForm.reset();
    resetBookingForm();
    clearFilters();
    await loadBookings();
  } catch (error) {
    setMessage(authMessage, error.message, true);
  }
}

async function register(event) {
  event.preventDefault();
  clearMessages();

  try {
    const payload = {
      email: document.getElementById('registerEmail').value.trim(),
      username: document.getElementById('registerUsername').value.trim(),
      password: document.getElementById('registerPassword').value
    };

    const result = await api('/api/Authenticate/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    setMessage(authMessage, result.message || 'User account created successfully.');
    registerForm.reset();
    switchTab('login');
  } catch (error) {
    setMessage(authMessage, error.message, true);
  }
}

async function registerAdmin(event) {
  event.preventDefault();
  clearMessages();

  try {
    const payload = {
      email: document.getElementById('adminRegisterEmail').value.trim(),
      username: document.getElementById('adminRegisterUsername').value.trim(),
      password: document.getElementById('adminRegisterPassword').value
    };

    const result = await api('/api/Authenticate/register-admin', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    setMessage(authMessage, result.message || 'Admin account created successfully.');
    adminRegisterForm.reset();
    switchTab('login');
  } catch (error) {
    setMessage(authMessage, error.message, true);
  }
}

async function saveBooking(event) {
  event.preventDefault();
  clearMessages();

  const startValue = fields.bookingDateFrom.value;
  const endValue = fields.bookingDateTo.value;
  const startDate = new Date(startValue);
  const endDate = new Date(endValue);

  if (!startValue || !endValue || Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    setMessage(bookingMessage, 'Please enter a valid booking date and time.', true);
    return;
  }

  if (startDate >= endDate) {
    setMessage(bookingMessage, 'End date and time must be later than the start date and time.', true);
    return;
  }

  const payload = {
    facilityDescription: fields.facilityDescription.value.trim(),
    bookingDateFrom: toApiDateValue(startValue),
    bookingDateTo: toApiDateValue(endValue),
    bookingStatus: fields.bookingStatus.value || 'Pending'
  };

  try {
    if (state.editingBookingId) {
      await api(`/api/Booking/${state.editingBookingId}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      setMessage(bookingMessage, 'Booking updated successfully.');
    } else {
      await api('/api/Booking', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      setMessage(bookingMessage, 'Booking created successfully.');
    }

    resetBookingForm();
    await loadBookings();
  } catch (error) {
    setMessage(bookingMessage, error.message, true);
  }
}

function startEdit(id) {
  const booking = state.bookings.find(item => item.id === id);
  if (!booking) return;

  state.editingBookingId = id;
  fields.bookingId.value = id;
  fields.facilityDescription.value = booking.facilityDescription || '';
  fields.bookingDateFrom.value = toDateInputValue(booking.bookingDateFrom);
  fields.bookingDateTo.value = toDateInputValue(booking.bookingDateTo);
  fields.bookingStatus.value = booking.bookingStatus || 'Pending';
  saveBookingBtn.textContent = 'Update Booking';
  cancelEditBtn.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function removeBooking(id) {
  clearMessages();

  try {
    await api(`/api/Booking/${id}`, { method: 'DELETE' });
    setMessage(bookingMessage, 'Booking deleted successfully.');
    if (state.editingBookingId === id) {
      resetBookingForm();
    }

    await loadBookings();
  } catch (error) {
    setMessage(bookingMessage, error.message, true);
  }
}

function logout() {
  state.token = '';
  state.username = '';
  state.roles = [];
  state.bookings = [];
  localStorage.removeItem('token');
  localStorage.removeItem('username');
  localStorage.removeItem('roles');
  resetBookingForm();
  clearFilters();
  clearMessages();
  renderBookings();
  updateSummary();
  setMessage(authMessage, 'You have logged out.');
}

document.querySelectorAll('.tab').forEach(button => {
  button.addEventListener('click', () => {
    clearMessages();
    switchTab(button.dataset.tab);
  });
});

loginForm.addEventListener('submit', login);
registerForm.addEventListener('submit', register);
adminRegisterForm.addEventListener('submit', registerAdmin);
bookingForm.addEventListener('submit', saveBooking);
logoutBtn.addEventListener('click', logout);
cancelEditBtn.addEventListener('click', resetBookingForm);
document.getElementById('applyFiltersBtn').addEventListener('click', loadBookings);
document.getElementById('clearFiltersBtn').addEventListener('click', async () => {
  clearFilters();
  await loadBookings();
});

bookingList.addEventListener('click', event => {
  const editId = event.target.getAttribute('data-edit');
  const deleteId = event.target.getAttribute('data-delete');

  if (editId) {
    startEdit(Number(editId));
  }

  if (deleteId) {
    removeBooking(Number(deleteId));
  }
});

renderBookings();
loadBookings();
