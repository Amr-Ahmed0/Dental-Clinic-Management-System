// ============================================================
    //  CONFIG
    // ============================================================
    const API = 'http://localhost:5000/api';

    // ============================================================
    //  AUTH STATE
    // ============================================================
    let authToken = localStorage.getItem('dental_token') || null;
    let currentUser = JSON.parse(localStorage.getItem('dental_user') || 'null');

    function getAuthHeaders() {
        return {
            'Content-Type': 'application/json',
            ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {}),
        };
    }

    function isAuthenticated() { return !!authToken; }

    // ─── Role helpers ──────────────────────────────────────────
    function getUserRole() {
        return ((currentUser && (currentUser.role || currentUser.Role)) || '').toLowerCase();
    }
    function isAdmin()   { return getUserRole() === 'admin'; }
    function isDoctor()  { return getUserRole() === 'doctor'; }
    function isPatient() { return getUserRole() === 'patient'; }

    // Pages each role may access
    const ROLE_PAGES = {
        admin:   ['dashboard', 'patients', 'doctors', 'appointments', 'payments'],
        doctor:  ['dashboard', 'patients', 'appointments', 'payments'],
        patient: ['dashboard', 'appointments', 'payments'],
    };

    function canAccessPage(pageId) {
        if (!isAuthenticated()) return pageId === 'login';
        const allowed = ROLE_PAGES[getUserRole()] || [];
        return allowed.includes(pageId);
    }

    // Build dynamic welcome message
    function getWelcomeName() {
        if (!currentUser) return 'User';
        const fullName = currentUser.name || currentUser.Name || 'User';
        const firstName = fullName.split(' ')[0];
        if (isAdmin())   return 'Admin ' + firstName;
        if (isDoctor())  return 'Dr. ' + firstName;
        return firstName; // patient — just first name
    }

    function saveAuth(token, user) {
        authToken = token;
        currentUser = user;
        localStorage.setItem('dental_token', token);
        localStorage.setItem('dental_user', JSON.stringify(user));
    }

    function clearAuth() {
        authToken = null;
        currentUser = null;
        localStorage.removeItem('dental_token');
        localStorage.removeItem('dental_user');
    }

    function updateSidebarUser() {
        const userEl    = document.getElementById('sidebarUser');
        const avatarEl  = document.getElementById('sidebarUserAvatar');
        const nameEl    = document.getElementById('sidebarUserName');
        const roleEl    = document.getElementById('sidebarUserRole');
        const logoutBtn = document.getElementById('logoutBtn');
        if (isAuthenticated() && currentUser) {
            userEl.style.display    = 'flex';
            logoutBtn.style.display = 'flex';
            nameEl.textContent   = getWelcomeName();
            roleEl.textContent   = getUserRole();
            avatarEl.textContent = (currentUser.name || currentUser.Name || 'U')[0].toUpperCase();
            // Role-based nav visibility
            applyRoleNavVisibility();
        } else {
            userEl.style.display    = 'none';
            logoutBtn.style.display = 'none';
        }
    }

    function applyRoleNavVisibility() {
        const role = getUserRole();
        const allowed = ROLE_PAGES[role] || [];
        document.querySelectorAll('.nav-item[data-page]').forEach(btn => {
            const page = btn.getAttribute('data-page');
            btn.style.display = allowed.includes(page) ? '' : 'none';
        });
    }

    function updateWelcomeBanner() {
        const h2 = document.getElementById('welcomeMsg');
        if (h2) h2.textContent = 'Welcome back, ' + getWelcomeName();
    }

    // ============================================================
    //  HELPERS
    // ============================================================
    async function apiFetch(path, options = {}) {
        const res = await fetch(API + path, {
            headers: getAuthHeaders(),
            ...options,
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
            // Token expired or invalid — redirect to login
            clearAuth();
            updateSidebarUser();
            showPage('login');
            throw new Error('Session expired. Please log in again.');
        }
        if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
        return data;
    }

    function toast(msg, isError = false) {
        const el = document.createElement('div');
        el.textContent = msg;
        Object.assign(el.style, {
            position:'fixed', bottom:'1.5rem', right:'1.5rem',
            background: isError ? '#ef4444' : '#10b981',
            color:'#fff', padding:'.75rem 1.25rem',
            borderRadius:'0.5rem', zIndex:9999,
            boxShadow:'0 4px 12px rgba(0,0,0,.15)',
            fontSize:'.9rem', maxWidth:'320px',
        });
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 3500);
    }

    function statusBadge(status) {
        const map = {
            Confirmed: 'confirmed', Scheduled: 'pending',
            Completed: 'completed', Cancelled: 'danger',
            Paid: 'confirmed', Unpaid: 'pending', Partial: 'pending',
            'No-Show': 'danger',
        };
        const cls = map[status] || 'pending';
        return `<span class="status ${cls}">${status}</span>`;
    }

    function toggleForm(id) {
        const el = document.getElementById(id);
        el.style.display = el.style.display === 'none' ? 'block' : 'none';
    }

    // ============================================================
    //  PAGE NAVIGATION + PROTECTED ROUTES
    // ============================================================
    const PUBLIC_PAGES = ['login'];

    function showPage(pageId) {
        // Protect all non-login pages
        if (!PUBLIC_PAGES.includes(pageId) && !isAuthenticated()) {
            showPage('login');
            return;
        }
        // Prevent authenticated users from seeing the login page
        if (pageId === 'login' && isAuthenticated()) {
            // Redirect based on role
            const role = getUserRole();
            showPage('dashboard');
            return;
        }
        // Role-based access control
        if (isAuthenticated() && !PUBLIC_PAGES.includes(pageId) && !canAccessPage(pageId)) {
            alert('Access denied: your role does not allow access to this page.');
            showPage('dashboard');
            return;
        }

        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
        document.getElementById(pageId).classList.add('active');
        const btn = document.querySelector(`.nav-item[data-page="${pageId}"]`);
        if (btn) btn.classList.add('active');
        if (window.innerWidth <= 767) closeSidebar();
        window.scrollTo({ top: 0, behavior: 'smooth' });

        // Lazy-load page data
        if (pageId === 'dashboard')    { loadDashboardStats(); loadTodayAppointments(); }
        if (pageId === 'patients')     loadPatients();
        if (pageId === 'doctors')      loadDoctors();
        if (pageId === 'appointments') { loadAppointments(); populateApptDropdowns(); }
        if (pageId === 'payments')     { loadInvoices(); loadPayments(); loadPaymentStats(); populatePaymentInvoiceDropdown(); }
    }

    // ============================================================
    //  AUTH — LOGIN
    // ============================================================
    function switchAuthTab(tab) {
        const loginForm = document.getElementById('loginForm');
        const regForm   = document.getElementById('registerForm');
        const tabLogin  = document.getElementById('tabLogin');
        const tabReg    = document.getElementById('tabRegister');
        if (tab === 'login') {
            loginForm.style.display = 'block';
            regForm.style.display   = 'none';
            tabLogin.classList.add('active');
            tabReg.classList.remove('active');
        } else {
            loginForm.style.display = 'none';
            regForm.style.display   = 'block';
            tabLogin.classList.remove('active');
            tabReg.classList.add('active');
        }
        // Clear errors
        ['loginEmailErr','loginPasswordErr','loginError','regNameErr','regEmailErr','regRoleErr','regPasswordErr','regConfirmErr','registerError']
            .forEach(id => { const el = document.getElementById(id); if (el) el.textContent = ''; });
    }

    function togglePwd(inputId, btn) {
        const input = document.getElementById(inputId);
        input.type = input.type === 'password' ? 'text' : 'password';
    }

    async function handleLogin(e) {
        e.preventDefault();
        const email    = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;
        const errEl    = document.getElementById('loginError');
        const btn      = document.getElementById('loginSubmitBtn');
        const btnText  = document.getElementById('loginBtnText');
        const spinner  = document.getElementById('loginSpinner');

        errEl.textContent = '';

        // Basic client-side validation
        let valid = true;
        if (!email) { document.getElementById('loginEmailErr').textContent = 'Email is required'; valid = false; }
        if (!password) { document.getElementById('loginPasswordErr').textContent = 'Password is required'; valid = false; }
        if (!valid) return;

        btn.disabled = true; btnText.textContent = 'Signing in…'; spinner.style.display = 'inline';
        try {
            const res = await fetch(API + '/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.message || 'Login failed');

            saveAuth(data.token, data.user);
            updateSidebarUser();
            updateWelcomeBanner();
            toast('Welcome back, ' + getWelcomeName() + '! 👋');
            document.getElementById('loginForm').reset();
            showPage('dashboard');
        } catch (err) {
            errEl.textContent = err.message;
        } finally {
            btn.disabled = false; btnText.textContent = 'Login'; spinner.style.display = 'none';
        }
    }

    async function handleRegister(e) {
        e.preventDefault();
        const name     = document.getElementById('regName').value.trim();
        const email    = document.getElementById('regEmail').value.trim();
        const role     = document.getElementById('regRole').value;
        const password = document.getElementById('regPassword').value;
        const confirm  = document.getElementById('regConfirm').value;
        const errEl    = document.getElementById('registerError');
        const btn      = document.getElementById('registerSubmitBtn');
        const btnText  = document.getElementById('registerBtnText');
        const spinner  = document.getElementById('registerSpinner');

        errEl.textContent = '';
        ['regNameErr','regEmailErr','regPasswordErr','regConfirmErr'].forEach(id => document.getElementById(id).textContent = '');

        let valid = true;
        if (!name)    { document.getElementById('regNameErr').textContent = 'Name is required'; valid = false; }
        if (!email)   { document.getElementById('regEmailErr').textContent = 'Email is required'; valid = false; }
        if (!password || password.length < 6) { document.getElementById('regPasswordErr').textContent = 'Password must be at least 6 characters'; valid = false; }
        if (password !== confirm) { document.getElementById('regConfirmErr').textContent = 'Passwords do not match'; valid = false; }
        if (!valid) return;

        btn.disabled = true; btnText.textContent = 'Creating…'; spinner.style.display = 'inline';
        try {
            const res = await fetch(API + '/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, email, password, confirmPassword: confirm, role }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.message || 'Registration failed');

            saveAuth(data.token, data.user);
            updateSidebarUser();
            updateWelcomeBanner();
            toast('Account created! Welcome, ' + getWelcomeName() + '! 🎉');
            document.getElementById('registerForm').reset();
            showPage('dashboard');
        } catch (err) {
            errEl.textContent = err.message;
        } finally {
            btn.disabled = false; btnText.textContent = 'Create Account'; spinner.style.display = 'none';
        }
    }

    function handleLogout() {
        if (!confirm('Are you sure you want to logout?')) return;
        clearAuth();
        updateSidebarUser();
        toast('Logged out successfully.');
        showPage('login');
    }

    // ============================================================
    //  DASHBOARD
    // ============================================================
    async function loadDashboardStats() {
        try {
            const s = await apiFetch('/dashboard/stats');
            document.getElementById('stat-patients').textContent     = s.totalPatients;
            document.getElementById('stat-doctors').textContent      = s.totalDoctors;
            document.getElementById('stat-appointments').textContent = s.totalAppointments;
            document.getElementById('stat-revenue').textContent      = '$' + Number(s.totalRevenue).toLocaleString();
            document.getElementById('stat-visits').textContent       = s.totalVisits;
            document.getElementById('stat-invoices').textContent     = s.totalInvoices;
            if (document.getElementById('pay-revenue'))
                document.getElementById('pay-revenue').textContent   = '$' + Number(s.totalRevenue).toLocaleString();
            document.getElementById('apiStatus').textContent  = '✅ Connected';
            document.getElementById('dbStatus').textContent   = '✅ Online';
        } catch (e) {
            document.getElementById('apiStatus').textContent = '❌ ' + e.message;
            document.getElementById('dbStatus').textContent  = '❌ Check connection';
        }
    }

    async function loadTodayAppointments() {
        const container = document.getElementById('todayAppointments');
        try {
            const list = await apiFetch('/dashboard/today-appointments');
            if (!list.length) {
                container.innerHTML = '<p style="text-align:center;color:var(--gray-400);padding:1rem;">No appointments today.</p>';
                return;
            }
            container.innerHTML = list.map(a => `
                <div class="appointment-item">
                    <div class="appointment-time">${a.Appointment_Time}</div>
                    <div class="appointment-info">
                        <strong>${a.Patient_Name}</strong>
                        <span>${a.Doctor_Name}${a.Reason ? ' — ' + a.Reason : ''}</span>
                    </div>
                    ${statusBadge(a.Status)}
                </div>
            `).join('');
        } catch (e) {
            container.innerHTML = `<p style="color:var(--danger);text-align:center;">${e.message}</p>`;
        }
    }

    // ============================================================
    //  PATIENTS
    // ============================================================
    async function loadPatients() {
        const tbody = document.getElementById('patientsBody');
        try {
            const list = await apiFetch('/patients');
            if (!list.length) {
                tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--gray-400);">No patients found.</td></tr>';
                return;
            }
            tbody.innerHTML = list.map(p => `
                <tr>
                    <td>${p.Patient_ID}</td>
                    <td>${p.First_Name}</td>
                    <td>${p.Last_Name}</td>
                    <td>${p.Gender || '—'}</td>
                    <td>${p.Phone || '—'}</td>
                    <td>${p.Email || '—'}</td>
                    <td>
                        <button class="delete-btn" onclick="deletePatient(${p.Patient_ID})">Delete</button>
                    </td>
                </tr>
            `).join('');
        } catch (e) {
            tbody.innerHTML = `<tr><td colspan="7" style="color:var(--danger);text-align:center;">${e.message}</td></tr>`;
        }
    }

    async function submitPatient(e) {
        e.preventDefault();
        const msg = document.getElementById('patientFormMsg');
        msg.textContent = '';
        try {
            await apiFetch('/patients', {
                method: 'POST',
                body: JSON.stringify({
                    firstName:     document.getElementById('firstName').value,
                    lastName:      document.getElementById('lastName').value,
                    gender:        document.getElementById('gender').value || null,
                    dateOfBirth:   document.getElementById('dob').value || null,
                    phone:         document.getElementById('phone').value || null,
                    email:         document.getElementById('email').value || null,
                    address:       document.getElementById('address').value || null,
                    medicalHistory:document.getElementById('medicalHistory').value || null,
                }),
            });
            toast('Patient added successfully!');
            document.getElementById('patientForm').reset();
            toggleForm('patientFormContainer');
            loadPatients();
        } catch (err) {
            msg.textContent = err.message;
        }
    }

    async function deletePatient(id) {
        if (!confirm('Delete this patient?')) return;
        try {
            await apiFetch(`/patients/${id}`, { method: 'DELETE' });
            toast('Patient deleted.');
            loadPatients();
        } catch (e) {
            toast(e.message, true);
        }
    }

    // ============================================================
    //  DOCTORS
    // ============================================================
    async function loadDoctors() {
        const tbody = document.getElementById('doctorsBody');
        try {
            const list = await apiFetch('/doctors');
            if (!list.length) {
                tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--gray-400);">No doctors found.</td></tr>';
                return;
            }
            tbody.innerHTML = list.map(d => `
                <tr>
                    <td>${d.Doctor_ID}</td>
                    <td>${d.Name}</td>
                    <td>${d.Specialty || '—'}</td>
                    <td>${d.Phone || '—'}</td>
                    <td>${d.Email || '—'}</td>
                    <td>${d.WorkingHours || '—'}</td>
                    <td>
                        <button class="delete-btn" onclick="deleteDoctor(${d.Doctor_ID})">Delete</button>
                    </td>
                </tr>
            `).join('');
        } catch (e) {
            tbody.innerHTML = `<tr><td colspan="7" style="color:var(--danger);text-align:center;">${e.message}</td></tr>`;
        }
    }

    async function submitDoctor(e) {
        e.preventDefault();
        const msg = document.getElementById('doctorFormMsg');
        msg.textContent = '';
        try {
            await apiFetch('/doctors', {
                method: 'POST',
                body: JSON.stringify({
                    name:         document.getElementById('docName').value,
                    specialty:    document.getElementById('docSpecialty').value || null,
                    phone:        document.getElementById('docPhone').value || null,
                    email:        document.getElementById('docEmail').value || null,
                    workingHours: document.getElementById('docHours').value || null,
                }),
            });
            toast('Doctor added!');
            document.getElementById('doctorForm').reset();
            toggleForm('doctorFormContainer');
            loadDoctors();
        } catch (err) {
            msg.textContent = err.message;
        }
    }

    async function deleteDoctor(id) {
        if (!confirm('Delete this doctor?')) return;
        try {
            await apiFetch(`/doctors/${id}`, { method: 'DELETE' });
            toast('Doctor deleted.');
            loadDoctors();
        } catch (e) {
            toast(e.message, true);
        }
    }

    // ============================================================
    //  APPOINTMENTS
    // ============================================================
    async function loadAppointments() {
        const tbody = document.getElementById('appointmentsBody');
        try {
            const list = await apiFetch('/appointments');
            if (!list.length) {
                tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--gray-400);">No appointments found.</td></tr>';
                return;
            }
            tbody.innerHTML = list.map(a => `
                <tr>
                    <td>${a.Appointment_ID}</td>
                    <td>${a.Patient_Name || '—'}</td>
                    <td>${a.Doctor_Name  || '—'}</td>
                    <td>${a.AppointmentDate ? a.AppointmentDate.slice(0,10) : '—'}</td>
                    <td>${a.Appointment_Time || '—'}</td>
                    <td>${statusBadge(a.Status)}</td>
                    <td>${a.Reason || '—'}</td>
                    <td>
                        <button class="delete-btn" onclick="deleteAppointment(${a.Appointment_ID})">Delete</button>
                    </td>
                </tr>
            `).join('');
        } catch (e) {
            tbody.innerHTML = `<tr><td colspan="8" style="color:var(--danger);text-align:center;">${e.message}</td></tr>`;
        }
    }

    async function populateApptDropdowns() {
        try {
            const [patients, doctors] = await Promise.all([apiFetch('/patients'), apiFetch('/doctors')]);
            const ps = document.getElementById('apptPatient');
            const ds = document.getElementById('apptDoctor');
            ps.innerHTML = '<option value="">Select patient</option>' + patients.map(p => `<option value="${p.Patient_ID}">${p.First_Name} ${p.Last_Name}</option>`).join('');
            ds.innerHTML = '<option value="">Select doctor</option>'  + doctors.map(d  => `<option value="${d.Doctor_ID}">${d.Name}</option>`).join('');
        } catch (_) {}
    }

    async function submitAppointment(e) {
        e.preventDefault();
        const msg = document.getElementById('apptFormMsg');
        msg.textContent = '';
        try {
            await apiFetch('/appointments', {
                method: 'POST',
                body: JSON.stringify({
                    patientId:       document.getElementById('apptPatient').value,
                    doctorId:        document.getElementById('apptDoctor').value,
                    appointmentDate: document.getElementById('apptDate').value,
                    appointmentTime: document.getElementById('apptTime').value,
                    status:          document.getElementById('apptStatus').value,
                    reason:          document.getElementById('apptReason').value || null,
                }),
            });
            toast('Appointment booked!');
            document.getElementById('apptForm').reset();
            toggleForm('apptFormContainer');
            loadAppointments();
        } catch (err) {
            msg.textContent = err.message;
        }
    }

    async function deleteAppointment(id) {
        if (!confirm('Delete this appointment?')) return;
        try {
            await apiFetch(`/appointments/${id}`, { method: 'DELETE' });
            toast('Appointment deleted.');
            loadAppointments();
        } catch (e) {
            toast(e.message, true);
        }
    }

    // ============================================================
    //  INVOICES / PAYMENTS
    // ============================================================
    async function loadInvoices() {
        const tbody = document.getElementById('invoicesBody');
        try {
            const list = await apiFetch('/invoices');
            if (!list.length) {
                tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--gray-400);">No invoices found.</td></tr>';
                return;
            }
            tbody.innerHTML = list.map(i => `
                <tr>
                    <td>#${i.Invoice_ID}</td>
                    <td>${i.Patient_Name || '—'}</td>
                    <td>$${Number(i.Total_Amount).toLocaleString()}</td>
                    <td>$${Number(i.Discount).toLocaleString()}</td>
                    <td>$${Number(i.Final_Amount).toLocaleString()}</td>
                    <td>${statusBadge(i.Status)}</td>
                    <td>
                        <button class="edit-btn" onclick="markPaid(${i.Invoice_ID}, ${i.Total_Amount}, ${i.Discount}, ${i.Final_Amount})">Mark Paid</button>
                    </td>
                </tr>
            `).join('');
        } catch (e) {
            tbody.innerHTML = `<tr><td colspan="7" style="color:var(--danger);text-align:center;">${e.message}</td></tr>`;
        }
    }

    async function markPaid(id, total, discount, final) {
        try {
            await apiFetch(`/invoices/${id}`, {
                method: 'PUT',
                body: JSON.stringify({ totalAmount: total, discount, finalAmount: final, status: 'Paid' }),
            });
            toast('Invoice marked as Paid!');
            loadInvoices();
            loadDashboardStats();
        } catch (e) {
            toast(e.message, true);
        }
    }

    // ─── Payments List ────────────────────────────────────────────────────────
    async function loadPayments() {
        const tbody = document.getElementById('paymentsBody');
        try {
            const list = await apiFetch('/payments');
            if (!list.length) {
                tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--gray-400);">No payments recorded yet.</td></tr>';
                return;
            }
            tbody.innerHTML = list.map(p => `
                <tr>
                    <td>#${p.Payment_ID}</td>
                    <td>${p.Patient_Name || '—'}</td>
                    <td style="font-weight:600;color:var(--success);">$${Number(p.Amount).toLocaleString()}</td>
                    <td>${methodBadge(p.Payment_Method)}</td>
                    <td>${p.Payment_Date ? p.Payment_Date.slice(0,10) : '—'}</td>
                    <td>#${p.Invoice_ID}</td>
                    <td style="color:var(--gray-500);font-size:.85rem;">${p.Notes || '—'}</td>
                    <td>${isAdmin() ? `<button class="edit-btn" style="background:var(--danger);color:#fff;" onclick="deletePayment(${p.Payment_ID})">Delete</button>` : ''}</td>
                </tr>
            `).join('');
            // Update payment count
            const countEl = document.getElementById('pay-count');
            if (countEl) countEl.textContent = list.length;
            // Hide add-payment button for patients
            const addPayBtn = document.querySelector('#payments .add-btn');
            if (addPayBtn) addPayBtn.style.display = isPatient() ? 'none' : '';
        } catch (e) {
            tbody.innerHTML = `<tr><td colspan="8" style="color:var(--danger);text-align:center;">${e.message}</td></tr>`;
        }
    }

    async function deletePayment(id) {
        if (!confirm('Delete this payment? This cannot be undone.')) return;
        try {
            await apiFetch('/payments/' + id, { method: 'DELETE' });
            toast('Payment deleted.');
            loadPayments();
            loadInvoices();
            loadDashboardStats();
        } catch (e) {
            toast(e.message, true);
        }
    }

    function methodBadge(method) {
        const colors = {
            'Cash':          'var(--success)',
            'Card':          'var(--primary)',
            'Insurance':     'var(--purple)',
            'Online':        'var(--info)',
            'Bank Transfer': 'var(--warning)',
        };
        const color = colors[method] || 'var(--gray-500)';
        return `<span style="display:inline-block;padding:.25rem .625rem;border-radius:9999px;font-size:.75rem;font-weight:600;background:${color}20;color:${color};">${method}</span>`;
    }

    async function loadPaymentStats() {
        try {
            const s = await apiFetch('/dashboard/stats');
            const unpaidEl = document.getElementById('pay-unpaid');
            if (unpaidEl) unpaidEl.textContent = s.unpaidInvoices !== undefined ? s.unpaidInvoices : '—';
        } catch (_) {}
    }

    async function populatePaymentInvoiceDropdown() {
        const sel = document.getElementById('payInvoice');
        if (!sel) return;
        try {
            const list = await apiFetch('/invoices');
            sel.innerHTML = '<option value="">Select invoice / patient</option>' +
                list.map(i => `<option value="${i.Invoice_ID}">#${i.Invoice_ID} — ${i.Patient_Name || 'Patient'} ($${Number(i.Final_Amount).toLocaleString()}) [${i.Status}]</option>`).join('');
        } catch (_) {}
    }

    // ─── Add Payment Form ────────────────────────────────────────────────────
    // Set today's date as default
    function initPaymentDateDefault() {
        const dateInput = document.getElementById('payDate');
        if (dateInput && !dateInput.value) {
            dateInput.value = new Date().toISOString().slice(0, 10);
        }
    }

    async function submitPayment(e) {
        e.preventDefault();
        const msg    = document.getElementById('payFormMsg');
        const btn    = document.getElementById('paySubmitBtn');
        msg.textContent = '';

        const invoiceId     = document.getElementById('payInvoice').value;
        const amount        = document.getElementById('payAmount').value;
        const paymentMethod = document.getElementById('payMethod').value;
        const paymentDate   = document.getElementById('payDate').value;
        const notes         = document.getElementById('payNotes').value;

        // Client-side validation
        if (!invoiceId)     { msg.textContent = 'Please select an invoice.'; return; }
        if (!amount || parseFloat(amount) <= 0) { msg.textContent = 'Please enter a valid amount greater than 0.'; return; }
        if (!paymentMethod) { msg.textContent = 'Please select a payment method.'; return; }
        if (!paymentDate)   { msg.textContent = 'Please select a payment date.'; return; }

        btn.disabled = true;
        btn.textContent = 'Processing…';
        try {
            await apiFetch('/payments', {
                method: 'POST',
                body: JSON.stringify({
                    invoiceId:     parseInt(invoiceId),
                    paymentDate,
                    amount:        parseFloat(amount),
                    paymentMethod,
                    notes:         notes || null,
                }),
            });
            toast('✅ Payment recorded successfully!');
            document.getElementById('paymentForm').reset();
            initPaymentDateDefault();
            toggleForm('paymentFormContainer');
            // Refresh all payment-related data
            loadPayments();
            loadInvoices();
            loadDashboardStats();
            populatePaymentInvoiceDropdown();
        } catch (err) {
            msg.textContent = err.message;
        } finally {
            btn.disabled = false;
            btn.textContent = 'Record Payment';
        }
    }

    // ============================================================
    //  SIDEBAR (Mobile)
    // ============================================================
    const sidebar        = document.getElementById('sidebar');
    const sidebarOverlay = document.getElementById('sidebarOverlay');

    function openSidebar()  { sidebar.classList.add('active'); sidebarOverlay.classList.add('active'); document.body.style.overflow = 'hidden'; }
    function closeSidebar() { sidebar.classList.remove('active'); sidebarOverlay.classList.remove('active'); document.body.style.overflow = ''; }

    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSidebar(); });

    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => { if (window.innerWidth > 767) closeSidebar(); }, 250);
    });

    // Swipe left to close
    let touchStartX = 0;
    sidebar.addEventListener('touchstart', e => { touchStartX = e.changedTouches[0].screenX; }, { passive: true });
    sidebar.addEventListener('touchend',   e => {
        if (touchStartX - e.changedTouches[0].screenX > 80 && window.innerWidth <= 767) closeSidebar();
    }, { passive: true });

    // ============================================================
    //  DATE + DARK MODE
    // ============================================================
    document.getElementById('currentDate').textContent =
        new Date().toLocaleDateString('en-US', { weekday:'long', year:'numeric', month:'long', day:'numeric' });

    const themeToggle = document.getElementById('themeToggle');
    const moonIcon    = document.querySelector('.moon-icon');
    const sunIcon     = document.querySelector('.sun-icon');

    function applyTheme(dark) {
        document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
        moonIcon.style.display = dark ? 'none'  : 'block';
        sunIcon.style.display  = dark ? 'block' : 'none';
    }

    themeToggle.addEventListener('click', () => {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        applyTheme(!isDark);
        localStorage.setItem('theme', !isDark ? 'dark' : 'light');
    });

    if (localStorage.getItem('theme') === 'dark') applyTheme(true);

    // ============================================================
    //  INIT
    // ============================================================
    updateSidebarUser();
    updateWelcomeBanner();
    initPaymentDateDefault();

    if (isAuthenticated()) {
        showPage('dashboard');
    } else {
        // Show only login page — hide sidebar nav items for unauthenticated state
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
        document.getElementById('login').classList.add('active');
    }