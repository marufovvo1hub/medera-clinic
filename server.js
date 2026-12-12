import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { db, initDatabase, getSetting, setSetting } from './src/db.js';
import {
  startBot,
  stopBot,
  getBotStatus,
  notifyAdminNewAppointment,
  notifyPatientStatusChange
} from './src/bot.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'medera_clinic_super_secret_key_2026';

initDatabase();

app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Auth middleware
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    return res.status(401).json({ error: 'Avtorizatsiya talab qilinadi' });
  }
  try {
    req.admin = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Sessiya muddati tugagan, qaytadan kiring' });
  }
}

// Helper to format UZS price
function formatPriceDisplay(priceNum) {
  const num = Number(priceNum) || 0;
  return `${num.toLocaleString('ru-RU').replace(/,/g, ' ')} so'm`;
}

// ==================== PUBLIC ROUTES ====================

app.get('/api/public/site-data', (req, res) => {
  const services = db.prepare('SELECT * FROM services WHERE active = 1 ORDER BY sort_order ASC, id ASC').all();
  const beforeAfter = db.prepare('SELECT * FROM before_after WHERE active = 1 ORDER BY id ASC').all();
  const faqs = db.prepare('SELECT * FROM faqs WHERE active = 1 ORDER BY sort_order ASC, id ASC').all();
  const botStatus = getBotStatus();

  res.json({
    clinic: {
      name: getSetting('clinic_name') || 'MEDERA Klinikasi',
      phone: getSetting('clinic_phone') || '+998 (71) 200-45-55',
      address: getSetting('clinic_address') || 'Toshkent sh., Mustaqillik shoh ko\'chasi, 78-uy',
      working_hours: getSetting('working_hours') || 'Du – Sha: 08:30 – 20:00',
      bot_username: botStatus.running ? botStatus.username : getSetting('bot_username')
    },
    services,
    beforeAfter,
    faqs
  });
});

app.post('/api/public/appointments', (req, res) => {
  return res.status(403).json({
    error: 'Ariza topshirish faqat rasmiy Telegram bot orqali amalga oshiriladi'
  });
});

// ==================== ADMIN AUTH ====================

app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Login va parolni kiriting' });
  }
  const admin = db.prepare('SELECT * FROM admins WHERE username = ?').get(String(username).trim());
  if (!admin || !bcrypt.compareSync(String(password), admin.password_hash)) {
    return res.status(401).json({ error: 'Login yoki parol noto\'g\'ri' });
  }
  const token = jwt.sign({ id: admin.id, username: admin.username }, JWT_SECRET, { expiresIn: '24h' });
  res.json({ token, username: admin.username });
});

app.post('/api/admin/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'Yangi parol kamida 6 ta belgidan iborat bo\'lishi kerak' });
  }
  const admin = db.prepare('SELECT * FROM admins WHERE id = ?').get(req.admin.id);
  if (!admin || !bcrypt.compareSync(String(currentPassword), admin.password_hash)) {
    return res.status(400).json({ error: 'Joriy parol noto\'g\'ri' });
  }
  const hash = bcrypt.hashSync(String(newPassword), 10);
  db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(hash, admin.id);
  res.json({ ok: true });
});

// ==================== ADMIN DASHBOARD & APPOINTMENTS ====================

app.get('/api/admin/dashboard', requireAuth, (req, res) => {
  const totalAppointments = db.prepare('SELECT COUNT(*) as c FROM appointments').get().c;
  const pendingCount = db.prepare("SELECT COUNT(*) as c FROM appointments WHERE status = 'pending'").get().c;
  const confirmedCount = db.prepare("SELECT COUNT(*) as c FROM appointments WHERE status = 'confirmed'").get().c;
  const completedCount = db.prepare("SELECT COUNT(*) as c FROM appointments WHERE status = 'completed'").get().c;
  const telegramBookings = db.prepare("SELECT COUNT(*) as c FROM appointments WHERE source = 'telegram'").get().c;
  const websiteBookings = db.prepare("SELECT COUNT(*) as c FROM appointments WHERE source = 'website'").get().c;
  const telegramUsersCount = db.prepare('SELECT COUNT(*) as c FROM telegram_users').get().c;
  const servicesCount = db.prepare('SELECT COUNT(*) as c FROM services WHERE active = 1').get().c;

  res.json({
    stats: {
      totalAppointments,
      pendingCount,
      confirmedCount,
      completedCount,
      telegramBookings,
      websiteBookings,
      telegramUsersCount,
      servicesCount
    },
    botStatus: getBotStatus()
  });
});

app.get('/api/admin/appointments', requireAuth, (req, res) => {
  const { status, source, q } = req.query;
  let sql = 'SELECT * FROM appointments WHERE 1=1';
  const params = [];

  if (status && status !== 'all') {
    sql += ' AND status = ?';
    params.push(status);
  }
  if (source && source !== 'all') {
    sql += ' AND source = ?';
    params.push(source);
  }
  if (q && String(q).trim()) {
    sql += ' AND (patient_name LIKE ? OR phone LIKE ? OR service_name LIKE ?)';
    const like = `%${String(q).trim()}%`;
    params.push(like, like, like);
  }
  sql += ' ORDER BY id DESC';

  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

app.patch('/api/admin/appointments/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Ariza topilmadi' });
  }

  const { status, admin_note } = req.body || {};
  const allowedStatuses = ['pending', 'confirmed', 'completed', 'cancelled'];
  const nextStatus = status && allowedStatuses.includes(status) ? status : existing.status;
  const nextNote = admin_note !== undefined ? String(admin_note) : existing.admin_note;

  db.prepare('UPDATE appointments SET status = ?, admin_note = ? WHERE id = ?')
    .run(nextStatus, nextNote, id);

  const updated = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);

  if (nextStatus !== existing.status && updated.telegram_chat_id) {
    notifyPatientStatusChange(updated).catch(() => {});
  }

  res.json(updated);
});

app.delete('/api/admin/appointments/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM appointments WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ==================== ADMIN SERVICES CRUD ====================

app.get('/api/admin/services', requireAuth, (req, res) => {
  res.json(db.prepare('SELECT * FROM services ORDER BY sort_order ASC, id ASC').all());
});

app.post('/api/admin/services', requireAuth, (req, res) => {
  const { title, category, description, price, duration, is_popular, active } = req.body || {};
  if (!title || !category || price === undefined) {
    return res.status(400).json({ error: 'Nomi, kategoriya va narx majburiy' });
  }
  const priceNum = Number(price) || 0;
  const info = db.prepare(`
    INSERT INTO services (title, category, description, price, price_display, duration, is_popular, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    String(title).trim(),
    String(category).trim(),
    String(description || '').trim(),
    priceNum,
    formatPriceDisplay(priceNum),
    String(duration || '45 daqiqa').trim(),
    is_popular ? 1 : 0,
    active === 0 ? 0 : 1
  );
  res.status(201).json(db.prepare('SELECT * FROM services WHERE id = ?').get(info.lastInsertRowid));
});

app.put('/api/admin/services/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const { title, category, description, price, duration, is_popular, active } = req.body || {};
  const existing = db.prepare('SELECT * FROM services WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Xizmat topilmadi' });

  const priceNum = price !== undefined ? Number(price) : existing.price;
  db.prepare(`
    UPDATE services
    SET title = ?, category = ?, description = ?, price = ?, price_display = ?, duration = ?, is_popular = ?, active = ?
    WHERE id = ?
  `).run(
    title !== undefined ? String(title).trim() : existing.title,
    category !== undefined ? String(category).trim() : existing.category,
    description !== undefined ? String(description).trim() : existing.description,
    priceNum,
    formatPriceDisplay(priceNum),
    duration !== undefined ? String(duration).trim() : existing.duration,
    is_popular !== undefined ? (is_popular ? 1 : 0) : existing.is_popular,
    active !== undefined ? (active ? 1 : 0) : existing.active,
    id
  );
  res.json(db.prepare('SELECT * FROM services WHERE id = ?').get(id));
});

app.delete('/api/admin/services/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM services WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ==================== ADMIN BEFORE / AFTER CRUD ====================

app.get('/api/admin/before-after', requireAuth, (req, res) => {
  res.json(db.prepare('SELECT * FROM before_after ORDER BY id ASC').all());
});

app.post('/api/admin/before-after', requireAuth, (req, res) => {
  const { title, category, description, before_image, after_image, doctor_name, duration_text } = req.body || {};
  if (!title || !before_image || !after_image) {
    return res.status(400).json({ error: 'Sarlavha va oldin/keyin rasmlari majburiy' });
  }
  const info = db.prepare(`
    INSERT INTO before_after (title, category, description, before_image, after_image, doctor_name, duration_text)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    String(title).trim(),
    String(category || 'Stomatologiya').trim(),
    String(description || '').trim(),
    String(before_image).trim(),
    String(after_image).trim(),
    String(doctor_name || '').trim(),
    String(duration_text || '').trim()
  );
  res.status(201).json(db.prepare('SELECT * FROM before_after WHERE id = ?').get(info.lastInsertRowid));
});

app.delete('/api/admin/before-after/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM before_after WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ==================== ADMIN FAQ CRUD ====================

app.get('/api/admin/faqs', requireAuth, (req, res) => {
  res.json(db.prepare('SELECT * FROM faqs ORDER BY sort_order ASC, id ASC').all());
});

app.post('/api/admin/faqs', requireAuth, (req, res) => {
  const { question, answer } = req.body || {};
  if (!question || !answer) {
    return res.status(400).json({ error: 'Savol va javob majburiy' });
  }
  const info = db.prepare('INSERT INTO faqs (question, answer) VALUES (?, ?)').run(
    String(question).trim(),
    String(answer).trim()
  );
  res.status(201).json(db.prepare('SELECT * FROM faqs WHERE id = ?').get(info.lastInsertRowid));
});

app.delete('/api/admin/faqs/:id', requireAuth, (req, res) => {
  db.prepare('DELETE FROM faqs WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ==================== ADMIN TELEGRAM USERS & SETTINGS ====================

app.get('/api/admin/telegram-users', requireAuth, (req, res) => {
  res.json(db.prepare('SELECT * FROM telegram_users ORDER BY created_at DESC').all());
});

app.get('/api/admin/settings', requireAuth, (req, res) => {
  const token = getSetting('bot_token');
  res.json({
    clinic_name: getSetting('clinic_name'),
    clinic_phone: getSetting('clinic_phone'),
    clinic_address: getSetting('clinic_address'),
    working_hours: getSetting('working_hours'),
    admin_chat_id: getSetting('admin_chat_id'),
    has_bot_token: Boolean(token),
    bot_token_preview: token ? `${token.slice(0, 8)}...${token.slice(-5)}` : '',
    botStatus: getBotStatus()
  });
});

app.put('/api/admin/settings', requireAuth, async (req, res) => {
  const { clinic_name, clinic_phone, clinic_address, working_hours, admin_chat_id, bot_token } = req.body || {};

  if (clinic_name !== undefined) setSetting('clinic_name', String(clinic_name).trim());
  if (clinic_phone !== undefined) setSetting('clinic_phone', String(clinic_phone).trim());
  if (clinic_address !== undefined) setSetting('clinic_address', String(clinic_address).trim());
  if (working_hours !== undefined) setSetting('working_hours', String(working_hours).trim());
  if (admin_chat_id !== undefined) setSetting('admin_chat_id', String(admin_chat_id).trim());

  let botStatus = getBotStatus();
  if (bot_token !== undefined && String(bot_token).trim() !== '') {
    const clean = String(bot_token).trim();
    setSetting('bot_token', clean);
    botStatus = await startBot(clean);
  } else if (bot_token === '') {
    setSetting('bot_token', '');
    await stopBot();
    botStatus = getBotStatus();
  }

  res.json({ ok: true, botStatus });
});

// ==================== HTML ROUTES ====================

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server and Telegram bot if token exists
app.listen(PORT, async () => {
  console.log(`\n🏥 MEDERA Klinikasi serveri ishga tushdi: http://localhost:${PORT}`);
  console.log(`🔐 Admin panel: http://localhost:${PORT}/admin\n`);

  const savedToken = getSetting('bot_token') || process.env.BOT_TOKEN || '';
  if (savedToken.trim()) {
    await startBot(savedToken);
  } else {
    console.log('ℹ️ Telegram bot tokeni hali kiritilmagan. Admin panel -> Telegram Bot bo\'limidan yoki .env orqali ulashingiz mumkin.');
  }
});
