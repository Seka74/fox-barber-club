/**
 * FOX Barber Pro v3.0 — Multi-Tenant Cloud, Real-Time Chair Queue, Smart Skip Shift & Full Owner CRUD
 * Zero Server Cost (Firebase Firestore Spark) • 2-Tier Model (Basic / Premium)
 */
(function () {
  'use strict';

  const FB = 'https://firestore.googleapis.com/v1/projects/fox-systems-store/databases/(default)/documents';
  const MASTER_PIN = '7474';
  const AGENCY_WA = '201558565832';
  const COOLDOWN_MS = 12 * 3600 * 1000;

  function addDaysStr(days) {
    return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  }
  function nowStr() {
    const d = new Date(), p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function buildTimeSlots(openHour = 12, closeHour = 24) {
    const out = [];
    const start = Math.max(6, Math.min(22, Number(openHour || 12)));
    const end = Math.max(start + 1, Math.min(24, Number(closeHour || 24)));
    for (let h = start; h < end; h++) {
      for (const m of [0, 30]) {
        const h12 = h % 12 === 0 ? 12 : h % 12;
        const ap = h < 12 ? 'AM' : 'PM';
        out.push(`${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`);
      }
    }
    return out;
  }

  function shiftSlotBack30(slot, allSlots) {
    const idx = allSlots.indexOf(slot);
    if (idx > 0) return allSlots[idx - 1];
    return slot;
  }

  const SEED_SHOPS = [
    {
      slug: 'el-prince-barber',
      name: 'صالون البرنس VIP للحلاقة',
      niche: 'barber',
      niche_label: 'صالون حلاقة رجالي فاخر',
      plan: 'premium',
      active: true,
      expires_at: addDaysStr(180),
      pin: '1234',
      phone: '201558565832',
      address: 'مدينة نصر — شارع مصطفى النحاس، القاهرة',
      google_maps_url: 'https://maps.google.com/?q=Cairo+Barber+Shop',
      accent: '#D4AF37',
      open_hour: 12,
      close_hour: 24,
      off_day: -1,
      reward_stamps: 5,
      reward_text: 'حلاقة شعر ودقن مجانية بالكامل',
      quiet_offer: 'الكراسي فاضية دلوقتي — تعالى من غير دور وخد ماسك فحم هدية!',
      chairs: [
        { id: 'ch1', name: 'كرسي #1', barber: 'كابتن أحمد', specialty: 'Skin Fade & تدريج', status: 'busy', waiting_walkins: 1 },
        { id: 'ch2', name: 'كرسي #2', barber: 'كابتن يوسف', specialty: 'نحت دقن وكلاسيك', status: 'free', waiting_walkins: 0 },
        { id: 'ch3', name: 'كرسي #3', barber: 'كابتن كريم', specialty: 'تجهيز عرسان VIP', status: 'free', waiting_walkins: 0 }
      ],
      services: [
        { id: 's1', name: 'حلاقة شعر احترافية (Fade)', price: 120, mins: 30 },
        { id: 's2', name: 'تحديد دقن + فوطة ساخنة', price: 70, mins: 20 },
        { id: 's3', name: 'باقة البرنس (شعر + دقن + ماسك)', price: 220, mins: 45 },
        { id: 's4', name: 'باقة تجهيز العريس VIP', price: 1200, mins: 90 }
      ],
      addons: [
        { id: 'a1', name: 'ماسك فحم', price: 40 },
        { id: 'a2', name: 'فوطة ساخنة', price: 30 },
        { id: 'a3', name: 'تنظيف بشرة بخار', price: 80 }
      ],
      products: [
        { id: 'p1', name: 'واكس شعر مطفي Matte Clay', price: 180, desc: 'ثبات قوي بدون لمعة' },
        { id: 'p2', name: 'زيت أرجان طبيعي للدقن', price: 220, desc: 'تنعيم وتغذية ورائحة فاخرة' },
        { id: 'p3', name: 'باودر فوليوم وتكثيف فوري', price: 160, desc: 'مناسب لقصّات الـ Fade والـ Crop' }
      ],
      daily_stats: { date: new Date().toISOString().slice(0, 10), revenue: 0, cuts: 0, by_barber: {} }
    },
    {
      slug: 'roast-cafe',
      name: 'روست كافيه — Roast Specialty',
      niche: 'cafe',
      niche_label: 'كافيه ومشروبات مختصة',
      plan: 'basic',
      active: true,
      expires_at: addDaysStr(180),
      pin: '1234',
      phone: '201558565832',
      address: 'المعادي — شارع 9، القاهرة',
      google_maps_url: 'https://maps.google.com/?q=Maadi+Cafe',
      accent: '#EA580C',
      open_hour: 9,
      close_hour: 24,
      off_day: -1,
      reward_stamps: 5,
      reward_text: 'مشروب سبشيالتي مجاني من اختيارك',
      quiet_offer: 'أهدى ساعة في الكافيه دلوقتي — خصم 20% على أي أيس لاتيه!',
      chairs: [
        { id: 'ch1', name: 'بار #1', barber: 'باريستا عمر', specialty: 'قهوة مختصة V60', status: 'free', waiting_walkins: 0 },
        { id: 'ch2', name: 'بار #2', barber: 'باريستا مازن', specialty: 'إسبريسو وأيس لاتيه', status: 'free', waiting_walkins: 0 }
      ],
      services: [
        { id: 'c1', name: 'حجز ترابيزة عمل هادئة + قهوة مختصة', price: 95, mins: 60 },
        { id: 'c2', name: 'باقة الأصحاب (4 مشروبات + 2 حلى)', price: 380, mins: 60 }
      ],
      addons: [{ id: 'ca1', name: 'شوت إسبريسو إضافي', price: 25 }],
      products: [{ id: 'cp1', name: 'بن مختص 250 جم', price: 290, desc: 'تحميص طازج يومياً' }],
      daily_stats: { date: new Date().toISOString().slice(0, 10), revenue: 0, cuts: 0, by_barber: {} }
    }
  ];

  function normalizeShop(s) {
    const seed = SEED_SHOPS.find(x => x.slug === s.slug) || SEED_SHOPS[0];
    const chairs = Array.isArray(s.chairs) && s.chairs.length
      ? s.chairs
      : (s.barbers || ['كابتن أحمد', 'كابتن يوسف', 'كابتن كريم']).map((b, i) => ({
          id: 'ch' + (i + 1), name: `كرسي #${i + 1}`, barber: b, specialty: 'حلاقة وعناية', status: i === 0 && (s.live_queue_count || 0) > 0 ? 'busy' : 'free', waiting_walkins: 0
        }));
    return {
      ...seed,
      ...s,
      chairs,
      services: Array.isArray(s.services) && s.services.length ? s.services : seed.services,
      addons: Array.isArray(s.addons) ? s.addons : seed.addons,
      products: Array.isArray(s.products) ? s.products : seed.products,
      open_hour: Number(s.open_hour || 12),
      close_hour: Number(s.close_hour || 24),
      off_day: s.off_day !== undefined ? Number(s.off_day) : -1,
      daily_stats: s.daily_stats || { date: new Date().toISOString().slice(0, 10), revenue: 0, cuts: 0, by_barber: {} }
    };
  }

  async function fbPut(col, id, obj) {
    const r = await fetch(`${FB}/${col}/${encodeURIComponent(id)}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { id: { stringValue: String(id) }, payload: { stringValue: JSON.stringify(obj) }, updated_at: { integerValue: String(Date.now()) } } })
    });
    if (!r.ok) throw new Error('Cloud write error: ' + r.status);
    return obj;
  }

  async function fbGet(col, id) {
    const r = await fetch(`${FB}/${col}/${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (!r.ok) return null;
    const j = await r.json();
    try { return JSON.parse(j.fields.payload.stringValue); } catch { return null; }
  }

  async function fbList(col, size = 250) {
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

  function isShopExpired(shop) {
    if (!shop || shop.active === false) return true;
    if (!shop.expires_at) return false;
    return new Date().toISOString().slice(0, 10) > shop.expires_at;
  }

  /**
   * Real-Time Queue Calculator per Chair & Shop Total:
   * 1 on chair (busy) => ahead = 1
   * 1 on chair + 1 waiting (walk-in or active online booking) => ahead = 2
   */
  function getChairAhead(chair, bookings, todayStr) {
    if (!chair || chair.status === 'off') return { ahead: 0, mins: 0, off: true };
    const onChair = chair.status === 'busy' ? 1 : 0;
    const walkins = Math.max(0, Number(chair.waiting_walkins || 0));
    const onlineToday = (bookings || []).filter(b => b.date === todayStr && b.status === 'confirmed' && b.barber === chair.barber).length;
    const ahead = onChair + walkins + onlineToday;
    return { ahead, mins: ahead * 20, off: false, onChair, walkins, onlineToday };
  }

  function getShopTotalAhead(shop, bookings) {
    const today = new Date().toISOString().slice(0, 10);
    const activeChairs = (shop.chairs || []).filter(c => c.status !== 'off');
    let totalAhead = 0, freeChairs = 0;
    for (const c of activeChairs) {
      const st = getChairAhead(c, bookings, today);
      totalAhead += st.ahead;
      if (st.ahead === 0) freeChairs++;
    }
    return { totalAhead, freeChairs, totalChairs: activeChairs.length, estMins: freeChairs > 0 ? 0 : Math.ceil((totalAhead / Math.max(1, activeChairs.length)) * 20) };
  }

  window.FOX_CLUB = {
    MASTER_PIN, AGENCY_WA, SEED_SHOPS,
    addDaysStr, nowStr, buildTimeSlots, isShopExpired, getChairAhead, getShopTotalAhead,
    getShopSlug() { return (new URLSearchParams(location.search).get('shop') || 'el-prince-barber').trim().toLowerCase(); },
    qrImgUrl(data, size = 180) { return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=6&data=${encodeURIComponent(data)}`; },

    async getShops() {
      let list = await fbList('fox_club_shops', 200);
      if (!list.length) {
        list = SEED_SHOPS;
        await Promise.all(list.map(s => fbPut('fox_club_shops', s.slug, s).catch(() => {})));
      }
      return list.map(normalizeShop);
    },
    async getShop(slug) {
      const s = await fbGet('fox_club_shops', slug);
      if (s) return normalizeShop(s);
      const seed = SEED_SHOPS.find(x => x.slug === slug) || SEED_SHOPS[0];
      await fbPut('fox_club_shops', seed.slug, seed).catch(() => {});
      return normalizeShop(seed);
    },
    async saveShop(shop) {
      return fbPut('fox_club_shops', shop.slug, shop);
    },

    async getMembers(slug) {
      return (await fbList('fox_club_members', 300)).filter(m => m.shop === slug).sort((a, b) => (b.last_visit_ts || 0) - (a.last_visit_ts || 0));
    },
    async getMember(slug, phone) {
      const clean = String(phone || '').replace(/\D/g, '');
      return fbGet('fox_club_members', `${slug}__${clean}`);
    },
    async saveMemberNote(slug, phone, note) {
      const m = await this.getMember(slug, phone);
      if (!m) return null;
      m.haircut_note = note;
      return fbPut('fox_club_members', m.id, m);
    },
    async registerOrGetMember(slug, { name, phone, birth_date, ref_code }) {
      const clean = String(phone || '').replace(/\D/g, '');
      if (!/^01[0125]\d{8}$/.test(clean)) throw new Error('أدخل رقم موبايل مصري صحيح (11 رقم يبدأ بـ 01)');
      const id = `${slug}__${clean}`;
      const ex = await fbGet('fox_club_members', id);
      if (ex) return ex;
      const myRef = 'FOX-' + clean.slice(-4) + Math.random().toString(36).slice(2, 4).toUpperCase();
      let startStamps = 0;
      if (ref_code && ref_code.trim()) {
        const all = await this.getMembers(slug);
        const ref = all.find(m => m.ref_code === ref_code.trim().toUpperCase() && m.phone !== clean);
        if (ref) {
          startStamps = 1;
          ref.stamps = (ref.stamps || 0) + 1;
          await fbPut('fox_club_members', ref.id, ref).catch(() => {});
        }
      }
      const doc = {
        id, shop: slug, name: name.trim(), phone: clean, birth_date: birth_date || '',
        stamps: startStamps, total_visits: 0, rewards_claimed: 0, no_show_count: 0,
        haircut_note: '', ref_code: myRef, last_stamp_ts: 0, last_visit_ts: Date.now(), created_at: nowStr()
      };
      await fbPut('fox_club_members', id, doc);
      return doc;
    },

    async addStampSecure(shop, phone, barberName) {
      if (isShopExpired(shop)) throw new Error('اشتراك الصالون متوقف حالياً');
      const clean = String(phone || '').replace(/\D/g, '');
      const id = `${shop.slug}__${clean}`;
      const member = await fbGet('fox_club_members', id);
      if (!member) throw new Error('هذا الرقم غير مسجل في كارت الولاء بعد');
      if (member.last_stamp_ts && (Date.now() - member.last_stamp_ts) < COOLDOWN_MS) {
        const hrs = Math.ceil((COOLDOWN_MS - (Date.now() - member.last_stamp_ts)) / 3600000);
        throw new Error(`حماية ضد النصب: تم ختم هذا الزبون مؤخراً (متاح بعد ${hrs} ساعة)`);
      }
      member.stamps = Number(member.stamps || 0) + 1;
      member.total_visits = Number(member.total_visits || 0) + 1;
      member.last_stamp_ts = Date.now();
      member.last_visit_ts = Date.now();
      await fbPut('fox_club_members', id, member);
      await fbPut('fox_club_audit', `${shop.slug}__${Date.now()}`, {
        shop: shop.slug, type: 'stamp', customer_name: member.name, customer_phone: member.phone,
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
      await fbPut('fox_club_audit', `${shop.slug}__${Date.now()}`, {
        shop: shop.slug, type: 'redeem', customer_name: member.name, customer_phone: member.phone,
        barber: barberName || 'الإدارة', stamps_after: member.stamps, created_at: nowStr()
      }).catch(() => {});
      return member;
    },

    async getAuditLogs(slug) {
      return (await fbList('fox_club_audit', 150)).filter(l => l.shop === slug).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    },

    async getBookings(slug) {
      return (await fbList('fox_club_bookings', 300)).filter(b => b.shop === slug).sort((a, b) => Number(b.created_ts || 0) - Number(a.created_ts || 0));
    },
    async createBooking(shop, b) {
      if (isShopExpired(shop)) throw new Error('اشتراك الصالون متوقف حالياً');
      const clean = String(b.phone || '').replace(/\D/g, '');
      if (!/^01[0125]\d{8}$/.test(clean)) throw new Error('أدخل رقم واتساب مصري صحيح (11 رقم)');
      const existing = await this.getBookings(shop.slug);
      if (existing.find(x => x.status === 'confirmed' && x.date === b.date && x.time === b.time && x.barber === b.barber)) {
        throw new Error('هذا الميعاد محجوز بالفعل مع هذا الحلاق — اختر وقتاً آخر');
      }
      if (existing.find(x => x.status === 'confirmed' && x.date === b.date && x.phone === clean)) {
        throw new Error('لديك حجز مؤكد بالفعل في نفس اليوم — يمكنك تعديله من حجوزاتي');
      }
      const code = 'BK-' + Math.random().toString(16).slice(2, 7).toUpperCase();
      const doc = { ...b, code, shop: shop.slug, phone: clean, status: 'confirmed', shifted_from: '', created_ts: Date.now(), created_at: nowStr() };
      await fbPut('fox_club_bookings', code, doc);
      return doc;
    },

    // Customer Self-Service Reschedule & Cancel
    async rescheduleBooking(shop, code, newDate, newTime) {
      const existing = await this.getBookings(shop.slug);
      const bk = existing.find(x => x.code === code);
      if (!bk) throw new Error('الحجز غير موجود');
      if (existing.find(x => x.code !== code && x.status === 'confirmed' && x.date === newDate && x.time === newTime && x.barber === bk.barber)) {
        throw new Error('الميعاد الجديد محجوز بالفعل — اختر وقتاً آخر');
      }
      const updated = { ...bk, date: newDate, time: newTime, status: 'confirmed', shifted_from: '' };
      await fbPut('fox_club_bookings', code, updated);
      return updated;
    },
    async cancelBooking(booking) {
      return fbPut('fox_club_bookings', booking.code, { ...booking, status: 'cancelled' });
    },
    async completeBookingAndLogRevenue(shop, booking) {
      await fbPut('fox_club_bookings', booking.code, { ...booking, status: 'completed' });
      const today = new Date().toISOString().slice(0, 10);
      if (!shop.daily_stats || shop.daily_stats.date !== today) {
        shop.daily_stats = { date: today, revenue: 0, cuts: 0, by_barber: {} };
      }
      const price = Number(booking.price || 0);
      shop.daily_stats.revenue += price;
      shop.daily_stats.cuts += 1;
      const bKey = booking.barber || 'الإدارة';
      if (!shop.daily_stats.by_barber[bKey]) shop.daily_stats.by_barber[bKey] = { cuts: 0, revenue: 0 };
      shop.daily_stats.by_barber[bKey].cuts += 1;
      shop.daily_stats.by_barber[bKey].revenue += price;
      await this.saveShop(shop);
      return shop;
    },

    /**
     * Smart Skip & Cascade Time-Shift (-30 mins) for later bookings + No-Show Flag!
     */
    async skipBookingAndShift(shop, code) {
      const all = await this.getBookings(shop.slug);
      const target = all.find(b => b.code === code);
      if (!target) throw new Error('الحجز غير موجود');
      await fbPut('fox_club_bookings', code, { ...target, status: 'skipped' });

      // Increment No-Show flag on member profile if registered
      const mem = await this.getMember(shop.slug, target.phone);
      if (mem) {
        mem.no_show_count = Number(mem.no_show_count || 0) + 1;
        await fbPut('fox_club_members', mem.id, mem).catch(() => {});
      }

      const slots = buildTimeSlots(shop.open_hour, shop.close_hour);
      const targetIdx = slots.indexOf(target.time);
      const later = all
        .filter(b => b.code !== code && b.status === 'confirmed' && b.date === target.date && b.barber === target.barber && slots.indexOf(b.time) > targetIdx)
        .sort((a, b) => slots.indexOf(a.time) - slots.indexOf(b.time));

      const shifted = [];
      for (const b of later) {
        const oldTime = b.time;
        const newTime = shiftSlotBack30(oldTime, slots);
        if (newTime !== oldTime) {
          const upd = { ...b, time: newTime, shifted_from: oldTime };
          await fbPut('fox_club_bookings', b.code, upd);
          shifted.push(upd);
        }
      }
      return { skipped: target, shifted };
    }
  };
})();
