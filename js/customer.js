/**
 * FOX Barber Pro v3.0 — Customer Installable PWA Controller
 * Real-Time Per-Barber Queue + Rolling 30-Day Calendar + Reschedule/Cancel + Dynamic Catalog
 */
(function () {
  'use strict';

  const API = window.FOX_CLUB;
  const $ = id => document.getElementById(id);

  let SHOP = null, MEMBER = null, BOOKINGS = [];
  let selectedBarber = '', selectedSvc = null, selectedDate = '', selectedSlot = '', activeWeek = 0;
  const selectedAddons = new Map();

  const SCISSOR_ICON = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/></svg>';

  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.style.display = 'none'; }, 3200);
  }

  window.switchView = function (v) {
    ['home', 'book', 'styles', 'offers'].forEach(k => { $('view-' + k).style.display = k === v ? 'block' : 'none'; });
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

  // Rolling 30-Day Calendar (4 Weeks — expired days vanish automatically!)
  function buildWeekTabs() {
    $('weekTabs').innerHTML = ['الأسبوع 1 (الأيام 1-7)', 'الأسبوع 2 (8-14)', 'الأسبوع 3 (15-21)', 'الأسبوع 4 (22-30)']
      .map((lbl, idx) => `<button type="button" class="week-tab ${idx === activeWeek ? 'active' : ''}" onclick="setWeek(${idx})">${lbl}</button>`).join('');
  }

  window.setWeek = function (w) {
    activeWeek = w;
    buildWeekTabs();
    buildDateStrip();
  };

  function buildDateStrip() {
    const daysAr = ['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
    const startOffset = activeWeek * 7;
    const count = activeWeek === 3 ? 9 : 7;
    let html = '', pickedFirst = false;
    for (let i = 0; i < count; i++) {
      const off = startOffset + i;
      const d = new Date(Date.now() + off * 86400000);
      const iso = d.toISOString().slice(0, 10);
      const isOffDay = SHOP && SHOP.off_day === d.getDay();
      if (!isOffDay && !pickedFirst) { selectedDate = iso; pickedFirst = true; }
      const lbl = off === 0 ? 'اليوم' : off === 1 ? 'غداً' : daysAr[d.getDay()];
      const activeCls = !isOffDay && selectedDate === iso ? 'selected' : '';
      html += `<div class="date-pill ${activeCls}" style="${isOffDay ? 'opacity:.35;pointer-events:none' : ''}" onclick="pickDate('${iso}', this)">
        <small>${lbl}${isOffDay ? ' (إجازة)' : ''}</small><strong class="num">${d.getDate()}/${d.getMonth()+1}</strong>
      </div>`;
    }
    $('dateStrip').innerHTML = html;
    renderSlots();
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
    if (SHOP.accent) {
      document.documentElement.style.setProperty('--gold', SHOP.accent);
      document.documentElement.style.setProperty('--gold-bright', SHOP.accent);
    }
    document.title = `${SHOP.name} | تطبيق الصالون`;
    $('shopTitle').textContent = SHOP.name;
    $('heroShopName').textContent = SHOP.name;
    $('shopSub').textContent = SHOP.niche_label || 'صالون حلاقة VIP';
    $('heroAddr').textContent = `${SHOP.address || 'مصر'} • العمل ${SHOP.open_hour}:00 – ${SHOP.close_hour}:00 • ★ 4.9`;
    $('barberLink').href = `./barber.html?shop=${encodeURIComponent(SHOP.slug)}`;
    $('rewardIntro').textContent = `اجمع ${SHOP.reward_stamps || 5} أختام مع كل زيارة واحصل على: ${SHOP.reward_text}`;

    // Real-Time Shop Queue Summary
    const qSum = API.getShopTotalAhead(SHOP, BOOKINGS);
    if (qSum.freeChairs > 0) {
      $('chairDot').classList.remove('busy');
      $('chairStatusText').textContent = `متاح ${qSum.freeChairs} كرسي فاضي الآن — ادخل فوراً بدون انتظار`;
    } else {
      $('chairDot').classList.add('busy');
      $('chairStatusText').textContent = `قدامك ${qSum.totalAhead} في الصالون الآن • انتظار تقديري ${qSum.estMins} دقيقة`;
    }

    if (SHOP.quiet_offer) {
      $('quietOfferBox').style.display = 'block';
      $('quietOfferBox').textContent = `عرض الصالون الآن: ${SHOP.quiet_offer}`;
    }

    // Visual Barber Cards with REAL-TIME Per-Barber Queue Count!
    const today = new Date().toISOString().slice(0, 10);
    const activeChairs = (SHOP.chairs || []).filter(c => c.status !== 'off');
    if (!selectedBarber && activeChairs[0]) selectedBarber = activeChairs[0].barber;

    $('barberCardsRow').innerHTML = activeChairs.map(c => {
      const st = API.getChairAhead(c, BOOKINGS, today);
      const qBadge = st.ahead === 0
        ? `<span class="badge-ok" style="margin-top:6px;display:inline-block">فاضي الآن</span>`
        : `<span class="badge-warn" style="margin-top:6px;display:inline-block">قدامك ${st.ahead} الآن (~${st.mins} د)</span>`;
      return `
        <div class="barber-card ${c.barber === selectedBarber ? 'selected' : ''}" onclick="pickBarber('${c.barber}', this)">
          <div class="barber-avatar">${c.barber.slice(0, 1)}</div>
          <strong style="display:block;font-size:13.5px">${c.barber}</strong>
          <span style="font-size:11px;color:var(--muted);display:block">${c.name} • ${c.specialty || ''}</span>
          ${qBadge}
        </div>`;
    }).join('');

    // Dynamic Services
    const svcs = SHOP.services || [];
    if (!selectedSvc && svcs[0]) selectedSvc = svcs[0];
    $('svcPickList').innerHTML = svcs.map(s => `
      <div class="svc-item ${selectedSvc && s.id === selectedSvc.id ? 'selected' : ''}" onclick="pickService('${s.id}', this)">
        <div><strong style="font-size:13.5px">${s.name}</strong><div style="font-size:11.5px;color:var(--muted)">المدة: ${s.mins} دقيقة</div></div>
        <strong class="num" style="color:var(--gold-bright);font-size:15px">${s.price} ج.م</strong>
      </div>`).join('');

    // Dynamic Add-ons
    $('addonsRow').innerHTML = (SHOP.addons || []).map(a => `
      <button type="button" class="addon-chip ${selectedAddons.has(a.name) ? 'active' : ''}" onclick="toggleAddon('${a.name}', ${a.price}, this)">+ ${a.name} (${a.price} ج.م)</button>
    `).join('');

    // Dynamic Grooming Products
    $('productsShopList').innerHTML = (SHOP.products || []).map(pr => `
      <div class="svc-item" onclick="bookStyle('حجز منتج: ${pr.name} (${pr.price} ج.م)')">
        <div><strong>${pr.name}</strong><div style="font-size:11.5px;color:var(--muted)">${pr.desc || ''}</div></div>
        <strong class="num" style="color:var(--gold-bright)">${pr.price} ج.م</strong>
      </div>`).join('');

    $('gmapsBtn').href = SHOP.google_maps_url || 'https://maps.google.com';
    updateBookTotal();
  }

  window.toggleAddon = function (name, price, btn) {
    if (selectedAddons.has(name)) { selectedAddons.delete(name); btn.classList.remove('active'); }
    else { selectedAddons.set(name, price); btn.classList.add('active'); }
    updateBookTotal();
  };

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
    if (!SHOP) return;
    const slots = API.buildTimeSlots(SHOP.open_hour, SHOP.close_hour);
    const taken = new Set(BOOKINGS.filter(b => b.status === 'confirmed' && b.date === selectedDate && b.barber === selectedBarber).map(b => b.time));
    selectedSlot = '';
    $('slotsGrid').innerHTML = slots.map(tm => `<button type="button" class="slot-btn" ${taken.has(tm) ? 'disabled' : ''} onclick="pickSlot('${tm}', this)">${tm}</button>`).join('');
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
    const req = Number(SHOP.reward_stamps || 5), cur = Number(MEMBER.stamps || 0);
    $('cardShopName').textContent = SHOP.name;
    $('cardCounter').textContent = `${cur} / ${req}`;
    $('cardMemberName').textContent = MEMBER.name;
    $('cardMemberPhone').textContent = MEMBER.phone;
    $('cardRewardLabel').textContent = cur >= req ? `مبروك! مكافأتك جاهزة الآن: ${SHOP.reward_text}` : `متبقي ${req - cur} أختام على: ${SHOP.reward_text}`;
    $('myRefCode').textContent = MEMBER.ref_code || '—';
    $('cardQrImg').src = API.qrImgUrl(`FOXSTAMP|${SHOP.slug}|${MEMBER.phone}`, 160);
    $('cardQrCodeTxt').textContent = MEMBER.phone;

    let slots = '';
    for (let i = 0; i < req; i++) slots += `<div class="stamp-circle ${i < cur ? 'filled' : ''}">${SCISSOR_ICON}</div>`;
    $('stampsRow').innerHTML = slots;

    $('bkName').value = MEMBER.name;
    $('bkPhone').value = MEMBER.phone;
    renderMyBookings();
  }

  function renderMyBookings() {
    if (!MEMBER) return;
    const myBks = BOOKINGS.filter(b => b.phone === MEMBER.phone && b.status === 'confirmed').slice(0, 5);
    $('myBookingsList').innerHTML = myBks.length
      ? myBks.map(b => `
        <div style="padding:11px 13px;border-radius:11px;background:var(--surface-2);border:1px solid var(--border);margin-bottom:9px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
            <strong>${b.service}</strong>
            <span class="badge-ok num">${b.code}</span>
          </div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:6px">${b.barber} • <strong class="num" style="color:var(--gold-bright)">${b.date} — ${b.time}</strong></div>
          ${b.shifted_from ? `<div style="font-size:11.5px;color:#6EE7B7;margin-bottom:7px;font-weight:700">تم تقديم دورك تلقائياً من ${b.shifted_from} إلى ${b.time}!</div>` : ''}
          <div style="display:flex;gap:7px">
            <button type="button" class="btn btn-gold" style="padding:5px 11px;font-size:11.5px" onclick="openReschedule('${b.code}')">تعديل الميعاد</button>
            <button type="button" class="btn btn-danger" style="padding:5px 11px;font-size:11.5px" onclick="doCancelBooking('${b.code}')">إلغاء الحجز</button>
          </div>
        </div>`).join('')
      : 'لا توجد حجوزات نشطة — اضغط «احجز ميعاد» لاختيار وقتك.';
  }

  window.openReschedule = function (code) {
    const b = BOOKINGS.find(x => x.code === code); if (!b) return;
    const slots = API.buildTimeSlots(SHOP.open_hour, SHOP.close_hour);
    $('reschedBody').innerHTML = `
      <p style="font-size:12.5px;color:var(--muted);margin-bottom:12px">حجزك الحالي: <strong>${b.barber}</strong> • <span class="num">${b.date} — ${b.time}</span></p>
      <div class="field"><label>اليوم الجديد</label><input id="rsDate" type="date" value="${b.date}" min="${new Date().toISOString().slice(0,10)}" max="${API.addDaysStr(30)}" /></div>
      <div class="field"><label>الوقت الجديد</label><select id="rsTime">${slots.map(t => `<option value="${t}" ${t===b.time?'selected':''}>${t}</option>`).join('')}</select></div>
      <button class="btn btn-gold" style="width:100%" onclick="saveReschedule('${code}')">حفظ الميعاد الجديد</button>
    `;
    $('reschedModal').classList.add('open');
  };

  window.saveReschedule = async function (code) {
    try {
      const upd = await API.rescheduleBooking(SHOP, code, $('rsDate').value, $('rsTime').value);
      const idx = BOOKINGS.findIndex(x => x.code === code);
      if (idx >= 0) BOOKINGS[idx] = upd;
      $('reschedModal').classList.remove('open');
      renderMyBookings(); renderShopUI();
      toast('تم تعديل ميعاد حجزك بنجاح!');
    } catch (e) { toast(e.message); }
  };

  window.doCancelBooking = async function (code) {
    const b = BOOKINGS.find(x => x.code === code); if (!b) return;
    if (!confirm('هل تريد إلغاء هذا الحجز وإتاحة الميعاد لغيرك؟')) return;
    await API.cancelBooking(b);
    b.status = 'cancelled';
    renderMyBookings(); renderShopUI();
    toast('تم إلغاء الحجز بنجاح');
  };

  window.refreshMyCard = async function () {
    if (!MEMBER) return;
    [SHOP, BOOKINGS, MEMBER] = await Promise.all([API.getShop(SHOP.slug), API.getBookings(SHOP.slug), API.getMember(SHOP.slug, MEMBER.phone)]);
    renderShopUI(); renderMemberCard();
    toast('تم تحديث أختامك وحالة الطابور من السحابة');
  };
  window.switchMember = function () { localStorage.removeItem('fox_club_phone_' + SHOP.slug); MEMBER = null; renderMemberCard(); };
  window.shareReferral = function () {
    if (!MEMBER) { toast('سجّل كارتك أولاً'); return; }
    const link = `${location.origin}${location.pathname}?shop=${encodeURIComponent(SHOP.slug)}&ref=${encodeURIComponent(MEMBER.ref_code)}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(`سجّل في كارت ولاء ${SHOP.name} بكود الدعوة (${MEMBER.ref_code}) وإحنا الاتنين ناخد ختم هدية:\n${link}`)}`, '_blank');
  };

  async function init() {
    const savedTheme = localStorage.getItem('fox_club_theme_v3') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    $('themeBtn').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('fox_club_theme_v3', next);
    });

    populateBirthSelects();
    const sp = new URLSearchParams(location.search);
    if (sp.get('ref')) $('mRef').value = sp.get('ref').toUpperCase();

    SHOP = await API.getShop(API.getShopSlug());
    if (API.isShopExpired(SHOP)) { $('appWrap').style.display = 'none'; $('suspendedBox').style.display = 'block'; return; }

    BOOKINGS = await API.getBookings(SHOP.slug);
    renderShopUI();
    buildWeekTabs();
    buildDateStrip();

    const savedPhone = localStorage.getItem('fox_club_phone_' + SHOP.slug);
    if (savedPhone) MEMBER = await API.getMember(SHOP.slug, savedPhone);
    renderMemberCard();

    // Auto-refresh live queue every 30s
    setInterval(async () => {
      try {
        [SHOP, BOOKINGS] = await Promise.all([API.getShop(SHOP.slug), API.getBookings(SHOP.slug)]);
        renderShopUI();
      } catch {}
    }, 30000);

    $('joinForm').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = $('joinBtn'); btn.disabled = true; btn.textContent = 'جاري استخراج الكارت...';
      try {
        const d = $('mbDay').value, m = $('mbMonth').value, y = $('mbYear').value;
        MEMBER = await API.registerOrGetMember(SHOP.slug, {
          name: $('mName').value.trim(), phone: $('mPhone').value.trim(),
          birth_date: (y && m && d) ? `${y}-${m}-${d}` : '', ref_code: $('mRef').value.trim()
        });
        localStorage.setItem('fox_club_phone_' + SHOP.slug, MEMBER.phone);
        renderMemberCard(); toast('تم تفعيل كارت الولاء الذهبي!');
      } catch (err) { toast(err.message); }
      finally { btn.disabled = false; btn.textContent = 'استخراج كارت الولاء الآن'; }
    });

    $('bookForm').addEventListener('submit', async e => {
      e.preventDefault();
      if (!selectedSlot) { toast('اختر الوقت المتاح أولاً'); return; }
      const btn = $('bkSubmitBtn'); btn.disabled = true; btn.textContent = 'جاري تأكيد الحجز...';
      try {
        const extras = [...selectedAddons.keys()].join(' + ');
        const svcLabel = (selectedSvc ? selectedSvc.name : 'حلاقة') + (extras ? ` (+ ${extras})` : '');
        const bk = await API.createBooking(SHOP, {
          name: $('bkName').value.trim(), phone: $('bkPhone').value.trim(),
          barber: selectedBarber, service: svcLabel, price: updateBookTotal(),
          note: $('bkNote').value.trim(), date: selectedDate, time: selectedSlot
        });
        BOOKINGS.unshift(bk);
        renderShopUI(); renderMyBookings();
        const waMsg = encodeURIComponent(`أهلاً ${SHOP.name}، حجزت ميعاد:\nالكود: ${bk.code}\nالاسم: ${bk.name}\nالخدمة: ${bk.service}\nالحلاق: ${bk.barber}\nالتاريخ: ${bk.date} الساعة ${bk.time}`);
        $('bookForm').style.display = 'none';
        $('bkSuccessBox').style.display = 'block';
        $('bkSuccessBox').innerHTML = `
          <h3 style="color:var(--trust);margin-bottom:6px">تم تأكيد حجزك بنجاح</h3>
          <p style="font-size:13px;color:var(--muted);margin-bottom:8px">كود الحجز: <strong class="num">${bk.code}</strong> • ${bk.date} الساعة <strong class="num">${bk.time}</strong> مع ${bk.barber}</p>
          <div class="late-policy" style="text-align:right">تذكير: في حالة التأخير أكثر من 10 دقائق سيتم إدخال العميل التالي مباشرة — ويمكنك تعديل أو إلغاء حجزك من «حجوزاتي».</div>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
            <a class="btn btn-wa" href="https://wa.me/${SHOP.phone || API.AGENCY_WA}?text=${waMsg}" target="_blank">تأكيد واتساب للصالون</a>
            <button class="btn btn-ghost" onclick="switchView('home');location.reload()">عرض حجوزاتي</button>
          </div>`;
      } catch (err) { toast(err.message); }
      finally { btn.disabled = false; btn.textContent = 'تأكيد الحجز الفوري'; }
    });
  }

  init();
})();
