let siteData = {
  clinic: {},
  services: [],
  beforeAfter: [],
  faqs: []
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getBotUrl(serviceId) {
  const username = siteData.clinic?.bot_username || 'modera_clinic_bot';
  return serviceId
    ? `https://t.me/${username}?start=svc_${serviceId}`
    : `https://t.me/${username}`;
}

async function loadSiteData() {
  try {
    const res = await fetch('/api/public/site-data');
    siteData = await res.json();
    renderClinicInfo();
    renderBeforeAfter();
    renderServiceCategoryPills();
    renderServices('all');
    renderPrices();
    renderFaqs();
  } catch (err) {
    console.error('Ma\'lumotlarni yuklashda xatolik:', err);
  }
}

function renderServiceCategoryPills() {
  const wrap = document.getElementById('serviceCategoryFilter');
  if (!wrap) return;
  const categories = [...new Set(siteData.services.map((s) => s.category).filter(Boolean))];
  wrap.innerHTML = [
    '<button class="pill active" data-cat="all">Barchasi</button>',
    ...categories.map((cat) => `<button class="pill" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`)
  ].join('');

  wrap.querySelectorAll('.pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      wrap.querySelectorAll('.pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      renderServices(pill.dataset.cat);
    });
  });
}

function renderClinicInfo() {
  const { clinic } = siteData;
  if (!clinic) return;

  const addrEl = document.getElementById('clinicAddress');
  const phoneEl = document.getElementById('clinicPhone');
  const hoursEl = document.getElementById('clinicHours');
  if (addrEl) addrEl.textContent = clinic.address || '';
  if (phoneEl) phoneEl.textContent = clinic.phone || '';
  if (hoursEl) hoursEl.textContent = clinic.working_hours || '';

  const tgDirectLink = document.getElementById('tgDirectLink');
  const tgStatusText = document.getElementById('tgStatusText');
  const botUrl = getBotUrl();

  document.querySelectorAll('.tg-bot-link').forEach((el) => {
    el.href = botUrl;
    el.target = '_blank';
  });

  if (clinic.bot_username) {
    if (tgDirectLink) {
      tgDirectLink.href = botUrl;
      tgDirectLink.textContent = `@${clinic.bot_username}`;
    }
    if (tgStatusText) {
      tgStatusText.textContent = 'Telegram bot faol! 24/7 navbat olishingiz mumkin.';
    }
  } else {
    if (tgDirectLink) {
      tgDirectLink.href = '/admin';
      tgDirectLink.textContent = 'Admin orqali ulash';
    }
    if (tgStatusText) {
      tgStatusText.textContent = 'Bot tokeni admin panelda ulanishi kutilmoqda.';
    }
  }
}

function renderBeforeAfter() {
  const container = document.getElementById('beforeAfterContainer');
  if (!container) return;

  container.innerHTML = siteData.beforeAfter.map((item, idx) => `
    <div class="ba-card">
      <div class="ba-slider-box" data-ba-index="${idx}">
        <img src="${escapeHtml(item.after_image)}" alt="Keyin - ${escapeHtml(item.title)}" />
        <div class="ba-before-wrap" style="width: 50%;">
          <img src="${escapeHtml(item.before_image)}" alt="Oldin - ${escapeHtml(item.title)}" />
        </div>
        <span class="ba-badge before">Oldin</span>
        <span class="ba-badge after">Keyin</span>
        <div class="ba-handle" style="left: 50%;">
          <div class="ba-handle-knob">↔</div>
        </div>
      </div>
      <div class="ba-info">
        <div class="ba-meta">
          <span>${escapeHtml(item.category)}</span>
          <span>${escapeHtml(item.duration_text)}</span>
        </div>
        <h4>${escapeHtml(item.title)}</h4>
        <p>${escapeHtml(item.description)}</p>
        ${item.doctor_name ? `<p style="margin-top:8px;font-weight:600;color:#0D5C54;font-size:13px;">Shifokor: ${escapeHtml(item.doctor_name)}</p>` : ''}
      </div>
    </div>
  `).join('');

  initBeforeAfterSliders();
}

function initBeforeAfterSliders() {
  document.querySelectorAll('.ba-slider-box').forEach((box) => {
    const beforeWrap = box.querySelector('.ba-before-wrap');
    const beforeImg = beforeWrap.querySelector('img');
    const handle = box.querySelector('.ba-handle');
    let dragging = false;

    const syncWidth = () => {
      beforeImg.style.width = `${box.clientWidth}px`;
    };
    syncWidth();
    window.addEventListener('resize', syncWidth);

    const updatePos = (clientX) => {
      const rect = box.getBoundingClientRect();
      let pct = ((clientX - rect.left) / rect.width) * 100;
      pct = Math.max(5, Math.min(95, pct));
      beforeWrap.style.width = `${pct}%`;
      handle.style.left = `${pct}%`;
    };

    box.addEventListener('mousedown', (e) => {
      dragging = true;
      updatePos(e.clientX);
    });
    window.addEventListener('mousemove', (e) => {
      if (dragging) updatePos(e.clientX);
    });
    window.addEventListener('mouseup', () => {
      dragging = false;
    });

    box.addEventListener('touchstart', (e) => {
      dragging = true;
      if (e.touches[0]) updatePos(e.touches[0].clientX);
    }, { passive: true });
    box.addEventListener('touchmove', (e) => {
      if (dragging && e.touches[0]) updatePos(e.touches[0].clientX);
    }, { passive: true });
    box.addEventListener('touchend', () => {
      dragging = false;
    });
  });
}

function renderServices(category) {
  const grid = document.getElementById('servicesGrid');
  if (!grid) return;

  const filtered = category === 'all'
    ? siteData.services
    : siteData.services.filter((s) => s.category === category);

  if (!filtered.length) {
    grid.innerHTML = '<p style="color:#5A6865;">Ushbu yo\'nalishda xizmatlar topilmadi.</p>';
    return;
  }

  grid.innerHTML = filtered.map((s) => `
    <div class="service-card">
      <div>
        <div class="service-top">
          <span class="svc-cat">${escapeHtml(s.category)}</span>
          ${s.is_popular ? '<span class="svc-popular">★ Ommabop</span>' : ''}
        </div>
        <h4>${escapeHtml(s.title)}</h4>
        <p>${escapeHtml(s.description)}</p>
      </div>
      <div class="service-bottom">
        <div>
          <span class="svc-price">${escapeHtml(s.price_display)}</span>
          <span class="svc-duration">⏱ ${escapeHtml(s.duration)}</span>
        </div>
        <a href="${getBotUrl(s.id)}" target="_blank" class="btn btn-outline btn-sm">Bot orqali yozilish</a>
      </div>
    </div>
  `).join('');
}

function renderPrices() {
  const container = document.getElementById('pricesContainer');
  if (!container) return;

  const grouped = {};
  for (const s of siteData.services) {
    if (!grouped[s.category]) grouped[s.category] = [];
    grouped[s.category].push(s);
  }

  container.innerHTML = Object.entries(grouped).map(([cat, items]) => `
    <div class="price-category-block">
      <h3 class="price-category-title">${escapeHtml(cat)}</h3>
      ${items.map((item) => `
        <div class="price-row">
          <div class="price-row-info">
            <strong>${escapeHtml(item.title)}</strong>
            <span>Davomiyligi: ${escapeHtml(item.duration)}</span>
          </div>
          <div class="price-row-action">
            <span class="price-val">${escapeHtml(item.price_display)}</span>
            <a href="${getBotUrl(item.id)}" target="_blank" class="btn btn-primary btn-sm">Botda tanlash</a>
          </div>
        </div>
      `).join('')}
    </div>
  `).join('');
}

function renderFaqs() {
  const list = document.getElementById('faqList');
  if (!list) return;

  list.innerHTML = siteData.faqs.map((f, idx) => `
    <div class="faq-item ${idx === 0 ? 'open' : ''}">
      <button class="faq-question" type="button">
        <span>${escapeHtml(f.question)}</span>
        <span class="faq-icon">+</span>
      </button>
      <div class="faq-answer" style="${idx === 0 ? 'max-height:300px;' : ''}">
        <div class="faq-answer-inner">${escapeHtml(f.answer)}</div>
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.faq-question').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = btn.parentElement;
      const ans = item.querySelector('.faq-answer');
      const isOpen = item.classList.contains('open');

      list.querySelectorAll('.faq-item').forEach((other) => {
        other.classList.remove('open');
        other.querySelector('.faq-answer').style.maxHeight = null;
      });

      if (!isOpen) {
        item.classList.add('open');
        ans.style.maxHeight = `${ans.scrollHeight}px`;
      }
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  loadSiteData();

  // Mobile hamburger
  const hamburgerBtn = document.getElementById('hamburgerBtn');
  const navLinks = document.getElementById('navLinks');
  if (hamburgerBtn && navLinks) {
    hamburgerBtn.addEventListener('click', () => navLinks.classList.toggle('open'));
    navLinks.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => navLinks.classList.remove('open'));
    });
  }
});
