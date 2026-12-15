/**
 * FOX Loyalty & Booking Club — Customer PWA Controller
 */
(function () {
  'use strict';

  const API = window.FOX_CLUB;
  const $ = id => document.getElementById(id);

  let SHOP = null;
  let MEMBER = null;
  let BOOKINGS = [];
  let selectedSvc = null;
  let selectedSlot = '';

  const TIME_SLOTS = [
    '12:00 PM','12:30 PM','01:00 PM','01:30 PM','02:00 PM','02:30 PM',
    '03:00 PM','03:30 PM','04:00 PM','04:30 PM','05:00 PM','05:30 PM',
    '06:00 PM','06:30 PM','07:00 PM','07:30 PM','08:00 PM','08:30 PM',
    '09:00 PM','09:30 PM','10:00 PM','10:30 PM','11:00 PM'
  ];

  const SCISSOR_SVG = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  const EMPTY_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/></svg>';

  function toast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.style.display = 'none'; }, 3000);
  }

  function populateBirthSelects() {
    const dSel = $('mbDay'), mSel = $('mbMonth'), ySel = $('mbYear');
    for (let i = 1; i <= 31; i++) dSel.innerHTML += `<option value="${String(i).padStart(2,'0')}">${i}</option>`;
    ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر']
      .forEach((m, i) => { mSel.innerHTML += `<option value="${String(i+1).padStart(2,'0')}">${i+1} - ${m}</option>`; });
    for (let y = 2015; y >= 1950; y--) ySel.innerHTML += `<option value="${y}">${y}</option>`;
  }

  window.switchTab = function (t) {
    $('paneCard').style.display = t === 'card' ? 'block' : 'none';
    $('paneBook').style.display = t === 'book' ? 'block' : 'none';
    $('tabCardBtn').classList.toggle('active', t === 'card');
    $('tabBookBtn').classList.toggle('active', t === 'book');
    if (t === 'book') renderSlots();
  };

  function renderShopUI() {
    if (SHOP.accent) document.documentElement.style.setProperty('--accent', SHOP.accent);
    document.title = `${SHOP.name} | كارت الولاء والحجز`;
    $('shopTitle').textContent = SHOP.name;
    $('shopSub').textContent = `${SHOP.niche_label || 'صالون'} • ${SHOP.address || ''}`;
    $('barberLink').href = `./barber.html?shop=${encodeURIComponent(SHOP.slug)}`;
    $('shopPlanBadge').textContent = (SHOP.plan || 'pro').toUpperCase();
    $('rewardIntro').textContent = `اجمع ${SHOP.reward_stamps || 5} أختام مع كل زيارة واحصل على: ${SHOP.reward_text}`;

    // Live Chair / Queue Status
    const q = Number(SHOP.live_queue_count || 0);
    const mins = Number(SHOP.live_wait_mins || 0);
    if (q <= 0) {
      $('chairDot').classList.remove('busy');
      $('chairStatusText').textContent = 'الكراسي فاضية الآن — ادخل فوراً بدون انتظار';
      $('chairSubText').textContent = 'تحديث حي من داخل المحل';
    } else {
      $('chairDot').classList.add('busy');
      $('chairStatusText').innerHTML = `في الانتظار الآن: <strong class="num">${q}</strong> زبائن • وقت تقديري <strong class="num">${mins || q * 15}</strong> دقيقة`;
      $('chairSubText').textContent = 'احجز ميعادك بالموبايل لتجنب الانتظار';
    }

    if (SHOP.quiet_offer) {
      $('quietOfferBox').style.display = 'block';
      $('quietOfferBox').textContent = `عرض اليوم المباشر: ${SHOP.quiet_offer}`;
    }

    // Starter plan disables mobile booking
    if (SHOP.plan === 'starter') {
      $('bookProLock').style.display = 'block';
      $('bookFormWrap').style.display = 'none';
    }

    // Booking Services & Barbers
    const svcs = SHOP.services || [];
    selectedSvc = svcs[0] || null;
    $('svcPickList').innerHTML = svcs.map((s, idx) => `
      <div class="svc-pick ${idx === 0 ? 'selected' : ''}" data-id="${s.id}" onclick="pickService('${s.id}', this)">
        <div><strong style="font-size:13.5px">${s.name}</strong><div style="font-size:11.5px;color:var(--muted)">المدة: ${s.mins} دقيقة</div></div>
        <strong class="num" style="color:var(--accent);font-size:15px">${s.price} ج.م</strong>
      </div>
    `).join('');

    $('bkBarber').innerHTML = (SHOP.barbers || ['الإدارة']).map(b => `<option value="${b}">${b}</option>`).join('');
    $('bkDate').value = new Date().toISOString().slice(0, 10);
    $('bkDate').min = new Date().toISOString().slice(0, 10);
    $('gmapsBtn').href = SHOP.google_maps_url || 'https://maps.google.com';
  }

  window.pickService = function (id, el) {
    selectedSvc = (SHOP.services || []).find(s => s.id === id) || null;
    document.querySelectorAll('#svcPickList .svc-pick').forEach(x => x.classList.remove('selected'));
    el.classList.add('selected');
  };

  function renderSlots() {
    const date = $('bkDate').value;
    const barber = $('bkBarber').value;
    const taken = new Set(
      BOOKINGS.filter(b => b.status !== 'cancelled' && b.date === date && b.barber === barber).map(b => b.time)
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
      : `متبقي ${req - cur} أختام للحصول على: ${SHOP.reward_text}`;
    $('myRefCode').textContent = MEMBER.ref_code || '—';

    const qrPayload = `FOXSTAMP|${SHOP.slug}|${MEMBER.phone}`;
    $('cardQrImg').src = API.qrImgUrl(qrPayload, 160);
    $('cardQrCodeTxt').textContent = MEMBER.phone;

    let slots = '';
    for (let i = 0; i < req; i++) {
      const filled = i < cur;
      slots += `<div class="stamp-slot ${filled ? 'filled' : ''}">${filled ? SCISSOR_SVG : EMPTY_SVG}</div>`;
    }
    $('stampsRow').innerHTML = slots;

    // Pre-fill booking fields
    $('bkName').value = MEMBER.name;
    $('bkPhone').value = MEMBER.phone;
  }

  window.refreshMyCard = async function () {
    if (!MEMBER) return;
    const updated = await API.getMember(SHOP.slug, MEMBER.phone);
    if (updated) {
      MEMBER = updated;
      renderMemberCard();
      toast('تم تحديث رصيد أختامك من السحابة');
    }
  };

  window.switchMember = function () {
    localStorage.removeItem('fox_club_phone_' + SHOP.slug);
    MEMBER = null;
    renderMemberCard();
  };

  window.shareReferral = function () {
    const link = `${location.origin}${location.pathname}?shop=${encodeURIComponent(SHOP.slug)}&ref=${encodeURIComponent(MEMBER.ref_code)}`;
    const txt = encodeURIComponent(`بقولك إيه! سجل في كارت الولاء بتاع ${SHOP.name} بكود الدعوة بتاعي (${MEMBER.ref_code}) وإحنا الاتنين هناخد ختم هدية فوراً:\n${link}`);
    window.open(`https://wa.me/?text=${txt}`, '_blank');
  };

  async function init() {
    // Theme (Dark default)
    const savedTheme = localStorage.getItem('fox_club_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    $('themeBtn').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('fox_club_theme', next);
    });

    populateBirthSelects();
    const sp = new URLSearchParams(location.search);
    if (sp.get('ref')) $('mRef').value = sp.get('ref').toUpperCase();

    const slug = API.getShopSlug();
    SHOP = await API.getShop(slug);

    if (API.isShopExpired(SHOP)) {
      $('appWrap').style.display = 'none';
      $('suspendedBox').style.display = 'block';
      return;
    }

    renderShopUI();
    BOOKINGS = await API.getBookings(SHOP.slug);

    // Auto-restore customer card on this phone
    const savedPhone = localStorage.getItem('fox_club_phone_' + SHOP.slug);
    if (savedPhone) {
      MEMBER = await API.getMember(SHOP.slug, savedPhone);
    }
    renderMemberCard();

    $('bkDate').addEventListener('change', renderSlots);
    $('bkBarber').addEventListener('change', renderSlots);

    $('joinForm').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = $('joinBtn');
      btn.disabled = true; btn.textContent = 'جاري إنشاء الكارت...';
      try {
        const d = $('mbDay').value, m = $('mbMonth').value, y = $('mbYear').value;
        const birth = (y && m && d) ? `${y}-${m}-${d}` : '';
        MEMBER = await API.registerOrGetMember(SHOP.slug, {
          name: $('mName').value.trim(),
          phone: $('mPhone').value.trim(),
          birth_date: birth,
          ref_code: $('mRef').value.trim()
        });
        localStorage.setItem('fox_club_phone_' + SHOP.slug, MEMBER.phone);
        renderMemberCard();
        toast('تم تفعيل كارت الولاء الديجيتال الخاص بك!');
      } catch (err) {
        toast(err.message || 'تأكد من صحة البيانات');
      } finally {
        btn.disabled = false; btn.textContent = 'تفعيل كارت الولاء الآن';
      }
    });

    $('bookForm').addEventListener('submit', async e => {
      e.preventDefault();
      if (!selectedSlot) { toast('يرجى اختيار الوقت المتاح أولاً'); return; }
      const btn = $('bkSubmitBtn');
      btn.disabled = true; btn.textContent = 'جاري تأكيد الحجز...';
      try {
        const bk = await API.createBooking(SHOP, {
          name: $('bkName').value.trim(),
          phone: $('bkPhone').value.trim(),
          barber: $('bkBarber').value,
          service: selectedSvc ? selectedSvc.name : 'حلاقة',
          price: selectedSvc ? selectedSvc.price : 0,
          date: $('bkDate').value,
          time: selectedSlot
        });
        BOOKINGS.unshift(bk);
        const waMsg = encodeURIComponent(
          `أهلاً ${SHOP.name}، حجزت ميعاد جديد:\n` +
          `كود الحجز: ${bk.code}\nالاسم: ${bk.name}\nالخدمة: ${bk.service}\nالحلاق: ${bk.barber}\nالتاريخ: ${bk.date} الساعة ${bk.time}`
        );
        $('bookForm').style.display = 'none';
        $('bkSuccessBox').style.display = 'block';
        $('bkSuccessBox').innerHTML = `
          <h3 style="color:var(--trust);margin-bottom:6px">تم تأكيد حجزك بنجاح</h3>
          <p style="font-size:13px;color:var(--muted);margin-bottom:10px">كود الحجز: <strong class="num">${bk.code}</strong> • ${bk.date} الساعة <strong class="num">${bk.time}</strong> مع ${bk.barber}</p>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
            <a class="btn btn-wa" href="https://wa.me/${SHOP.phone || API.AGENCY_WA}?text=${waMsg}" target="_blank">إرسال تأكيد واتساب للصالون</a>
            <button class="btn btn-ghost" onclick="location.reload()">حجز ميعاد آخر</button>
          </div>
        `;
      } catch (err) {
        toast(err.message || 'تعذر إتمام الحجز');
      } finally {
        btn.disabled = false; btn.textContent = 'تأكيد الحجز الآن';
      }
    });
  }

  init();
})();
