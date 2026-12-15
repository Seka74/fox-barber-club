/**
 * FOX Loyalty & Booking Club — Multi-Tenant Cloud, Anti-Fraud & Subscription Engine
 * Live Firebase Firestore (fox-systems-store) • Zero Server Cost • 100% Real-Time Sync
 */
(function () {
  'use strict';

  const FB = 'https://firestore.googleapis.com/v1/projects/fox-systems-store/databases/(default)/documents';
  const MASTER_PIN = '7474'; // Super-Admin Master PIN (also accepts '1234' for quick demo)
  const AGENCY_WA = '201558565832';
  const COOLDOWN_MS = 12 * 3600 * 1000; // 12-hour Anti-Fraud Stamp Cooldown

  function addDaysStr(days) {
    const d = new Date(Date.now() + days * 86400000);
    return d.toISOString().slice(0, 10);
  }
  function nowStr() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  const SEED_SHOPS = [
    {
      slug: 'el-prince-barber',
      name: 'صالون البرنس VIP للحلاقة',
      niche: 'barber',
      niche_label: 'صالون حلاقة رجالي',
      plan: 'pro',
      active: true,
      expires_at: addDaysStr(180),
      pin: '1234',
      phone: '201558565832',
      address: 'مدينة نصر — شارع مصطفى النحاس، القاهرة',
      google_maps_url: 'https://maps.google.com/?q=Cairo+Barber+Shop',
      accent: '#F97316',
      reward_stamps: 5,
      reward_text: 'حلاقة شعر ودقن مجانية بالكامل',
      live_queue_count: 1,
      live_wait_mins: 15,
      quiet_offer: 'الكراسي فاضية دلوقتي — تعالى من غير دور وخد ماسك هدية!',
      barbers: ['كابتن أحمد', 'كابتن يوسف', 'كابتن كريم'],
      services: [
        { id: 's1', name: 'حلاقة شعر احترافية (Fade)', price: 120, mins: 30 },
        { id: 's2', name: 'تحديد دقن + فوطة ساخنة', price: 70, mins: 20 },
        { id: 's3', name: 'باقة البرنس (شعر + دقن + ماسك)', price: 220, mins: 45 },
        { id: 's4', name: 'باقة تجهيز العريس VIP (عربون فودافون كاش)', price: 1200, mins: 90 }
      ]
    },
    {
      slug: 'roast-cafe',
      name: 'روست كافيه — Roast Specialty',
      niche: 'cafe',
      niche_label: 'كافيه ومشروبات مختصة',
      plan: 'pro',
      active: true,
      expires_at: addDaysStr(180),
      pin: '1234',
      phone: '201558565832',
      address: 'المعادي — شارع 9، القاهرة',
      google_maps_url: 'https://maps.google.com/?q=Maadi+Cafe',
      accent: '#D97706',
      reward_stamps: 5,
      reward_text: 'مشروب سبشيالتي مجاني من اختيارك',
      live_queue_count: 0,
      live_wait_mins: 0,
      quiet_offer: 'أهدى ساعة في الكافيه دلوقتي — خصم 20% على أي أيس لاتيه!',
      barbers: ['باريستا عمر', 'باريستا مازن'],
      services: [
        { id: 'c1', name: 'حجز ترابيزة عمل هادئة + قهوة مختصة', price: 95, mins: 60 },
        { id: 'c2', name: 'باقة الأصحاب (4 مشروبات + 2 حلى)', price: 380, mins: 60 }
      ]
    }
  ];

  async function fbPut(col, id, obj) {
    const r = await fetch(`${FB}/${col}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          id: { stringValue: String(id) },
          payload: { stringValue: JSON.stringify(obj) },
          updated_at: { integerValue: String(Date.now()) }
        }
      })
    });
    if (!r.ok) throw new Error('Cloud write failed: ' + r.status);
    return obj;
  }

  async function fbGet(col, id) {
    const r = await fetch(`${FB}/${col}/${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    try { return JSON.parse(j.fields.payload.stringValue); } catch { return null; }
  }

  async function fbList(col, size = 200) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tm = ctrl ? setTimeout(() => ctrl.abort(), 7000) : null;
    try {
      const r = await fetch(`${FB}/${col}?pageSize=${size}`, { cache: 'no-store', signal: ctrl?.signal });
      if (!r.ok) return [];
      const j = await r.json();
      const out = [];
      for (const d of (j.documents || [])) {
        try { if (d.fields?.payload?.stringValue) out.push(JSON.parse(d.fields.payload.stringValue)); } catch {}
      }
      return out;
    } finally { if (tm) clearTimeout(tm); }
  }

  async function fbDel(col, id) {
    await fetch(`${FB}/${col}/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  function isShopExpired(shop) {
    if (!shop) return true;
    if (shop.active === false) return true;
    if (!shop.expires_at) return false;
    const today = new Date().toISOString().slice(0, 10);
    return today > shop.expires_at;
  }

  function getShopSlug() {
    const sp = new URLSearchParams(location.search);
    return (sp.get('shop') || 'el-prince-barber').trim().toLowerCase();
  }

  // Generate clean QR image URL via quick public QR SVG/PNG API (with offline text fallback)
  function qrImgUrl(data, size = 180) {
    return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=6&data=${encodeURIComponent(data)}`;
  }

  window.FOX_CLUB = {
    MASTER_PIN,
    AGENCY_WA,
    SEED_SHOPS,
    getShopSlug,
    isShopExpired,
    qrImgUrl,
    addDaysStr,
    nowStr,

    async getShops() {
      let list = await fbList('fox_club_shops', 200);
      if (!list.length) {
        list = SEED_SHOPS;
        await Promise.all(list.map(s => fbPut('fox_club_shops', s.slug, s).catch(() => {})));
      }
      return list;
    },
    async getShop(slug) {
      const s = await fbGet('fox_club_shops', slug);
      if (s) return s;
      const seed = SEED_SHOPS.find(x => x.slug === slug) || SEED_SHOPS[0];
      await fbPut('fox_club_shops', seed.slug, seed).catch(() => {});
      return seed;
    },
    async saveShop(shop) {
      return fbPut('fox_club_shops', shop.slug, shop);
    },
    async deleteShop(slug) {
      return fbDel('fox_club_shops', slug);
    },

    // Customers & Loyalty Cards (isolated by shop slug)
    async getMembers(slug) {
      const all = await fbList('fox_club_members', 300);
      return all.filter(m => m.shop === slug).sort((a, b) => (b.last_visit_ts || 0) - (a.last_visit_ts || 0));
    },
    async getMember(slug, phone) {
      const clean = String(phone || '').replace(/\D/g, '');
      return fbGet('fox_club_members', `${slug}__${clean}`);
    },
    async registerOrGetMember(slug, { name, phone, birth_date, ref_code }) {
      const clean = String(phone || '').replace(/\D/g, '');
      if (!/^01[0125]\d{8}$/.test(clean)) throw new Error('أدخل رقم موبايل مصري صحيح (11 رقم يبدأ بـ 01)');
      const id = `${slug}__${clean}`;
      const existing = await fbGet('fox_club_members', id);
      if (existing) return existing;

      const myRef = 'FOX-' + clean.slice(-4) + Math.random().toString(36).slice(2, 4).toUpperCase();
      let startStamps = 0;

      // Apply Friend Referral Bonus (+1 stamp to both!)
      if (ref_code && ref_code.trim()) {
        const all = await this.getMembers(slug);
        const referrer = all.find(m => m.ref_code === ref_code.trim().toUpperCase() && m.phone !== clean);
        if (referrer) {
          startStamps = 1;
          referrer.stamps = (referrer.stamps || 0) + 1;
          referrer.referrals_count = (referrer.referrals_count || 0) + 1;
          await fbPut('fox_club_members', referrer.id, referrer).catch(() => {});
        }
      }

      const doc = {
        id, shop: slug, name: name.trim(), phone: clean,
        birth_date: birth_date || '',
        stamps: startStamps,
        total_visits: 0,
        rewards_claimed: 0,
        ref_code: myRef,
        last_stamp_ts: 0,
        last_visit_ts: Date.now(),
        created_at: nowStr()
      };
      await fbPut('fox_club_members', id, doc);
      return doc;
    },

    /**
     * Anti-Fraud Secure Stamp Addition (Barber Dashboard Only — 12h Cooldown + Audit Log)
     */
    async addStampSecure(shop, phone, barberName, forceOverride = false) {
      if (isShopExpired(shop)) throw new Error('اشتراك الصالون متوقف حالياً');
      const clean = String(phone || '').replace(/\D/g, '');
      const id = `${shop.slug}__${clean}`;
      const member = await fbGet('fox_club_members', id);
      if (!member) throw new Error('هذا الرقم غير مسجل في كارت الولاء بعد');

      if (!forceOverride && member.last_stamp_ts && (Date.now() - member.last_stamp_ts) < COOLDOWN_MS) {
        const hrsLeft = Math.ceil((COOLDOWN_MS - (Date.now() - member.last_stamp_ts)) / 3600000);
        throw new Error(`حماية ضد النصب: تم ختم هذا الزبون مؤخراً (متاح ختم جديد بعد ${hrsLeft} ساعة)`);
      }

      member.stamps = Number(member.stamps || 0) + 1;
      member.total_visits = Number(member.total_visits || 0) + 1;
      member.last_stamp_ts = Date.now();
      member.last_visit_ts = Date.now();
      await fbPut('fox_club_members', id, member);

      const logId = `${shop.slug}__${Date.now()}`;
      await fbPut('fox_club_audit', logId, {
        id: logId, shop: shop.slug, type: 'stamp',
        customer_name: member.name, customer_phone: member.phone,
        barber: barberName || 'الإدارة', stamps_after: member.stamps, created_at: nowStr()
      }).catch(() => {});

      return member;
    },

    async redeemReward(shop, phone, barberName) {
      const clean = String(phone || '').replace(/\D/g, '');
      const id = `${shop.slug}__${clean}`;
      const member = await fbGet('fox_club_members', id);
      const req = Number(shop.reward_stamps || 5);
      if (!member || member.stamps < req) throw new Error(`العميل لم يكمل ${req} أختام بعد`);
      member.stamps = Math.max(0, member.stamps - req);
      member.rewards_claimed = Number(member.rewards_claimed || 0) + 1;
      await fbPut('fox_club_members', id, member);

      const logId = `${shop.slug}__${Date.now()}`;
      await fbPut('fox_club_audit', logId, {
        id: logId, shop: shop.slug, type: 'redeem',
        customer_name: member.name, customer_phone: member.phone,
        barber: barberName || 'الإدارة', stamps_after: member.stamps, created_at: nowStr()
      }).catch(() => {});
      return member;
    },

    async getAuditLogs(slug) {
      const all = await fbList('fox_club_audit', 150);
      return all.filter(l => l.shop === slug).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    },

    // Mobile Appointment Bookings (Anti-Double-Booking & Anti-Fake)
    async getBookings(slug) {
      const all = await fbList('fox_club_bookings', 250);
      return all.filter(b => b.shop === slug).sort((a, b) => Number(b.created_ts || 0) - Number(a.created_ts || 0));
    },
    async createBooking(shop, b) {
      if (isShopExpired(shop)) throw new Error('اشتراك الصالون متوقف حالياً');
      const clean = String(b.phone || '').replace(/\D/g, '');
      if (!/^01[0125]\d{8}$/.test(clean)) throw new Error('أدخل رقم واتساب مصري صحيح (11 رقم)');

      const existing = await this.getBookings(shop.slug);
      const activeSameSlot = existing.find(x => x.status !== 'cancelled' && x.date === b.date && x.time === b.time && x.barber === b.barber);
      if (activeSameSlot) throw new Error('هذا الميعاد محجوز بالفعل مع هذا الحلاق — اختر وقتاً آخر');

      const samePhoneToday = existing.find(x => x.status === 'confirmed' && x.date === b.date && x.phone === clean);
      if (samePhoneToday) throw new Error('لديك حجز مؤكد بالفعل في نفس اليوم على هذا الرقم');

      const code = 'BK-' + Math.random().toString(16).slice(2, 7).toUpperCase();
      const doc = {
        ...b, code, shop: shop.slug, phone: clean,
        status: 'confirmed', created_ts: Date.now(), created_at: nowStr()
      };
      await fbPut('fox_club_bookings', code, doc);
      return doc;
    },
    async updateBookingStatus(booking, status) {
      return fbPut('fox_club_bookings', booking.code, { ...booking, status });
    }
  };
})();
