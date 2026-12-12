export default async () => {
  const data = {
    clinic: {
      name: 'MEDERA Klinikasi',
      phone: '+998 (71) 200-45-55',
      address: "Toshkent sh., Mirzo Ulug'bek tumani, Mustaqillik shoh ko'chasi, 78-uy",
      working_hours: 'Du – Sha: 08:30 – 20:00 | Yakshanba: 09:00 – 16:00',
      bot_username: 'modera_clinic_bot'
    },
    services: [
      {
        id: 8,
        title: 'Estetik Vinirlar (E-max)',
        category: 'Estetik stomatologiya',
        description: "Tishlarni charxlamasdan tabiiy va mukammal tabassum yaratish. Germaniya texnologiyasi asosida.",
        price: 2800000,
        price_display: "2 800 000 so'm",
        duration: '60 daqiqa',
        is_popular: 1
      },
      {
        id: 9,
        title: 'Professional Tish Oqartirish (ZOOM 4)',
        category: 'Estetik stomatologiya',
        description: "Emalga zarar yetkazmasdan tishlarni 6–8 tongacha xavfsiz va og'riqsiz oqartirish.",
        price: 1450000,
        price_display: "1 450 000 so'm",
        duration: '50 daqiqa',
        is_popular: 1
      },
      {
        id: 10,
        title: "Breket o'rnatish (Metall / Keramik)",
        category: 'Ortodontiya',
        description: "Tish qatorini va tishlamni to'g'rilash uchun zamonaviy AQSh (Ormco) breket tizimlari.",
        price: 4500000,
        price_display: "4 500 000 so'm",
        duration: '75 daqiqa',
        is_popular: 1
      },
      {
        id: 11,
        title: 'Shveytsariya Implantatsiyasi (Straumann)',
        category: 'Implantatsiya',
        description: 'Umrbod kafolatga ega premium tish implantlari va 3D raqamli rejalashtirish.',
        price: 6500000,
        price_display: "6 500 000 so'm",
        duration: '90 daqiqa',
        is_popular: 0
      },
      {
        id: 12,
        title: 'Professional Tish Tozalash (AirFlow)',
        category: 'Estetik stomatologiya',
        description: "Tish toshlari va karashlarni ultratovush hamda AirFlow yordamida og'riqsiz tozalash.",
        price: 450000,
        price_display: "450 000 so'm",
        duration: '40 daqiqa',
        is_popular: 0
      },
      {
        id: 13,
        title: "Kompleks Stomatologik Ko'rik va 3D Rentgen",
        category: 'Diagnostika',
        description: "Klinika bosh shifokori ko'rigi, raqamli 3D tomografiya va individual davolash rejasi.",
        price: 250000,
        price_display: "250 000 so'm",
        duration: '30 daqiqa',
        is_popular: 0
      }
    ],
    beforeAfter: [
      {
        id: 3,
        title: 'E-max Keramik Vinirlar va Oqartirish',
        category: 'Estetik stomatologiya',
        description: "Yuqori va pastki jag' tishlariga 10 ta ultra-yupqa E-max vinir o'rnatildi. Tabiiy shaffoflik va mukammal simmetriya.",
        before_image: '/images/before-veneers.jpg',
        after_image: '/images/after-veneers.jpg',
        doctor_name: 'Dr. Sardorbek Alimov',
        duration_text: '7 kun (2 tashrif)'
      },
      {
        id: 4,
        title: "Breket o'rnatish (Ortodontik davolash)",
        category: 'Ortodontiya',
        description: "Keramik breket tizimi yordamida qiyshiq tish qatori to'liq tekislandi va tabiiy tishlam tiklandi.",
        before_image: '/images/before-braces.jpg',
        after_image: '/images/after-braces.jpg',
        doctor_name: 'Dr. Madina Karimova',
        duration_text: '10 oy'
      }
    ],
    faqs: [
      {
        id: 1,
        question: 'Qabulga qanday qilib navbatsiz yozilish mumkin?',
        answer: "Rasmiy Telegram botimiz (@modera_clinic_bot) orqali atigi 1 daqiqada o'zingizga qulay sana va vaqtni band qilishingiz mumkin. Administratorimiz arizangizni darhol tasdiqlaydi."
      },
      {
        id: 2,
        question: "Muolajalar og'riqsiz o'tadimi?",
        answer: "Ha, klinikamizda barcha stomatologik muolajalar zamonaviy kompyuterlashtirilgan og'riqsizlantirish (anesteziya) yordamida mutlaqo og'riqsiz o'tkaziladi."
      },
      {
        id: 3,
        question: 'Vinirlar va implantlarga kafolat beriladimi?',
        answer: 'Albatta! E-max vinirlarga 10 yilgacha, Shveytsariyaning Straumann implantlariga esa ishlab chiqaruvchi tomonidan umrbod rasmiy kafolat taqdim etiladi.'
      },
      {
        id: 4,
        question: "To'lovni bo'lib-bo'lib (muddatli to'lov) amalga oshirish mumkinmi?",
        answer: "Ha, 1 500 000 so'mdan yuqori bo'lgan barcha davolash va estetik xizmatlar uchun 3 oydan 12 oygacha foizsiz muddatli to'lov imkoniyati mavjud."
      },
      {
        id: 5,
        question: "Telegram bot orqali yozilsam, qabul holatini ko'ra olamanmi?",
        answer: "Ha! Telegram botimiz to'g'ridan-to'g'ri klinika admin paneliga ulangan. Admin sizning arizangizni tasdiqlashi yoki o'zgartirishi bilan sizga Telegram orqali avtomatik xabarnoma keladi."
      }
    ]
  };

  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
};
