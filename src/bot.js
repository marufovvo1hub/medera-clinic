import { Bot, InlineKeyboard, Keyboard } from 'grammy';
import { db, getSetting, setSetting } from './db.js';

let activeBot = null;
let botState = {
  running: false,
  username: '',
  error: ''
};

// In-memory conversation state for registration flow
const sessions = new Map();

const STATUS_LABELS = {
  pending: '⏳ Kutilmoqda',
  confirmed: '✅ Tasdiqlangan',
  completed: '🎉 Yakunlangan',
  cancelled: '❌ Bekor qilingan'
};

function mainKeyboard() {
  return new Keyboard()
    .text('📅 Qabulga yozilish').text('🏥 Xizmatlar va Narxlar').row()
    .text('📋 Mening arizalarim').text('📞 Aloqa va Manzil')
    .resized();
}

function getUpcomingDates() {
  const days = ['Yak', 'Du', 'Se', 'Cho', 'Pa', 'Ju', 'Sha'];
  const result = [];
  const now = new Date();
  for (let i = 0; i < 6; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    const iso = d.toISOString().split('T')[0];
    const dayName = days[d.getDay()];
    const label = i === 0 ? `Bugun (${iso.slice(5)})` : i === 1 ? `Ertaga (${iso.slice(5)})` : `${dayName} (${iso.slice(5)})`;
    result.push({ iso, label });
  }
  return result;
}

function upsertTelegramUser(ctx) {
  if (!ctx.from) return;
  const chatId = String(ctx.chat?.id || ctx.from.id);
  db.prepare(`
    INSERT INTO telegram_users (chat_id, username, first_name, last_name)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(chat_id) DO UPDATE SET
      username = excluded.username,
      first_name = excluded.first_name,
      last_name = excluded.last_name
  `).run(
    chatId,
    ctx.from.username || '',
    ctx.from.first_name || '',
    ctx.from.last_name || ''
  );
}

export async function startBot(token) {
  await stopBot();

  const cleanToken = (token || '').trim();
  if (!cleanToken) {
    botState = { running: false, username: '', error: 'Bot token kiritilmagan' };
    setSetting('bot_username', '');
    return botState;
  }

  try {
    const bot = new Bot(cleanToken);
    const me = await bot.api.getMe();

    bot.catch((err) => {
      console.error('[Telegram Bot Error]:', err.message);
    });

    bot.command('start', async (ctx) => {
      upsertTelegramUser(ctx);
      const chatId = String(ctx.chat.id);
      sessions.delete(chatId);
      const clinicName = getSetting('clinic_name') || 'MEDERA Klinikasi';

      const payload = (ctx.match || '').trim();
      const svcMatch = payload.match(/^svc_(\d+)$/);
      if (svcMatch) {
        const svc = db.prepare('SELECT * FROM services WHERE id = ? AND active = 1').get(Number(svcMatch[1]));
        if (svc) {
          sessions.set(chatId, {
            step: 'select_date',
            data: { service_id: svc.id, service_name: svc.title }
          });
          const dates = getUpcomingDates();
          const kb = new InlineKeyboard();
          dates.forEach((d, idx) => {
            kb.text(d.label, `date:${d.iso}`);
            if (idx % 2 === 1) kb.row();
          });
          kb.row().text('❌ Bekor qilish', 'cancel_flow');

          await ctx.reply(
            `Assalomu alaykum! *${clinicName}* botiga xush kelibsiz.\n\n✅ Tanlangan xizmat: *${svc.title}* (${svc.price_display})\n\n2️⃣ Qaysi sanaga yozilmoqchisiz?`,
            { parse_mode: 'Markdown', reply_markup: kb }
          );
          return;
        }
      }

      await ctx.reply(
        `Assalomu alaykum, ${ctx.from.first_name || 'hurmatli mijoz'}! 👋\n\n` +
        `*${clinicName}*ning rasmiy registratsiya botiga xush kelibsiz.\n` +
        `Quyidagi menyu orqali qabulga yozilishingiz, narxlarni ko'rishingiz va arizalaringiz holatini kuzatishingiz mumkin:`,
        { parse_mode: 'Markdown', reply_markup: mainKeyboard() }
      );
    });

    bot.command('myid', async (ctx) => {
      await ctx.reply(
        `Sizning Telegram Chat ID raqamingiz: \`${ctx.chat.id}\`\n\nAdmin paneldagi "Telegram Bot" bo'limiga shu raqamni kiritsangiz, barcha yangi arizalar sizga xabar qilinadi.`,
        { parse_mode: 'Markdown' }
      );
    });

    bot.command('cancel', async (ctx) => {
      sessions.delete(String(ctx.chat.id));
      await ctx.reply('Amal bekor qilindi. Asosiy menyudasiz.', { reply_markup: mainKeyboard() });
    });

    // Main menu text handlers
    bot.hears('🏥 Xizmatlar va Narxlar', async (ctx) => {
      upsertTelegramUser(ctx);
      const services = db.prepare('SELECT * FROM services WHERE active = 1 ORDER BY sort_order ASC, id ASC').all();
      if (!services.length) {
        return ctx.reply('Hozircha xizmatlar ro\'yxati bo\'sh.');
      }
      const grouped = {};
      for (const s of services) {
        if (!grouped[s.category]) grouped[s.category] = [];
        grouped[s.category].push(s);
      }
      let text = '🏥 *Klinikamiz xizmatlari va narxlari:*\n\n';
      for (const [cat, items] of Object.entries(grouped)) {
        text += `📌 *${cat}*\n`;
        for (const item of items) {
          text += `• ${item.title} — *${item.price_display}* (${item.duration})\n`;
        }
        text += '\n';
      }
      text += 'Qabulga yozilish uchun *📅 Qabulga yozilish* tugmasini bosing.';
      await ctx.reply(text, { parse_mode: 'Markdown', reply_markup: mainKeyboard() });
    });

    bot.hears('📞 Aloqa va Manzil', async (ctx) => {
      upsertTelegramUser(ctx);
      const clinicName = getSetting('clinic_name');
      const phone = getSetting('clinic_phone');
      const address = getSetting('clinic_address');
      const hours = getSetting('working_hours');
      await ctx.reply(
        `🏥 *${clinicName}*\n\n` +
        `📍 *Manzil:* ${address}\n` +
        `📞 *Telefon:* ${phone}\n` +
        `🕒 *Ish vaqti:* ${hours}`,
        { parse_mode: 'Markdown', reply_markup: mainKeyboard() }
      );
    });

    bot.hears('📋 Mening arizalarim', async (ctx) => {
      upsertTelegramUser(ctx);
      const chatId = String(ctx.chat.id);
      const rows = db.prepare(
        'SELECT * FROM appointments WHERE telegram_chat_id = ? ORDER BY id DESC LIMIT 5'
      ).all(chatId);

      if (!rows.length) {
        return ctx.reply(
          'Sizda hali arizalar mavjud emas. *📅 Qabulga yozilish* tugmasi orqali ro\'yxatdan o\'tishingiz mumkin.',
          { parse_mode: 'Markdown', reply_markup: mainKeyboard() }
        );
      }

      let msg = '📋 *So\'nggi arizalaringiz:*\n\n';
      for (const r of rows) {
        const statusLabel = STATUS_LABELS[r.status] || r.status;
        msg += `#${r.id} — *${r.service_name}*\n` +
          `📅 Sana: ${r.preferred_date} | 🕒 ${r.preferred_time}\n` +
          `Holat: ${statusLabel}\n` +
          (r.admin_note ? `💬 Izoh: ${r.admin_note}\n` : '') +
          `\n`;
      }
      await ctx.reply(msg, { parse_mode: 'Markdown', reply_markup: mainKeyboard() });
    });

    bot.hears('📅 Qabulga yozilish', async (ctx) => {
      upsertTelegramUser(ctx);
      const chatId = String(ctx.chat.id);
      const services = db.prepare('SELECT id, title, price_display FROM services WHERE active = 1 ORDER BY sort_order ASC, id ASC').all();
      if (!services.length) {
        return ctx.reply('Kechirasiz, hozircha xizmatlar mavjud emas.');
      }

      sessions.set(chatId, { step: 'select_service', data: {} });
      const kb = new InlineKeyboard();
      for (const s of services) {
        kb.text(`${s.title} (${s.price_display})`, `svc:${s.id}`).row();
      }
      kb.text('❌ Bekor qilish', 'cancel_flow');

      await ctx.reply('1️⃣ Qaysi xizmat turiga yozilmoqchisiz?', { reply_markup: kb });
    });

    // Inline callback queries for booking steps
    bot.callbackQuery('cancel_flow', async (ctx) => {
      sessions.delete(String(ctx.chat.id));
      await ctx.answerCallbackQuery('Bekor qilindi');
      await ctx.editMessageText('❌ Ro\'yxatdan o\'tish bekor qilindi.');
    });

    bot.callbackQuery(/^svc:(\d+)$/, async (ctx) => {
      const chatId = String(ctx.chat.id);
      const serviceId = Number(ctx.match[1]);
      const svc = db.prepare('SELECT * FROM services WHERE id = ?').get(serviceId);
      if (!svc) {
        return ctx.answerCallbackQuery('Xizmat topilmadi');
      }

      const session = sessions.get(chatId) || { data: {} };
      session.step = 'select_date';
      session.data.service_id = svc.id;
      session.data.service_name = svc.title;
      sessions.set(chatId, session);

      const dates = getUpcomingDates();
      const kb = new InlineKeyboard();
      dates.forEach((d, idx) => {
        kb.text(d.label, `date:${d.iso}`);
        if (idx % 2 === 1) kb.row();
      });
      kb.row().text('❌ Bekor qilish', 'cancel_flow');

      await ctx.answerCallbackQuery();
      await ctx.editMessageText(
        `✅ Tanlangan xizmat: *${svc.title}*\n\n2️⃣ Qaysi sanaga yozilmoqchisiz?`,
        { parse_mode: 'Markdown', reply_markup: kb }
      );
    });

    bot.callbackQuery(/^date:(\d{4}-\d{2}-\d{2})$/, async (ctx) => {
      const chatId = String(ctx.chat.id);
      const dateStr = ctx.match[1];
      const session = sessions.get(chatId);
      if (!session) return ctx.answerCallbackQuery('Sessiya tugagan, qaytadan boshlang');

      session.step = 'select_time';
      session.data.preferred_date = dateStr;
      sessions.set(chatId, session);

      const times = ['09:30', '11:00', '12:30', '14:00', '15:30', '17:00', '18:30'];
      const kb = new InlineKeyboard();
      times.forEach((t, idx) => {
        kb.text(`🕒 ${t}`, `time:${t}`);
        if (idx % 3 === 2) kb.row();
      });
      kb.row().text('❌ Bekor qilish', 'cancel_flow');

      await ctx.answerCallbackQuery();
      await ctx.editMessageText(
        `✅ Xizmat: *${session.data.service_name}*\n📅 Sana: *${dateStr}*\n\n3️⃣ Qulay vaqtni tanlang:`,
        { parse_mode: 'Markdown', reply_markup: kb }
      );
    });

    bot.callbackQuery(/^time:(\d{2}:\d{2})$/, async (ctx) => {
      const chatId = String(ctx.chat.id);
      const timeStr = ctx.match[1];
      const session = sessions.get(chatId);
      if (!session) return ctx.answerCallbackQuery('Sessiya tugagan, qaytadan boshlang');

      session.step = 'enter_name';
      session.data.preferred_time = timeStr;
      sessions.set(chatId, session);

      const fullName = [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ');
      const kb = new InlineKeyboard();
      if (fullName) {
        kb.text(`👤 ${fullName}`, 'use_tg_name').row();
      }
      kb.text('❌ Bekor qilish', 'cancel_flow');

      await ctx.answerCallbackQuery();
      await ctx.editMessageText(
        `✅ Vaqt: *${timeStr}*\n\n4️⃣ Ism va familiyangizni yozing (yoki quyidagi tugmani bosing):`,
        { parse_mode: 'Markdown', reply_markup: kb }
      );
    });

    bot.callbackQuery('use_tg_name', async (ctx) => {
      const chatId = String(ctx.chat.id);
      const session = sessions.get(chatId);
      if (!session) return ctx.answerCallbackQuery('Sessiya tugagan');

      const fullName = [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ') || 'Mijoz';
      session.data.patient_name = fullName;
      session.step = 'enter_phone';
      sessions.set(chatId, session);

      await ctx.answerCallbackQuery();
      await askForPhone(ctx, fullName);
    });

    // Handle contact sharing
    bot.on('message:contact', async (ctx) => {
      const chatId = String(ctx.chat.id);
      const session = sessions.get(chatId);
      if (!session || session.step !== 'enter_phone') return;

      const phone = ctx.message.contact.phone_number;
      await finalizeBooking(ctx, session, phone);
    });

    // Handle text inputs for name & phone
    bot.on('message:text', async (ctx) => {
      const chatId = String(ctx.chat.id);
      const text = ctx.message.text.trim();

      if (text === '❌ Bekor qilish') {
        sessions.delete(chatId);
        return ctx.reply('Bekor qilindi.', { reply_markup: mainKeyboard() });
      }

      const session = sessions.get(chatId);
      if (!session) return;

      if (session.step === 'enter_name') {
        if (text.length < 2) {
          return ctx.reply('Iltimos, to\'liq ismingizni kiriting:');
        }
        session.data.patient_name = text;
        session.step = 'enter_phone';
        sessions.set(chatId, session);
        return askForPhone(ctx, text);
      }

      if (session.step === 'enter_phone') {
        const cleaned = text.replace(/[^\d+]/g, '');
        if (cleaned.length < 7) {
          return ctx.reply('Iltimos, to\'g\'ri telefon raqamini kiriting (masalan: +998901234567):');
        }
        return finalizeBooking(ctx, session, text);
      }
    });

    bot.start({
      onStart: () => {
        console.log(`[Telegram Bot] @${me.username} ishga tushdi!`);
      }
    });

    activeBot = bot;
    botState = { running: true, username: me.username || '', error: '' };
    setSetting('bot_username', me.username || '');
    return botState;
  } catch (err) {
    console.error('[Telegram Bot Start Failed]:', err.message);
    activeBot = null;
    botState = {
      running: false,
      username: '',
      error: err.message || 'Botni ishga tushirishda xatolik'
    };
    return botState;
  }
}

async function askForPhone(ctx, name) {
  const phoneKb = new Keyboard()
    .requestContact('📱 Telefon raqamni yuborish').row()
    .text('❌ Bekor qilish')
    .resized();

  await ctx.reply(
    `Rahmat, *${name}*!\n\n5️⃣ Bog'lanish uchun telefon raqamingizni yuboring (pastdagi tugmani bosing yoki raqamni yozing):`,
    { parse_mode: 'Markdown', reply_markup: phoneKb }
  );
}

async function finalizeBooking(ctx, session, phone) {
  const chatId = String(ctx.chat.id);
  const { service_id, service_name, preferred_date, preferred_time, patient_name } = session.data;

  const info = db.prepare(`
    INSERT INTO appointments (
      patient_name, phone, service_id, service_name,
      preferred_date, preferred_time, source, telegram_chat_id, telegram_username, status
    ) VALUES (?, ?, ?, ?, ?, ?, 'telegram', ?, ?, 'pending')
  `).run(
    patient_name,
    phone,
    service_id || null,
    service_name,
    preferred_date,
    preferred_time,
    chatId,
    ctx.from?.username || ''
  );

  db.prepare('UPDATE telegram_users SET phone = ? WHERE chat_id = ?').run(phone, chatId);
  sessions.delete(chatId);

  const newAppt = db.prepare('SELECT * FROM appointments WHERE id = ?').get(info.lastInsertRowid);

  await ctx.reply(
    `🎉 *Arizangiz muvaffaqiyatli qabul qilindi!*\n\n` +
    `🆔 Ariza raqami: *#${newAppt.id}*\n` +
    `👤 Bemor: *${patient_name}*\n` +
    `🏥 Xizmat: *${service_name}*\n` +
    `📅 Sana: *${preferred_date}*\n` +
    `🕒 Vaqt: *${preferred_time}*\n` +
    `📞 Telefon: *${phone}*\n\n` +
    `Administratorimiz tez orada arizangizni tasdiqlaydi va sizga shu yerda xabar keladi.`,
    { parse_mode: 'Markdown', reply_markup: mainKeyboard() }
  );

  await notifyAdminNewAppointment(newAppt);
}

export async function stopBot() {
  if (activeBot) {
    try {
      await activeBot.stop();
    } catch (e) {
      // ignore stop errors
    }
    activeBot = null;
  }
  botState = { running: false, username: '', error: '' };
}

export function getBotStatus() {
  return { ...botState };
}

export async function notifyAdminNewAppointment(appt) {
  if (!activeBot || !botState.running) return;
  const adminChatId = getSetting('admin_chat_id').trim();
  if (!adminChatId) return;

  const sourceLabel = appt.source === 'telegram' ? '🤖 Telegram Bot' : '🌐 Veb-sayt';
  try {
    await activeBot.api.sendMessage(
      adminChatId,
      `🔔 *Yangi qabul arizasi (#${appt.id})*\n\n` +
      `📌 Manba: ${sourceLabel}\n` +
      `👤 Bemor: *${appt.patient_name}*\n` +
      `📞 Telefon: *${appt.phone}*\n` +
      `🏥 Xizmat: *${appt.service_name}*\n` +
      `📅 Sana: ${appt.preferred_date} | 🕒 ${appt.preferred_time}\n` +
      (appt.notes ? `📝 Izoh: ${appt.notes}\n` : ''),
      { parse_mode: 'Markdown' }
    );
  } catch (err) {
    console.error('[Notify Admin Failed]:', err.message);
  }
}

export async function notifyPatientStatusChange(appt) {
  if (!activeBot || !botState.running) return;
  if (!appt.telegram_chat_id) return;

  const statusLabel = STATUS_LABELS[appt.status] || appt.status;
  try {
    await activeBot.api.sendMessage(
      appt.telegram_chat_id,
      `📢 *Arizangiz holati yangilandi (#${appt.id})*\n\n` +
      `🏥 Xizmat: *${appt.service_name}*\n` +
      `📅 Sana: ${appt.preferred_date} | 🕒 ${appt.preferred_time}\n` +
      `📊 Yangi holat: *${statusLabel}*\n` +
      (appt.admin_note ? `💬 Klinika izohi: ${appt.admin_note}` : ''),
      { parse_mode: 'Markdown' }
    );
  } catch (err) {
    console.error('[Notify Patient Failed]:', err.message);
  }
}
