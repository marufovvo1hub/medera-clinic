import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = path.join(__dirname, '..', 'clinic.db');

export const db = new DatabaseSync(dbPath);

// Enable WAL mode and foreign keys for reliability
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      price INTEGER NOT NULL,
      price_display TEXT NOT NULL,
      duration TEXT DEFAULT '45 daqiqa',
      is_popular INTEGER DEFAULT 0,
      sort_order INTEGER DEFAULT 0,
      active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS before_after (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      before_image TEXT NOT NULL,
      after_image TEXT NOT NULL,
      doctor_name TEXT DEFAULT '',
      duration_text TEXT DEFAULT '',
      active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS faqs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0,
      active INTEGER DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      service_id INTEGER,
      service_name TEXT NOT NULL,
      preferred_date TEXT NOT NULL,
      preferred_time TEXT NOT NULL,
      notes TEXT DEFAULT '',
      admin_note TEXT DEFAULT '',
      source TEXT DEFAULT 'website',
      telegram_chat_id TEXT DEFAULT '',
      telegram_username TEXT DEFAULT '',
      status TEXT DEFAULT 'pending',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS telegram_users (
      chat_id TEXT PRIMARY KEY,
      username TEXT DEFAULT '',
      first_name TEXT DEFAULT '',
      last_name TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  seedInitialData();
}

function seedInitialData() {
  // Seed default admin
  const adminUsername = process.env.ADMIN_USERNAME || 'admin';
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
  const existingAdmin = db.prepare('SELECT id FROM admins WHERE username = ?').get(adminUsername);
  if (!existingAdmin) {
    const hash = bcrypt.hashSync(adminPassword, 10);
    db.prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)').run(adminUsername, hash);
  }

  // Seed default settings
  const defaultSettings = {
    bot_token: process.env.BOT_TOKEN || '',
    admin_chat_id: process.env.ADMIN_CHAT_ID || '',
    clinic_name: 'MEDERA Klinikasi',
    clinic_phone: '+998 (71) 200-45-55',
    clinic_address: 'Toshkent sh., Mirzo Ulug\'bek tumani, Mustaqillik shoh ko\'chasi, 78-uy',
    working_hours: 'Du – Sha: 08:30 – 20:00 | Yakshanba: 09:00 – 16:00',
    bot_username: ''
  };

  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }

  // Seed services if empty
  const serviceCount = db.prepare('SELECT COUNT(*) as cnt FROM services').get().cnt;
  if (serviceCount === 0) {
    const services = [
      {
        title: 'Estetik Vinirlar (E-max)',
        category: 'Estetik stomatologiya',
        description: 'Tishlarni charxlamasdan tabiiy va mukammal tabassum yaratish. Germaniya texnologiyasi asosida.',
        price: 2800000,
        price_display: '2 800 000 so\'m',
        duration: '60 daqiqa',
        is_popular: 1,
        sort_order: 1
      },
      {
        title: 'Professional Tish Oqartirish (ZOOM 4)',
        category: 'Estetik stomatologiya',
        description: 'Emalga zarar yetkazmasdan tishlarni 6–8 tongacha xavfsiz va og\'riqsiz oqartirish.',
        price: 1450000,
        price_display: '1 450 000 so\'m',
        duration: '50 daqiqa',
        is_popular: 1,
        sort_order: 2
      },
      {
        title: 'Breket o\'rnatish (Metall / Keramik)',
        category: 'Ortodontiya',
        description: 'Tish qatorini va tishlamni to\'g\'rilash uchun zamonaviy AQSh (Ormco) breket tizimlari.',
        price: 4500000,
        price_display: '4 500 000 so\'m',
        duration: '75 daqiqa',
        is_popular: 1,
        sort_order: 3
      },
      {
        title: 'Shveytsariya Implantatsiyasi (Straumann)',
        category: 'Implantatsiya',
        description: 'Umrbod kafolatga ega premium tish implantlari va 3D raqamli rejalashtirish.',
        price: 6500000,
        price_display: '6 500 000 so\'m',
        duration: '90 daqiqa',
        is_popular: 0,
        sort_order: 4
      },
      {
        title: 'Professional Tish Tozalash (AirFlow)',
        category: 'Estetik stomatologiya',
        description: 'Tish toshlari va karashlarni ultratovush hamda AirFlow yordamida og\'riqsiz tozalash.',
        price: 450000,
        price_display: '450 000 so\'m',
        duration: '40 daqiqa',
        is_popular: 0,
        sort_order: 5
      },
      {
        title: 'Kompleks Stomatologik Ko\'rik va 3D Rentgen',
        category: 'Diagnostika',
        description: 'Klinika bosh shifokori ko\'rigi, raqamli 3D tomografiya va individual davolash rejasi.',
        price: 250000,
        price_display: '250 000 so\'m',
        duration: '30 daqiqa',
        is_popular: 0,
        sort_order: 6
      }
    ];

    const insertSvc = db.prepare(`
      INSERT INTO services (title, category, description, price, price_display, duration, is_popular, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of services) {
      insertSvc.run(s.title, s.category, s.description, s.price, s.price_display, s.duration, s.is_popular, s.sort_order);
    }
  }

  // Seed Before/After if empty
  const baCount = db.prepare('SELECT COUNT(*) as cnt FROM before_after').get().cnt;
  if (baCount === 0) {
    const cases = [
      {
        title: 'E-max Keramik Vinirlar va Oqartirish',
        category: 'Estetik stomatologiya',
        description: 'Yuqori va pastki jag\' tishlariga 10 ta ultra-yupqa E-max vinir o\'rnatildi. Tabiiy shaffoflik va mukammal simmetriya.',
        before_image: '/images/before-veneers.jpg',
        after_image: '/images/after-veneers.jpg',
        doctor_name: 'Dr. Sardorbek Alimov',
        duration_text: '7 kun (2 tashrif)'
      },
      {
        title: 'Breket o\'rnatish (Ortodontik davolash)',
        category: 'Ortodontiya',
        description: 'Keramik breket tizimi yordamida qiyshiq tish qatori to\'liq tekislandi va tabiiy tishlam tiklandi.',
        before_image: '/images/before-braces.jpg',
        after_image: '/images/after-braces.jpg',
        doctor_name: 'Dr. Madina Karimova',
        duration_text: '10 oy'
      }
    ];

    const insertBa = db.prepare(`
      INSERT INTO before_after (title, category, description, before_image, after_image, doctor_name, duration_text)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of cases) {
      insertBa.run(c.title, c.category, c.description, c.before_image, c.after_image, c.doctor_name, c.duration_text);
    }
  }

  // Seed FAQs if empty
  const faqCount = db.prepare('SELECT COUNT(*) as cnt FROM faqs').get().cnt;
  if (faqCount === 0) {
    const faqs = [
      {
        question: 'Qabulga qanday qilib navbatsiz yozilish mumkin?',
        answer: 'Saytimizdagi "Qabulga yozilish" tugmasi orqali yoki rasmiy Telegram botimiz yordamida atigi 1 daqiqada o\'zingizga qulay sana va vaqtni band qilishingiz mumkin. Administratorimiz arizangizni darhol tasdiqlaydi.',
        sort_order: 1
      },
      {
        question: 'Muolajalar og\'riqsiz o\'tadimi?',
        answer: 'Ha, klinikamizda barcha stomatologik va kosmetologik muolajalar zamonaviy kompyuterlashtirilgan og\'riqsizlantirish (anesteziya) hamda eng so\'nggi avlod lazer uskunalari yordamida mutlaqo og\'riqsiz o\'tkaziladi.',
        sort_order: 2
      },
      {
        question: 'Vinirlar va implantlarga kafolat beriladimi?',
        answer: 'Albatta! E-max vinirlarga 10 yilgacha, Shveytsariyaning Straumann implantlariga esa ishlab chiqaruvchi tomonidan umrbod rasmiy kafolat taqdim etiladi.',
        sort_order: 3
      },
      {
        question: 'To\'lovni bo\'lib-bo\'lib (muddatli to\'lov) amalga oshirish mumkinmi?',
        answer: 'Ha, 1 500 000 so\'mdan yuqori bo\'lgan barcha davolash va estetik xizmatlar uchun 3 oydan 12 oygacha foizsiz muddatli to\'lov imkoniyati mavjud.',
        sort_order: 4
      },
      {
        question: 'Telegram bot orqali yozilsam, qabul holatini ko\'ra olamanmi?',
        answer: 'Ha! Telegram botimiz to\'g\'ridan-to\'g\'ri klinika admin paneliga ulangan. Admin sizning arizangizni tasdiqlashi yoki o\'zgartirishi bilan sizga Telegram orqali avtomatik xabarnoma keladi.',
        sort_order: 5
      }
    ];

    const insertFaq = db.prepare('INSERT INTO faqs (question, answer, sort_order) VALUES (?, ?, ?)');
    for (const f of faqs) {
      insertFaq.run(f.question, f.answer, f.sort_order);
    }
  }
}

export function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : '';
}

export function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, value ?? '');
}
