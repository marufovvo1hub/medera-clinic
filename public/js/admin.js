let authToken = localStorage.getItem('medera_admin_token') || '';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function api(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    logout();
    throw new Error('Sessiya tugagan');
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Xatolik yuz berdi');
  return data;
}

function showLogin() {
  document.getElementById('loginView').classList.remove('hidden');
  document.getElementById('adminApp').classList.add('hidden');
}

function showAdminApp() {
  document.getElementById('loginView').classList.add('hidden');
  document.getElementById('adminApp').classList.remove('hidden');
  loadDashboard();
}

function logout() {
  authToken = '';
  localStorage.removeItem('medera_admin_token');
  showLogin();
}

const TAB_TITLES = {
  dashboard: 'Boshqaruv paneli',
  appointments: 'Qabul arizalari',
  services: 'Xizmatlar & Narxlar',
  beforeAfter: 'Oldin va Keyin',
  faqs: 'FAQ Savollar',
  botSettings: 'Telegram Bot & Sozlamalar'
};

window.switchTab = function(tabName) {
  document.querySelectorAll('.nav-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `tab-${tabName}`);
  });
  document.getElementById('pageTitle').textContent = TAB_TITLES[tabName] || 'Admin';

  if (tabName === 'dashboard') loadDashboard();
  if (tabName === 'appointments') loadAppointments();
  if (tabName === 'services') loadServices();
  if (tabName === 'beforeAfter') loadBeforeAfter();
  if (tabName === 'faqs') loadFaqs();
  if (tabName === 'botSettings') loadBotSettings();
};

function updateBotBadge(botStatus) {
  const badge = document.getElementById('botBadge');
  if (!badge || !botStatus) return;
  if (botStatus.running) {
    badge.className = 'bot-badge online';
    badge.textContent = `🤖 Bot faol: @${botStatus.username}`;
  } else {
    badge.className = 'bot-badge offline';
    badge.textContent = '🤖 Bot: Ulanmagan';
  }
}

async function loadDashboard() {
  try {
    const data = await api('/api/admin/dashboard');
    const s = data.stats;
    updateBotBadge(data.botStatus);

    document.getElementById('statsGrid').innerHTML = `
      <div class="stat-card"><span>Jami arizalar</span><strong>${s.totalAppointments}</strong></div>
      <div class="stat-card"><span>⏳ Kutilmoqda</span><strong>${s.pendingCount}</strong></div>
      <div class="stat-card"><span>✅ Tasdiqlangan</span><strong>${s.confirmedCount}</strong></div>
      <div class="stat-card"><span>🤖 Telegram Bot orqali</span><strong>${s.telegramBookings}</strong></div>
      <div class="stat-card"><span>🌐 Veb-sayt orqali</span><strong>${s.websiteBookings}</strong></div>
      <div class="stat-card"><span>👥 Bot foydalanuvchilari</span><strong>${s.telegramUsersCount}</strong></div>
    `;

    const recent = await api('/api/admin/appointments');
    renderAppointmentsTable(recent.slice(0, 6), 'recentAppointmentsTable', true);
  } catch (err) {
    console.error(err);
  }
}

async function loadAppointments() {
  const q = document.getElementById('apptSearch').value;
  const status = document.getElementById('apptStatusFilter').value;
  const source = document.getElementById('apptSourceFilter').value;
  const params = new URLSearchParams({ q, status, source });
  const rows = await api(`/api/admin/appointments?${params.toString()}`);
  renderAppointmentsTable(rows, 'appointmentsTable', false);
}

function renderAppointmentsTable(rows, containerId, compact) {
  const el = document.getElementById(containerId);
  if (!rows.length) {
    el.innerHTML = '<p style="color:#5F6E6A;padding:12px 0;">Hozircha arizalar yo\'q.</p>';
    return;
  }

  const statusMap = {
    pending: ['Kutilmoqda', 'badge-pending'],
    confirmed: ['Tasdiqlangan', 'badge-confirmed'],
    completed: ['Yakunlangan', 'badge-completed'],
    cancelled: ['Bekor qilingan', 'badge-cancelled']
  };

  el.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Bemor</th>
          <th>Telefon</th>
          <th>Xizmat</th>
          <th>Sana / Vaqt</th>
          <th>Manba</th>
          <th>Holat</th>
          ${compact ? '' : '<th>Amallar</th>'}
        </tr>
      </thead>
      <tbody>
        ${rows.map((r) => {
          const [stLabel, stCls] = statusMap[r.status] || [r.status, 'badge-pending'];
          const srcBadge = r.source === 'telegram'
            ? '<span class="badge badge-telegram">🤖 Telegram</span>'
            : '<span class="badge badge-website">🌐 Sayt</span>';

          return `
            <tr>
              <td>#${r.id}</td>
              <td>
                <strong>${escapeHtml(r.patient_name)}</strong>
                ${r.telegram_username ? `<br><small style="color:#5F6E6A">@${escapeHtml(r.telegram_username)}</small>` : ''}
              </td>
              <td>${escapeHtml(r.phone)}</td>
              <td>${escapeHtml(r.service_name)}</td>
              <td>${escapeHtml(r.preferred_date)}<br><small>${escapeHtml(r.preferred_time)}</small></td>
              <td>${srcBadge}</td>
              <td>
                ${compact ? `<span class="badge ${stCls}">${stLabel}</span>` : `
                  <select class="status-select" onchange="updateApptStatus(${r.id}, this.value)">
                    <option value="pending" ${r.status === 'pending' ? 'selected' : ''}>⏳ Kutilmoqda</option>
                    <option value="confirmed" ${r.status === 'confirmed' ? 'selected' : ''}>✅ Tasdiqlangan</option>
                    <option value="completed" ${r.status === 'completed' ? 'selected' : ''}>🎉 Yakunlangan</option>
                    <option value="cancelled" ${r.status === 'cancelled' ? 'selected' : ''}>❌ Bekor qilingan</option>
                  </select>
                `}
              </td>
              ${compact ? '' : `
                <td>
                  <button class="btn-sm" onclick="editApptNote(${r.id}, '${escapeHtml(r.admin_note).replace(/'/g, "\\'")}')">💬 Izoh</button>
                  <button class="btn-sm" style="background:#FEE2E2;color:#C0392B;margin-left:4px;" onclick="deleteAppt(${r.id})">🗑</button>
                </td>
              `}
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
}

window.updateApptStatus = async function(id, status) {
  await api(`/api/admin/appointments/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status })
  });
  loadAppointments();
};

window.editApptNote = async function(id, currentNote) {
  const note = prompt('Bemor uchun admin izohi (Telegram bot orqali yuboriladi):', currentNote || '');
  if (note === null) return;
  await api(`/api/admin/appointments/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ admin_note: note })
  });
  loadAppointments();
};

window.deleteAppt = async function(id) {
  if (!confirm(`#${id} raqamli arizani o'chirmoqchimisiz?`)) return;
  await api(`/api/admin/appointments/${id}`, { method: 'DELETE' });
  loadAppointments();
};

async function loadServices() {
  const rows = await api('/api/admin/services');
  document.getElementById('servicesList').innerHTML = `
    <table>
      <thead><tr><th>Nomi</th><th>Kategoriya</th><th>Narx</th><th>Amal</th></tr></thead>
      <tbody>
        ${rows.map((s) => `
          <tr>
            <td><strong>${escapeHtml(s.title)}</strong><br><small>${escapeHtml(s.duration)}</small></td>
            <td>${escapeHtml(s.category)}</td>
            <td>${escapeHtml(s.price_display)}</td>
            <td><button class="btn-sm" style="background:#FEE2E2;color:#C0392B;" onclick="deleteService(${s.id})">O'chirish</button></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

window.deleteService = async function(id) {
  if (!confirm('Xizmatni o\'chirmoqchimisiz?')) return;
  await api(`/api/admin/services/${id}`, { method: 'DELETE' });
  loadServices();
};

async function loadBeforeAfter() {
  const rows = await api('/api/admin/before-after');
  document.getElementById('beforeAfterList').innerHTML = `
    <table>
      <thead><tr><th>Sarlavha</th><th>Kategoriya</th><th>Shifokor</th><th>Amal</th></tr></thead>
      <tbody>
        ${rows.map((r) => `
          <tr>
            <td><strong>${escapeHtml(r.title)}</strong></td>
            <td>${escapeHtml(r.category)}</td>
            <td>${escapeHtml(r.doctor_name)}</td>
            <td><button class="btn-sm" style="background:#FEE2E2;color:#C0392B;" onclick="deleteBa(${r.id})">O'chirish</button></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

window.deleteBa = async function(id) {
  await api(`/api/admin/before-after/${id}`, { method: 'DELETE' });
  loadBeforeAfter();
};

async function loadFaqs() {
  const rows = await api('/api/admin/faqs');
  document.getElementById('faqsList').innerHTML = `
    <table>
      <thead><tr><th>Savol</th><th>Amal</th></tr></thead>
      <tbody>
        ${rows.map((f) => `
          <tr>
            <td><strong>${escapeHtml(f.question)}</strong><br><small style="color:#5F6E6A">${escapeHtml(f.answer)}</small></td>
            <td><button class="btn-sm" style="background:#FEE2E2;color:#C0392B;" onclick="deleteFaq(${f.id})">O'chirish</button></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

window.deleteFaq = async function(id) {
  await api(`/api/admin/faqs/${id}`, { method: 'DELETE' });
  loadFaqs();
};

async function loadBotSettings() {
  const data = await api('/api/admin/settings');
  updateBotBadge(data.botStatus);

  document.getElementById('setClinicName').value = data.clinic_name || '';
  document.getElementById('setClinicPhone').value = data.clinic_phone || '';
  document.getElementById('setClinicAddress').value = data.clinic_address || '';
  document.getElementById('setWorkingHours').value = data.working_hours || '';
  document.getElementById('setAdminChatId').value = data.admin_chat_id || '';
  document.getElementById('setBotToken').value = '';
  document.getElementById('tokenPreviewHint').textContent = data.has_bot_token
    ? `Saqlangan token: ${data.bot_token_preview} (o'zgartirmasangiz bo'sh qoldiring)`
    : 'Hozircha token kiritilmagan.';

  const users = await api('/api/admin/telegram-users');
  document.getElementById('telegramUsersList').innerHTML = users.length ? `
    <table>
      <thead><tr><th>Ism</th><th>Username</th><th>Telefon</th><th>Chat ID</th></tr></thead>
      <tbody>
        ${users.map((u) => `
          <tr>
            <td>${escapeHtml(u.first_name)} ${escapeHtml(u.last_name)}</td>
            <td>${u.username ? '@' + escapeHtml(u.username) : '—'}</td>
            <td>${escapeHtml(u.phone || '—')}</td>
            <td><code>${escapeHtml(u.chat_id)}</code></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  ` : '<p style="color:#5F6E6A;">Hali botga /start bosgan foydalanuvchilar yo\'q.</p>';
}

// Event Listeners
document.addEventListener('DOMContentLoaded', () => {
  if (authToken) {
    showAdminApp();
  } else {
    showLogin();
  }

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('loginError');
    errEl.textContent = '';
    try {
      const data = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: document.getElementById('loginUsername').value.trim(),
          password: document.getElementById('loginPassword').value
        })
      }).then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Kirish xatosi');
        return j;
      });
      authToken = data.token;
      localStorage.setItem('medera_admin_token', authToken);
      document.getElementById('adminUserLabel').textContent = data.username;
      showAdminApp();
    } catch (err) {
      errEl.textContent = err.message;
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', logout);

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  ['apptSearch', 'apptStatusFilter', 'apptSourceFilter'].forEach((id) => {
    document.getElementById(id).addEventListener('input', loadAppointments);
  });
  document.getElementById('refreshApptsBtn').addEventListener('click', loadAppointments);

  document.getElementById('addServiceForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await api('/api/admin/services', {
      method: 'POST',
      body: JSON.stringify({
        title: document.getElementById('svcTitle').value,
        category: document.getElementById('svcCategory').value,
        price: Number(document.getElementById('svcPrice').value),
        duration: document.getElementById('svcDuration').value,
        is_popular: document.getElementById('svcPopular').checked,
        description: document.getElementById('svcDesc').value
      })
    });
    e.target.reset();
    loadServices();
  });

  document.getElementById('addBaForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await api('/api/admin/before-after', {
      method: 'POST',
      body: JSON.stringify({
        title: document.getElementById('baTitle').value,
        category: document.getElementById('baCategory').value,
        duration_text: document.getElementById('baDuration').value,
        doctor_name: document.getElementById('baDoctor').value,
        before_image: document.getElementById('baBefore').value,
        after_image: document.getElementById('baAfter').value,
        description: document.getElementById('baDesc').value
      })
    });
    e.target.reset();
    loadBeforeAfter();
  });

  document.getElementById('addFaqForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await api('/api/admin/faqs', {
      method: 'POST',
      body: JSON.stringify({
        question: document.getElementById('faqQuestion').value,
        answer: document.getElementById('faqAnswer').value
      })
    });
    e.target.reset();
    loadFaqs();
  });

  document.getElementById('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fb = document.getElementById('settingsFeedback');
    fb.textContent = 'Saqlanmoqda...';
    fb.className = 'feedback-msg';

    const payload = {
      clinic_name: document.getElementById('setClinicName').value,
      clinic_phone: document.getElementById('setClinicPhone').value,
      clinic_address: document.getElementById('setClinicAddress').value,
      working_hours: document.getElementById('setWorkingHours').value,
      admin_chat_id: document.getElementById('setAdminChatId').value
    };
    const tokenVal = document.getElementById('setBotToken').value.trim();
    if (tokenVal) payload.bot_token = tokenVal;

    try {
      const res = await api('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      updateBotBadge(res.botStatus);
      fb.textContent = res.botStatus.running
        ? `✅ Saqlandi! Bot faol: @${res.botStatus.username}`
        : `✅ Sozlamalar saqlandi.${res.botStatus.error ? ' Bot holati: ' + res.botStatus.error : ''}`;
      fb.className = 'feedback-msg ok';
      loadBotSettings();
    } catch (err) {
      fb.textContent = err.message;
      fb.className = 'feedback-msg err';
    }
  });

  document.getElementById('changePasswordForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fb = document.getElementById('pwdFeedback');
    try {
      await api('/api/admin/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: document.getElementById('currPwd').value,
          newPassword: document.getElementById('newPwd').value
        })
      });
      fb.textContent = '✅ Parol muvaffaqiyatli yangilandi!';
      fb.className = 'feedback-msg ok';
      e.target.reset();
    } catch (err) {
      fb.textContent = err.message;
      fb.className = 'feedback-msg err';
    }
  });
});
