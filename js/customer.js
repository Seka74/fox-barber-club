/**
 * FOX Barber Club v2.0 — Luxury Customer App Controller
 * Bottom Nav + 7-Day Date Strip + Visual Barber Cards + Addons + Style Lookbook + VIP Pass
 */
(function () {
  'use strict';

  const API = window.FOX_CLUB;
  const $ = id => document.getElementById(id);

  let SHOP = null, MEMBER = null, BOOKINGS = [];
  let selectedBarber = '', selectedSvc = null, selectedDate = '', selectedSlot = '';
  const selectedAddons = new Map();

  const TIME_SLOTS = [
    '12:00 PM','12:30 PM','01:00 PM','01:30 PM','02:00 PM','02:30 PM',
    '03:00 PM','03:30 PM','04:00 PM','04:30 PM','05:00 PM','05:30 PM',
    '06:00 PM','06:30 PM','07:00 PM','07:30 PM','08:00 PM','08:30 PM',
    '09:00 PM','09:30 PM','10:00 PM','10:30 PM','11:00 PM'
  ];

  const SCISSOR_ICON = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>';

  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.style.display = 'none'; }, 3000);
  }

  window.switchView = function (v) {
    ['home', 'book', 'styles', 'offers'].forEach(k => {
      $('view-' + k).style.display = k === v ? 'block' : 'none';
    });
    document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === v));
    if (v === 'book') renderSlots();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  window.bookStyle = function (styleName) {
    $('bkNote').value = styleName;
    switchView('book');
    toast(`تم اختيار "${styleName}" — حدد وقتك وأكّد الحجز`);
  };

  function populateBirthSelects() {
    const dSel = $('mbDay'), mSel = $('mbMonth'), ySel = $('mbYear');
    for (let i = 1; i <= 31; i++) dSel.innerHTML += `<option value="${String(i).padStart(2,'0')}">${i}</option>`;
    ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر']
      .forEach((m, i) => { mSel.innerHTML += `<option value="${String(i+1).padStart(2,'0')}">${i+1} - ${m}</option>`; });
    for (let y = 2015; y >= 1950; y--) ySel.innerHTML += `<option value="${y}">${y}</option>`;
  }

  function buildDateStrip() {
    const daysAr = ['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
    let html = '';
    for (let i = 0; i < 7; i++) {
      const d = new Date(Date.now() + i * 86400000);
      const iso = d.toISOString().slice(0, 10);
      if (i === 0) selectedDate = iso;
      const lbl = i === 0 ? 'اليوم' : i === 1 ? 'غداً' : daysAr[d.getDay()];
      html += `<div class="date-pill ${i === 0 ? 'selected' : ''}" onclick="pickDate('${iso}', this)">
        <small>${lbl}</small><strong class="num">${d.getDate()}</strong>
      </div>`;
    }
    $('dateStrip').innerHTML = html;
  }

  window.pickDate = function (iso, el) {
    selectedDate = iso;
    document.querySelectorAll('#dateStrip .date-pill').forEach(x => x.classList.remove('selected'));
    el.classList.add('selected');
    renderSlots();
  };

  function updateBookTotal() {
    let sum = selectedSvc ? Number(selectedSvc.price || 0) : 0;
    selectedAddons.forEach(p => { sum += p; });
    $('bkTotalLabel').textContent = `${sum.toLocaleString('en-US')} ج.م`;
    return sum;
  }

  function renderShopUI() {
    document.title = `${SHOP.name} | تطبيق الصالون`;
    $('shopTitle').textContent = SHOP.name;
    $('heroShopName').textContent = SHOP.name;
    $('shopSub').textContent = SHOP.niche_label || 'صالون حلاقة VIP';
    $('heroAddr').textContent = `${SHOP.address || 'مصر'} • مفتوح يومياً • تقييم 4.9 ★`;
    $('barberLink').href = `./barber.html?shop=${encodeURIComponent(SHOP.slug)}`;
    $('rewardIntro').textContent = `اجمع ${SHOP.reward_stamps || 5} أختام مع كل زيارة واحصل على: ${SHOP.reward_text}`;

    const q = Number(SHOP.live_queue_count || 0);
    if (q <= 0) {
      $('chairDot').classList.remove('busy');
      $('chairStatusText').textContent = 'الكراسي فاضية الآن — ادخل فوراً بدون انتظار';
    } else {
      $('chairDot').classList.add('busy');
      $('chairStatusText').textContent = `في الانتظار الآن: ${q} زبائن • وقت تقديري ${SHOP.live_wait_mins || q * 15} دقيقة`;
    }

    if (SHOP.quiet_offer) {
      $('quietOfferBox').style.display = 'block';
      $('quietOfferBox').textContent = `عرض الصالون الآن: ${SHOP.quiet_offer}`;
    }

    if (SHOP.plan === 'starter') {
      $('bookProLock').style.display = 'block';
      $('bookFormWrap').style.display = 'none';
    }

    // Visual Barber Cards
    const barbers = SHOP.barbers || ['كابتن أحمد', 'كابتن يوسف', 'كابتن كريم'];
    const specs = ['Skin Fade & تدريج', 'نحت دقن وكلاسيك', 'تجهيز عرسان VIP'];
    selectedBarber = barbers[0];
    $('barberCardsRow').innerHTML = barbers.map((b, i) => `
      <div class="barber-card ${i === 0 ? 'selected' : ''}" onclick="pickBarber('${b}', this)">
        <div class="barber-avatar">${b.slice(0, 1)}</div>
        <strong style="display:block;font-size:13.5px">${b}</strong>
        <span style="font-size:11px;color:var(--muted)">${specs[i % specs.length]}</span>
      </div>
    `).join('');

    // Services
    const svcs = SHOP.services || [];
    selectedSvc = svcs[0] || null;
    $('svcPickList').innerHTML = svcs.map((s, idx) => `
      <div class="svc-item ${idx === 0 ? 'selected' : ''}" onclick="pickService('${s.id}', this)">
        <div><strong style="font-size:13.5px">${s.name}</strong><div style="font-size:11.5px;color:var(--muted)">المدة: ${s.mins} دقيقة</div></div>
        <strong class="num" style="color:var(--gold-bright);font-size:15px">${s.price} ج.م</strong>
      </div>
    `).join('');

    $('gmapsBtn').href = SHOP.google_maps_url || 'https://maps.google.com';
    updateBookTotal();
  }

  window.pickBarber = function (name, el) {
    selectedBarber = name;
    document.querySelectorAll('#barberCardsRow .barber-card').forEach(x => x.classList.remove('selected'));
    el.classList.add('selected');
    renderSlots();
  };

  window.pickService = function (id, el) {
    selectedSvc = (SHOP.services || []).find(s => s.id === id) || null;
    document.querySelectorAll('#svcPickList .svc-item').forEach(x => x.classList.remove('selected'));
    el.classList.add('selected');
    updateBookTotal();
  };

  function renderSlots() {
    const taken = new Set(
      BOOKINGS.filter(b => b.status !== 'cancelled' && b.date === selectedDate && b.barber === selectedBarber).map(b => b.time)
    );
    selectedSlot = '';
    $('slotsGrid').innerHTML = TIME_SLOTS.map(tm => {
      const busy = taken.has(tm);
      return `<button type="button" class="slot-btn" ${busy ? 'disabled' : ''} onclick="pickSlot('${tm}', this)">${tm}</button>`;
    }).join('');
  }

  window.pickSlot = function (tm, el) {
    selectedSlot = tm;
    document.querySelectorAll('#slotsGrid .slot-btn').forEach(x => x.classList.remove('selected'));
    el.classList.add('selected');
  };

  function renderMemberCard() {
    if (!MEMBER) {
      $('memberJoinBox').style.display = 'block';
      $('memberCardBox').style.display = 'none';
      return;
    }
    $('memberJoinBox').style.display = 'none';
    $('memberCardBox').style.display = 'block';
    const req = Number(SHOP.reward_stamps || 5);
    const cur = Number(MEMBER.stamps || 0);
    $('cardShopName').textContent = SHOP.name;
    $('cardCounter').textContent = `${cur} / ${req}`;
    $('cardMemberName').textContent = MEMBER.name;
    $('cardMemberPhone').textContent = MEMBER.phone;
    $('cardRewardLabel').textContent = cur >= req
      ? `مبروك! مكافأتك جاهزة الآن: ${SHOP.reward_text}`
      : `متبقي ${req - cur} أختام على: ${SHOP.reward_text}`;
    $('myRefCode').textContent = MEMBER.ref_code || '—';
    $('cardQrImg').src = API.qrImgUrl(`FOXSTAMP|${SHOP.slug}|${MEMBER.phone}`, 160);
    $('cardQrCodeTxt').textContent = MEMBER.phone;

    let slots = '';
    for (let i = 0; i < req; i++) {
      slots += `<div class="stamp-circle ${i < cur ? 'filled' : ''}">${SCISSOR_ICON}</div>`;
    }
    $('stampsRow').innerHTML = slots;

    $('bkName').value = MEMBER.name;
    $('bkPhone').value = MEMBER.phone;

    const myBks = BOOKINGS.filter(b => b.phone === MEMBER.phone && b.status !== 'cancelled').slice(0, 3);
    $('myBookingsList').innerHTML = myBks.length
      ? myBks.map(b => `<div style="padding:9px 11px;border-radius:9px;background:var(--surface-2);border:1px solid var(--border);margin-bottom:7px;display:flex;justify-content:space-between;align-items:center">
          <div><strong>${b.service}</strong><div style="font-size:11.5px;color:var(--muted)">${b.barber} • <span class="num">${b.date} — ${b.time}</span></div></div>
          <span class="badge-ok">${b.code}</span>
        </div>`).join('')
      : 'لا توجد حجوزات قادمة — اضغط «احجز ميعاد» لاختيار وقتك.';
  }

  window.refreshMyCard = async function () {
    if (!MEMBER) return;
    const u = await API.getMember(SHOP.slug, MEMBER.phone);
    if (u) { MEMBER = u; renderMemberCard(); toast('تم تحديث أختامك بنجاح'); }
  };
  window.switchMember = function () {
    localStorage.removeItem('fox_club_phone_' + SHOP.slug);
    MEMBER = null; renderMemberCard();
  };
  window.shareReferral = function () {
    if (!MEMBER) { toast('سجّل كارتك أولاً للحصول على كود الدعوة'); return; }
    const link = `${location.origin}${location.pathname}?shop=${encodeURIComponent(SHOP.slug)}&ref=${encodeURIComponent(MEMBER.ref_code)}`;
    const txt = encodeURIComponent(`سجّل في كارت الولاء بتاع ${SHOP.name} بكود الدعوة بتاعي (${MEMBER.ref_code}) وإحنا الاتنين هناخد ختم هدية:\n${link}`);
    window.open(`https://wa.me/?text=${txt}`, '_blank');
  };

  async function init() {
    const savedTheme = localStorage.getItem('fox_club_theme_v2') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    $('themeBtn').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('fox_club_theme_v2', next);
    });

    populateBirthSelects();
    buildDateStrip();

    document.querySelectorAll('#addonsRow .addon-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const name = btn.dataset.name, price = Number(btn.dataset.price || 0);
        if (selectedAddons.has(name)) { selectedAddons.delete(name); btn.classList.remove('active'); }
        else { selectedAddons.set(name, price); btn.classList.add('active'); }
        updateBookTotal();
      });
    });

    const sp = new URLSearchParams(location.search);
    if (sp.get('ref')) $('mRef').value = sp.get('ref').toUpperCase();

    SHOP = await API.getShop(API.getShopSlug());
    if (API.isShopExpired(SHOP)) {
      $('appWrap').style.display = 'none';
      $('suspendedBox').style.display = 'block';
      return;
    }

    renderShopUI();
    BOOKINGS = await API.getBookings(SHOP.slug);

    const savedPhone = localStorage.getItem('fox_club_phone_' + SHOP.slug);
    if (savedPhone) MEMBER = await API.getMember(SHOP.slug, savedPhone);
    renderMemberCard();

    $('joinForm').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = $('joinBtn');
      btn.disabled = true; btn.textContent = 'جاري استخراج الكارت...';
      try {
        const d = $('mbDay').value, m = $('mbMonth').value, y = $('mbYear').value;
        MEMBER = await API.registerOrGetMember(SHOP.slug, {
          name: $('mName').value.trim(), phone: $('mPhone').value.trim(),
          birth_date: (y && m && d) ? `${y}-${m}-${d}` : '', ref_code: $('mRef').value.trim()
        });
        localStorage.setItem('fox_club_phone_' + SHOP.slug, MEMBER.phone);
        renderMemberCard();
        toast('تم تفعيل كارت الولاء الذهبي الخاص بك!');
      } catch (err) { toast(err.message || 'تأكد من البيانات'); }
      finally { btn.disabled = false; btn.textContent = 'استخراج كارت الولاء الآن'; }
    });

    $('bookForm').addEventListener('submit', async e => {
      e.preventDefault();
      if (!selectedSlot) { toast('اختر الوقت المتاح أولاً'); return; }
      const btn = $('bkSubmitBtn');
      btn.disabled = true; btn.textContent = 'جاري تأكيد الحجز...';
      try {
        const extras = [...selectedAddons.keys()].join(' + ');
        const svcLabel = (selectedSvc ? selectedSvc.name : 'حلاقة') + (extras ? ` (+ ${extras})` : '');
        const bk = await API.createBooking(SHOP, {
          name: $('bkName').value.trim(), phone: $('bkPhone').value.trim(),
          barber: selectedBarber, service: svcLabel, price: updateBookTotal(),
          note: $('bkNote').value.trim(), date: selectedDate, time: selectedSlot
        });
        BOOKINGS.unshift(bk);
        const waMsg = encodeURIComponent(`أهلاً ${SHOP.name}، حجزت ميعاد:\nالكود: ${bk.code}\nالاسم: ${bk.name}\nالخدمة: ${bk.service}\nالحلاق: ${bk.barber}\nالتاريخ: ${bk.date} الساعة ${bk.time}${bk.note ? '\nملاحظة: ' + bk.note : ''}`);
        $('bookForm').style.display = 'none';
        $('bkSuccessBox').style.display = 'block';
        $('bkSuccessBox').innerHTML = `
          <h3 style="color:var(--trust);margin-bottom:6px">تم تأكيد حجزك بنجاح</h3>
          <p style="font-size:13px;color:var(--muted);margin-bottom:12px">كود الحجز: <strong class="num">${bk.code}</strong> • ${bk.date} الساعة <strong class="num">${bk.time}</strong> مع ${bk.barber}</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
            <a class="btn btn-wa" href="https://wa.me/${SHOP.phone || API.AGENCY_WA}?text=${waMsg}" target="_blank">إرسال تأكيد واتساب للصالون</a>
            <button class="btn btn-ghost" onclick="location.reload()">حجز آخر</button>
          </div>
        `;
      } catch (err) { toast(err.message || 'تعذر الحجز'); }
      finally { btn.disabled = false; btn.textContent = 'تأكيد الحجز الفوري'; }
    });
  }

  init();
})();
