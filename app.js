/* Cafe Sarketab Miad — V22.9-RC1 single Supabase client bootstrap.
   The main index.html creates the only browser Supabase client.
   This file deliberately reuses it; it never creates a second GoTrue client. */
(function(){
  'use strict';
  function getClient(){ return window.supabaseClient || window.v12Supabase || null; }
  function byId(id){ return document.getElementById(id); }
  async function getUser(){
    var c=getClient();
    if(!c) return null;
    try{
      var r=await c.auth.getUser();
      window.__v18User=r.data&&r.data.user||null;
      return window.__v18User;
    }catch(e){ window.__v18User=null; return null; }
  }
  async function loadSettings(){
    var c=getClient(); if(!c)return;
    try{
      var r=await c.from('app_settings').select('key,value').eq('key','main').maybeSingle();
      if(r.error||!r.data)return;
      var s=r.data.value||{};
      if(byId('appTitle'))byId('appTitle').textContent=s.app_name||'کافه سرکتاب میعاد';
      if(byId('appTagline'))byId('appTagline').textContent=s.tagline||'';
      if(s.primary_color)document.documentElement.style.setProperty('--primary',s.primary_color);
      if(s.secondary_color)document.documentElement.style.setProperty('--secondary',s.secondary_color);
    }catch(e){console.warn('V18 settings',e);}
  }
  async function loadProducts(){
    var c=getClient(); if(!c)return;
    try{
      // اگر main.js همین الان محصولات را از سرور آورده، دوباره شلوغ نکن
      if (window.__productsCloudSynced && Array.isArray(window.products) && window.products.length) {
        var n0=byId('statProducts'); if(n0)n0.textContent=window.products.length;
        return;
      }
      var r=await c.from('products').select('*').eq('is_active',true).order('local_id',{ascending:true});
      if(r.error)return;
      window.__v18Products=r.data||[];
      var n=byId('statProducts'); if(n)n.textContent=window.__v18Products.length;
      if(typeof window.renderProducts==='function')window.renderProducts();
    }catch(e){console.warn('V18 products',e);}
  }
  async function init(){
    var c=getClient();
    if(!c){console.warn('V18: Supabase client not ready');return;}
    await Promise.all([getUser(),loadSettings(),loadProducts()]);
    if(!window.__v18LiveChannel && c.channel){
      window.__v18LiveChannel=c.channel('v18-core-live')
        .on('postgres_changes',{event:'*',schema:'public',table:'products'},loadProducts)
        .on('postgres_changes',{event:'*',schema:'public',table:'app_settings'},loadSettings)
        .subscribe();
    }
  }
  window.v18State={get client(){return getClient();},get user(){return window.__v18User||null;}};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(init,0);});
  else setTimeout(init,0);
})();


/* ===== Migrated online-only boot and terms/auth flow ===== */
/** boot-flow-fix.js — ONLINE ONLY
 * حفظ مسیر شرایط، نشست Supabase، پروفایل سرور و ثبت‌نام آنلاین.
 * هیچ مسیر آفلاین، انتخاب آفلاین، قفل آفلاین یا fallback محلی ندارد.
 */
(function () {
  'use strict';
  if (window.__KAFE_BOOT_ONLINE_ONLY_V1__) return;
  window.__KAFE_BOOT_ONLINE_ONLY_V1__ = true;

  var TERMS_SESSION_KEY = 'kafeTermsSeenThisSessionV4';
  var STAGE_KEY = 'kafeBootStageOnlineV1';
  var NET_TIMEOUT = 3500;
  var SESSION_TIMEOUT = 4000;
  var PROFILE_TIMEOUT = 4500;

  function el(id) { return document.getElementById(id); }
  function hide(node) {
    if (!node) return;
    node.style.display = 'none';
    try { node.classList.add('hidden'); node.classList.remove('active'); } catch (e) {}
  }
  function showFlex(node) {
    if (!node) return;
    try { node.classList.remove('hidden'); node.classList.add('active'); } catch (e) {}
    node.style.display = 'flex';
  }
  function showBlock(node) {
    if (!node) return;
    try { node.classList.remove('hidden'); } catch (e) {}
    node.style.display = 'block';
  }
  function setStage(value) {
    try { sessionStorage.setItem(STAGE_KEY, value); } catch (e) {}
  }
  function termsSeenThisSession() {
    if (window.__KAFE_TERMS_ACCEPTED_THIS_SESSION__ === true) return true;
    try {
      var seen = sessionStorage.getItem(TERMS_SESSION_KEY) === '1';
      if (seen) window.__KAFE_TERMS_ACCEPTED_THIS_SESSION__ = true;
      return seen;
    } catch (e) { return false; }
  }
  function markTermsSeenThisSession() {
    // حافظه همان صفحه، حتی اگر sessionStorage در WebView در دسترس نباشد.
    window.__KAFE_TERMS_ACCEPTED_THIS_SESSION__ = true;
    try { sessionStorage.setItem(TERMS_SESSION_KEY, '1'); } catch (e) {}
  }
  function notify(message, kind) {
    try {
      if (typeof window.showNotification === 'function') window.showNotification(message, kind || 'error');
      else console.warn('[Kafe auth]', message);
    } catch (e) { console.warn('[Kafe auth]', message); }
  }
  function ensureLoader() {
    var box = el('kafeBootTransitionLoader');
    if (box) return box;
    box = document.createElement('div');
    box.id = 'kafeBootTransitionLoader';
    box.style.cssText = 'display:none;position:fixed;inset:0;z-index:10088;align-items:center;justify-content:center;background:rgba(7,11,20,.55);pointer-events:none;';
    box.innerHTML = '<div style="width:42px;height:42px;border-radius:50%;border:3px solid rgba(240,216,120,.25);border-top-color:#F0D878;animation:kafeBootSpin .8s linear infinite"></div><style>@keyframes kafeBootSpin{to{transform:rotate(360deg)}}</style>';
    (document.body || document.documentElement).appendChild(box);
    return box;
  }
  function showLoader() { ensureLoader().style.display = 'flex'; }
  function hideLoader() { var box = el('kafeBootTransitionLoader'); if (box) box.style.display = 'none'; }

  function probeOnline() {
    return new Promise(function (resolve) {
      try { if (navigator.onLine === false) { resolve(false); return; } } catch (e) {}
      var finished = false;
      var controller = null;
      var timer = setTimeout(function () {
        try { if (controller) controller.abort(); } catch (e) {}
        finish(false);
      }, NET_TIMEOUT);
      function finish(ok) {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        resolve(!!ok);
      }
      var options = { method: 'GET', cache: 'no-store', mode: 'cors', credentials: 'omit' };
      try {
        if (typeof AbortController !== 'undefined') {
          controller = new AbortController();
          options.signal = controller.signal;
        }
      } catch (e) {}
      options.headers = { apikey: (window.supabaseClient && window.supabaseClient.supabaseKey) || 'sb_publishable_yqampnRU4wIzRn-3ENi81g_ojYSM4le' };
      fetch('https://evxxvnlwtbaqpjbjaxdk.supabase.co/auth/v1/health?_probe=' + Date.now(), options)
        .then(function (response) { finish(!!(response && response.ok)); })
        .catch(function () { finish(false); });
    });
  }

  function getSessionSafe() {
    return new Promise(function (resolve) {
      var finished = false;
      var fallbackStarted = false;
      var sessionTimer = null;
      var overallTimer = setTimeout(function () { finish(null); }, SESSION_TIMEOUT * 2);
      function finish(session) {
        if (finished) return;
        finished = true;
        if (sessionTimer) clearTimeout(sessionTimer);
        clearTimeout(overallTimer);
        resolve(session || null);
      }
      function recoverUser() {
        if (finished || fallbackStarted) return;
        fallbackStarted = true;
        if (sessionTimer) clearTimeout(sessionTimer);
        try {
          var auth = window.supabaseClient && window.supabaseClient.auth;
          if (!auth || typeof auth.getUser !== 'function') { finish(null); return; }
          auth.getUser().then(function (result) {
            var user = result && result.data && result.data.user;
            finish(user && user.id && !user.is_anonymous ? { user: user } : null);
          }).catch(function () { finish(null); });
        } catch (e) { finish(null); }
      }
      try {
        var auth = window.supabaseClient && window.supabaseClient.auth;
        if (!auth || typeof auth.getSession !== 'function') { finish(null); return; }
        // اگر بازیابی محلی نشست در WebView گیر کند، getUser اعتبار توکن ذخیره‌شده را از سرور می‌سنجد.
        sessionTimer = setTimeout(recoverUser, SESSION_TIMEOUT);
        auth.getSession().then(function (result) {
          var session = result && result.data ? result.data.session : null;
          if (session && session.user && session.user.id && !session.user.is_anonymous) {
            finish(session);
          } else if (result && !result.error && result.data && result.data.session === null) {
            // No saved session is a normal signed-out state, not a reason to call /user.
            finish(null);
          } else {
            recoverUser();
          }
        }).catch(recoverUser);
      } catch (e) { recoverUser(); }
    });
  }

  function loadProfile(userId) {
    return new Promise(function (resolve) {
      var finished = false;
      var timer = setTimeout(function () { finish(null); }, PROFILE_TIMEOUT);
      function finish(profile) {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        resolve(profile || null);
      }
      try {
        if (!window.supabaseClient || !userId) { finish(null); return; }
        window.supabaseClient.from('profiles')
          .select('id,name,phone,role')
          .eq('id', userId)
          .maybeSingle()
          .then(function (result) {
            finish(result && !result.error && result.data ? result.data : null);
          }).catch(function () { finish(null); });
      } catch (e) { finish(null); }
    });
  }

  function enterMainApp(profile) {
    setStage('main');
    hideLoader();
    hide(el('termsScreen'));
    hide(el('splashScreen'));
    hide(el('registerScreen'));
    showBlock(el('app'));
    try { document.body.classList.remove('is-offline'); } catch (e) {}
    try {
      if (profile && typeof window.updateUserDisplay === 'function') {
        Promise.resolve(window.updateUserDisplay(profile)).catch(function () {});
      }
    } catch (e) {}
    try {
      if (typeof window.refreshUserDashboardStats === 'function') window.refreshUserDashboardStats();
    } catch (e) {}
  }

  function showTermsOnly() {
    // اگر این نشست قبلاً تأیید شده، هیچ boot/controller دیگری حق نمایش دوباره ندارد.
    if (termsSeenThisSession()) {
      hide(el('termsScreen'));
      return false;
    }
    setStage('terms');
    hideLoader();
    hide(el('splashScreen'));
    hide(el('registerScreen'));
    hide(el('app'));
    showFlex(el('termsScreen'));
    return true;
  }

  function showRegisterOnly(message) {
    setStage('auth');
    hideLoader();
    hide(el('splashScreen'));
    hide(el('termsScreen'));
    hide(el('app'));
    showFlex(el('registerScreen'));
    if (message) notify(message, 'error');
    probeOnline().then(function (ok) {
      if (!ok) notify('برای ورود و ثبت‌نام، اتصال اینترنت و دسترسی به سرور لازم است.', 'error');
    });
  }

  function showLoginRecovery(message) {
    showRegisterOnly(message);
    try {
      if (window.phonePinAuthMode !== 'login' && typeof window.togglePhonePinMode === 'function') {
        window.togglePhonePinMode();
      }
    } catch (e) {}
  }

  function continueAfterTermsOrSession() {
    showLoader();
    // بررسی health صرفاً شاخص اتصال است؛ نباید نشست معتبر را به‌تنهایی رد کند.
    Promise.all([getSessionSafe(), probeOnline()]).then(function (values) {
      var session = values[0];
      var online = values[1];
      if (session && session.user && session.user.id) {
        loadProfile(session.user.id).then(function (profile) {
          if (profile && profile.id) {
            enterMainApp(profile);
            return;
          }
          // نشست پاک نمی‌شود؛ ممکن است درخواست پروفایل در شبکه ضعیف timeout شده باشد.
          showLoginRecovery(online
            ? 'نشست دریافت شد اما پروفایل از سرور تأیید نشد؛ با شماره و PIN وارد شوید.'
            : 'نشست شما حفظ شده است، اما ارتباط با سرور ناپایدار است؛ پس از برقراری اتصال با شماره و PIN دوباره وارد شوید.');
        });
        return;
      }
      if (!online) {
        showRegisterOnly('اتصال به سرور برقرار نیست؛ پس از برقراری اینترنت دوباره تلاش کنید. ورود آفلاین پشتیبانی نمی‌شود.');
        return;
      }
      showRegisterOnly();
    }).catch(function () {
      showRegisterOnly('بررسی نشست آنلاین ناموفق بود؛ اتصال را بررسی و دوباره تلاش کنید.');
    });
  }

  function afterSplashRoute() {
    if (!termsSeenThisSession()) { showTermsOnly(); return; }
    continueAfterTermsOrSession();
  }

  window.kafeAfterAuthSuccess = function (profile) {
    if (!profile || !profile.id) {
      showLoginRecovery('پروفایل کاربر از سرور تأیید نشد؛ با شماره و PIN دوباره وارد شوید.');
      return false;
    }
    markTermsSeenThisSession();
    hide(el('registerScreen'));
    hide(el('termsScreen'));
    hide(el('splashScreen'));
    hideLoader();
    enterMainApp(profile);
    return true;
  };

  window.acceptTermsAndContinue = function () {
    // جلوگیری از دوبار اجرا شدن با لمس تکراری یا چند controller هم‌زمان.
    if (termsSeenThisSession()) {
      hide(el('termsScreen'));
      return false;
    }
    markTermsSeenThisSession();
    try { localStorage.setItem('kafeTermsAccepted', '1'); } catch (e) {}
    var agree = document.querySelector('#termsScreen .terms-agree-btn');
    if (agree) agree.disabled = true;
    hide(el('termsScreen'));
    continueAfterTermsOrSession();
    return true;
  };

  // محافظ نهایی: اگر کد قدیمی boot بعداً termsScreen را دوباره visible کند،
  // پس از تأیید همین نشست فوراً پنهان می‌ماند.
  function installTermsVisibilityGuard() {
    var terms = el('termsScreen');
    if (!terms || typeof MutationObserver === 'undefined') return;
    if (termsSeenThisSession()) hide(terms);
    var observer = new MutationObserver(function () {
      if (termsSeenThisSession() && terms.style.display !== 'none') hide(terms);
    });
    observer.observe(terms, { attributes: true, attributeFilter: ['style', 'class'] });
  }
  installTermsVisibilityGuard();

  window.addEventListener('online', function () {
    if (el('registerScreen') && el('registerScreen').style.display !== 'none') {
      notify('اتصال اینترنت برقرار شد؛ اکنون می‌توانید دوباره وارد شوید.', 'success');
    }
  });
  window.addEventListener('offline', function () {
    if (el('app') && el('app').style.display !== 'none') {
      notify('اتصال اینترنت قطع شد؛ قابلیت‌های نیازمند سرور موقتاً در دسترس نیستند.', 'error');
    }
  });

  var booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    hide(el('splashScreen'));
    afterSplashRoute();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); }, true);
  } else {
    boot();
  }
})();


/* ===== Migrated Dalil image cloud functions ===== */
/**
 * dalil-images-fix.js
 * شاخه: fix/dalil-images-v3
 * هدف: انتقال تصاویر «دلیل الحیران» از localStorage به Supabase Storage
 * این فایل بعد از main.js لود می‌شود و توابع قبلی را override می‌کند.
 * هیچ تغییری در main.js ایجاد نمی‌کند.
 */
(function () {
  'use strict';

  function getDalilImages() {
    try {
      var s = JSON.parse(localStorage.getItem('cafeDalilImages') || '{}');
      return s && typeof s === 'object' ? s : {};
    } catch (e) {
      return {};
    }
  }

  function saveDalilImagesLocal(all) {
    try {
      localStorage.setItem('cafeDalilImages', JSON.stringify(all || {}));
    } catch (e) {
      if (typeof showNotification === 'function') {
        showNotification('حافظه گوشی برای تصویر کافی نیست', 'error');
      }
    }
  }

  function dalilImageKey(type, gender, rank) {
    if (type === 'child') return 'child_' + rank;
    return (gender === 'female' ? 'female_' : 'male_') + rank;
  }

  async function uploadDalilImageDataUrl(dataUrl, type, rank, slot) {
    if (!dataUrl || dataUrl.indexOf('data:image/') !== 0) return null;
    if (!window.supabaseClient) {
      console.warn('[dalil-fix] uploadDalilImage: no supabaseClient');
      return null;
    }
    try {
      var a = dataUrl.split(',');
      var mime = (a[0].match(/data:([^;]+);base64/) || [, 'image/jpeg'])[1];
      var bin = atob(a[1]);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var blob = new Blob([bytes], { type: mime });
      var ext = (mime.split('/')[1] || 'jpg').replace(/[^a-z0-9]/gi, '') || 'jpg';
      var safeType = String(type || 'male').replace(/[^a-z0-9_]/gi, '');
      var path = 'dalil-images/' + safeType + '_r' + rank + '_s' + slot + '_' + Date.now() + '.' + ext;
      var up = await supabaseClient.storage
        .from('public-assets')
        .upload(path, blob, { upsert: true, contentType: mime });
      if (up.error) throw up.error;
      var pub = supabaseClient.storage.from('public-assets').getPublicUrl(path);
      var url = pub.data && pub.data.publicUrl ? pub.data.publicUrl : null;
      if (!url) throw new Error('publicUrl empty');
      return url;
    } catch (e) {
      console.warn('[dalil-fix] uploadDalilImage', e);
      return null;
    }
  }

  async function syncDalilImagesToCloud(all) {
    try {
      if (typeof cloudSaveAdminSetting === 'function') {
        await cloudSaveAdminSetting('cafeDalilImages', all);
        return true;
      }
      if (window.supabaseClient) {
        var ur = await supabaseClient.from('app_settings').upsert(
          [
            {
              key: 'admin:cafeDalilImages',
              value: all,
              updated_at: new Date().toISOString()
            }
          ],
          { onConflict: 'key' }
        );
        return !ur.error;
      }
    } catch (e) {
      console.warn('[dalil-fix] syncDalilImagesToCloud', e);
    }
    return false;
  }

  async function loadDalilImagesFromCloud() {
    try {
      var cloud = null;
      if (typeof cloudLoadAdminSetting === 'function') {
        cloud = await cloudLoadAdminSetting('cafeDalilImages');
      } else if (window.supabaseClient) {
        var r = await supabaseClient
          .from('app_settings')
          .select('value')
          .eq('key', 'admin:cafeDalilImages')
          .maybeSingle();
        if (!r.error && r.data) cloud = r.data.value;
      }
      if (cloud && typeof cloud === 'object') {
        saveDalilImagesLocal(cloud);
        return cloud;
      }
    } catch (e) {
      console.warn('[dalil-fix] loadDalilImagesFromCloud', e);
    }
    return getDalilImages();
  }

  function closeDalilLightbox() {
    var overlay = document.getElementById('dalilLightbox');
    if (overlay) overlay.style.display = 'none';
    document.body.style.overflow = '';
  }

  function openDalilLightbox(src, alt) {
    if (!src) return;
    var overlay = document.getElementById('dalilLightbox');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'dalilLightbox';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.style.cssText = [
        'display:none',
        'position:fixed',
        'inset:0',
        'z-index:1000000',
        'background:rgba(0,0,0,.94)',
        'align-items:center',
        'justify-content:center',
        'padding:18px 14px 24px',
        'box-sizing:border-box'
      ].join(';');
      overlay.innerHTML =
        '<button type="button" id="dalilLightboxClose" aria-label="بستن" style="position:absolute;top:max(12px, env(safe-area-inset-top));left:12px;z-index:2;border:0;border-radius:12px;padding:10px 14px;background:#c9a84c;color:#111;font-weight:800;font-size:1rem;cursor:pointer;">بستن</button>' +
        '<img id="dalilLightboxImg" alt="" style="max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;border-radius:12px;box-shadow:0 8px 40px rgba(0,0,0,.45);">';
      document.body.appendChild(overlay);
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) closeDalilLightbox();
      });
      overlay.querySelector('#dalilLightboxClose').addEventListener('click', function (e) {
        e.stopPropagation();
        closeDalilLightbox();
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeDalilLightbox();
      });
    }
    var img = document.getElementById('dalilLightboxImg');
    img.src = src;
    img.alt = alt || 'تصویر دلیل الحیران';
    overlay.style.display = 'flex';
    document.body.style.overflow = 'hidden';
  }

  function showDalilRankImages(rank, type, gender) {
    type = type || (typeof selectedType !== 'undefined' ? selectedType : 'adult');
    gender = gender || (typeof selectedGender !== 'undefined' ? selectedGender : 'male');
    var key = dalilImageKey(type, gender, rank);
    var all = getDalilImages();
    var d = all[key] || {};
    var box = document.getElementById('dalilRankImagesBox');
    if (!box) {
      box = document.createElement('div');
      box.id = 'dalilRankImagesBox';
      box.style.cssText =
        'display:flex;flex-direction:column;gap:12px;align-items:stretch;margin:12px 0;';
      var res = document.getElementById('hayranResult');
      if (res && res.parentNode) {
        res.parentNode.insertBefore(box, res.nextSibling);
      } else {
        return;
      }
    }
    box.innerHTML = '';
    [d.img1, d.img2].forEach(function (src, idx) {
      if (!src) return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText =
        'display:block;width:100%;padding:0;border:0;background:transparent;cursor:zoom-in;';
      var im = document.createElement('img');
      im.src = src;
      im.alt = 'مرتبه ' + rank + ' — تصویر ' + (idx + 1);
      im.style.cssText =
        'display:block;width:100%;max-height:62vh;height:auto;border-radius:14px;border:2px solid #c9a84c;object-fit:contain;background:#111;';
      im.loading = 'lazy';
      btn.appendChild(im);
      var cap = document.createElement('div');
      cap.textContent = 'برای دیدن تمام‌صفحه لمس کنید';
      cap.style.cssText = 'margin-top:6px;text-align:center;color:#c9a84c;font-size:.75rem;';
      btn.appendChild(cap);
      btn.addEventListener('click', function () {
        openDalilLightbox(src, im.alt);
      });
      box.appendChild(btn);
    });
    if (!box.children.length) {
      box.innerHTML =
        '<div style="width:100%;text-align:center;color:#777;font-size:.8rem;">برای این مرتبه هنوز تصویری ثبت نشده است.</div>';
    }
  }

  function renderDalilImagesAdmin() {
    var box = document.getElementById('dalilImagesAdmin');
    if (!box) return;
    var all = getDalilImages();
    var html = '';
    [
      ['male', 'آقایان', 'مرد'],
      ['female', 'خانم‌ها', 'زن'],
      ['child', 'اطفال', 'کودک']
    ].forEach(function (group) {
      html +=
        '<div style="margin:14px 0 8px;padding:10px;border-radius:10px;background:#f5efe5;font-weight:800;color:#0A3545;">' +
        group[1] +
        ' — ۹ مرتبه</div>';
      for (var r = 1; r <= 9; r++) {
        var key = dalilImageKey(
          group[0],
          group[0] === 'child' ? 'male' : group[0],
          r
        );
        var d = all[key] || {};
        html +=
          '<div class="admin-card" style="margin-bottom:8px;padding:10px;"><strong style="color:#0A3545;">' +
          group[1] +
          ' — مرتبه ' +
          r +
          ' — دو تصویر</strong>' +
          '<div style="font-size:.72rem;color:#666;margin:4px 0;">تصویر ۱ ' +
          (d.img1 ? '✅' : '❌') +
          ' | تصویر ۲ ' +
          (d.img2 ? '✅' : '❌') +
          '</div>' +
          (d.img1
            ? '<img src="' +
              d.img1 +
              '" style="max-width:80px;max-height:60px;border-radius:6px;margin:4px 4px 4px 0;object-fit:cover;border:1px solid #c9a84c;">'
            : '') +
          (d.img2
            ? '<img src="' +
              d.img2 +
              '" style="max-width:80px;max-height:60px;border-radius:6px;margin:4px 0;object-fit:cover;border:1px solid #c9a84c;">'
            : '') +
          '<input type="file" accept="image/*" data-dalil-type="' +
          group[0] +
          '" data-rank="' +
          r +
          '" data-slot="1" class="dalil-img-file" style="width:100%;margin:4px 0;">' +
          '<input type="file" accept="image/*" data-dalil-type="' +
          group[0] +
          '" data-rank="' +
          r +
          '" data-slot="2" class="dalil-img-file" style="width:100%;margin:4px 0;"></div>';
      }
    });
    box.innerHTML = html;
  }

  window.getDalilImages = getDalilImages;
  window.dalilImageKey = dalilImageKey;
  window.showDalilRankImages = showDalilRankImages;
  window.renderDalilImagesAdmin = renderDalilImagesAdmin;

  document.addEventListener(
    'change',
    function (ev) {
      var t = ev.target;
      if (!t || !t.classList || !t.classList.contains('dalil-img-file')) return;
      var rank = t.getAttribute('data-rank');
      var slot = t.getAttribute('data-slot');
      var type = t.getAttribute('data-dalil-type');
      var file = t.files && t.files[0];
      if (!file) return;
      if (file.size > 2.5 * 1024 * 1024) {
        if (typeof showNotification === 'function') {
          showNotification('حداکثر ۲.۵ مگابایت', 'error');
        }
        return;
      }
      if (typeof showNotification === 'function') {
        showNotification('⏳ در حال آپلود تصویر به سرور...');
      }
      var reader = new FileReader();
      reader.onload = async function () {
        var dataUrl = reader.result;
        var cloudUrl = await uploadDalilImageDataUrl(dataUrl, type, rank, slot);
        if (!cloudUrl || String(cloudUrl).indexOf('https://') !== 0) {
          if (typeof showNotification === 'function') {
            showNotification('آپلود تصویر به سرور ناموفق بود؛ چیزی روی دستگاه ذخیره نشد. اتصال را بررسی کنید.', 'error');
          }
          return;
        }
        var finalUrl = cloudUrl;
        var all = getDalilImages();
        var key = dalilImageKey(
          type,
          type === 'female' ? 'female' : 'male',
          rank
        );
        var cur = all[key] || { img1: '', img2: '' };
        if (slot === '1') cur.img1 = finalUrl;
        else cur.img2 = finalUrl;
        all[key] = cur;
        saveDalilImagesLocal(all);
        syncDalilImagesToCloud(all).then(function (ok) {
          if (typeof showNotification === 'function') {
            showNotification(
              'تصویر روی سرور ذخیره شد' + (ok ? ' و همگام شد' : '؛ همگام‌سازی تنظیمات ناموفق بود'),
              ok ? 'success' : 'error'
            );
          }
        });
        renderDalilImagesAdmin();
      };
      reader.readAsDataURL(file);
    },
    true
  );

  setTimeout(function () {
    loadDalilImagesFromCloud().then(function () {
      try {
        if (typeof renderDalilImagesAdmin === 'function') {
          renderDalilImagesAdmin();
        }
      } catch (e) {}
    });
  }, 2000);

  console.log('[dalil-images-fix] loaded — تصاویر دلیل الحیران حالا به Supabase Storage متصل هستند');
})();


/* ===== Migrated dynamic PWA icon administration ===== */
/**
 * pwa-icon-dynamic.js V4 — online only; no Service Worker messaging — online only; no Service Worker messaging
 * آپلود آیکون از پنل → Supabase
 * manifest استاتیک به همان URLهای Supabase اشاره می‌کند (بدون blob:).
 * فقط apple-touch و favicon در runtime به‌روز می‌شوند.
 */
(function () {
  'use strict';
  if (window.__KAFE_PWA_ICON_DYNAMIC_V4__) return;
  window.__KAFE_PWA_ICON_DYNAMIC_V4__ = true;

  var BASE =
    'https://evxxvnlwtbaqpjbjaxdk.supabase.co/storage/v1/object/public/public-assets/app-media/pwa/';
  var SPECS = [
    { file: 'icon-192.png', size: 192, mode: 'cover' },
    { file: 'icon-512.png', size: 512, mode: 'cover' },
    { file: 'icon-maskable-512.png', size: 512, mode: 'maskable' },
    { file: 'apple-touch-icon.png', size: 180, mode: 'cover' },
    { file: 'favicon.png', size: 128, mode: 'cover' }
  ];

  function notify(msg, kind) {
    if (typeof showNotification === 'function') showNotification(msg, kind);
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      if (String(src).indexOf('data:') !== 0) img.crossOrigin = 'anonymous';
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('image')); };
      img.src = src;
    });
  }

  function drawSquare(img, size, mode) {
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#070B14';
    ctx.fillRect(0, 0, size, size);
    var box = mode === 'maskable' ? size * 0.8 : size;
    var ox = (size - box) / 2;
    var oy = ox;
    var scale = Math.max(box / img.width, box / img.height);
    var w = img.width * scale;
    var h = img.height * scale;
    ctx.drawImage(img, ox + (box - w) / 2, oy + (box - h) / 2, w, h);
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (!blob) reject(new Error('blob'));
        else resolve(blob);
      }, 'image/png');
    });
  }

  async function uploadBlob(path, blob, contentType) {
    if (!window.supabaseClient) throw new Error('no supabase');
    var up = await supabaseClient.storage.from('public-assets').upload(path, blob, {
      upsert: true,
      contentType: contentType || blob.type || 'application/octet-stream',
      cacheControl: path.indexOf('version.txt') >= 0 ? '0' : '60'
    });
    if (up.error) throw up.error;
  }

  function currentIconSrc() {
    try {
      var s = JSON.parse(localStorage.getItem('cafeSettings') || '{}');
      if (s && s.appIcon) return s.appIcon;
    } catch (e) {}
    return localStorage.getItem('cafeAppIcon') || '';
  }

  function pointHeadIcons(version) {
    var q = '?v=' + encodeURIComponent(version || Date.now());
    document.querySelectorAll('link[rel="icon"]').forEach(function (link) {
      link.href = BASE + 'favicon.png' + q;
    });
    document.querySelectorAll('link[rel="apple-touch-icon"]').forEach(function (link) {
      link.href = BASE + 'apple-touch-icon.png' + q;
    });
    // manifest را دست نزن — فایل استاتیک به Supabase اشاره می‌کند
    var man = document.querySelector('link[rel="manifest"]');
    if (man && man.href && String(man.href).indexOf('blob:') === 0) {
      man.href = './manifest.webmanifest?v=' + encodeURIComponent(version || Date.now());
    }
  }

  async function saveVersion(version) {
    var blob = new Blob([String(version)], { type: 'text/plain' });
    await uploadBlob('app-media/pwa/version.txt', blob, 'text/plain');
    try {
      localStorage.setItem('cafePwaIconVersion', String(version));
    } catch (e) {}
    if (typeof cloudSaveAdminSetting === 'function') {
      try {
        await cloudSaveAdminSetting('pwaIconPack', {
          v: version,
          updated_at: new Date().toISOString()
        });
      } catch (e) {}
    }
    pointHeadIcons(version);
  }

  async function publishPwaIcons() {
    var src = currentIconSrc();
    if (!src) return false;
    if (!window.supabaseClient) {
      notify('اتصال سرور برای آیکون میانبر نیست', 'error');
      return false;
    }
    notify('⏳ در حال ساخت آیکون‌های میانبر...');
    var img = await loadImage(src);
    for (var i = 0; i < SPECS.length; i++) {
      var spec = SPECS[i];
      var png = await drawSquare(img, spec.size, spec.mode);
      await uploadBlob('app-media/pwa/' + spec.file, png, 'image/png');
    }
    var version = Date.now();
    await saveVersion(version);
    notify(
      'آیکون روی سرور ذخیره شد. میانبر قبلی را حذف کنید و دوباره به صفحه اصلی اضافه کنید تا آیکون جدید دیده شود.'
    );
    return true;
  }

  function wrapSaver() {
    var orig = window.saveAndApplyAllMediaImages;
    if (typeof orig !== 'function' || orig.__pwaIconWrapped) return;
    var wrapped = async function () {
      var result = await orig.apply(this, arguments);
      try {
        await publishPwaIcons();
      } catch (e) {
        console.warn('[pwa-icon]', e);
        notify('ذخیره لوگو انجام شد، ولی ساخت آیکون میانبر ناموفق بود', 'error');
      }
      return result;
    };
    wrapped.__pwaIconWrapped = true;
    window.saveAndApplyAllMediaImages = wrapped;
  }

  async function boot() {
    wrapSaver();
    // جلوگیری از blob:manifest
    var link = document.querySelector('link[rel="manifest"]');
    if (link && link.href && String(link.href).indexOf('blob:') === 0) {
      link.href = './manifest.webmanifest?v=' + Date.now();
    }
    try {
      var res = await fetch(BASE + 'version.txt?t=' + Date.now(), { cache: 'no-store' });
      if (res.ok) {
        var text = ((await res.text()) || '').trim();
        if (/^\d+$/.test(text)) pointHeadIcons(text);
      }
    } catch (e) {}
  }

  window.publishPwaIcons = publishPwaIcons;
  if (document.readyState === 'complete') boot();
  else window.addEventListener('load', boot);
})();


/* ===== Migrated UI layer coordination ===== */
/* ui-layer-fix.js — محدود به مدیریت هم‌پوشانی لایه‌ها؛ بدون بارگذاری وابستگی‌های تاریخی */
(function () {
  'use strict';
  if (window.__KAFE_UI_LAYER_ONLINE_V1__) return;
  window.__KAFE_UI_LAYER_ONLINE_V1__ = true;

  function closeSettings() {
    var panel = document.getElementById('settingsPanel');
    if (!panel) return;
    panel.style.display = 'none';
    panel.classList.remove('active');
  }
  function closeMenu() {
    if (typeof window.closeMenuDrawer === 'function') {
      window.closeMenuDrawer();
      return;
    }
    var overlay = document.getElementById('menuDrawerOverlay');
    var drawer = document.getElementById('menuDrawer');
    if (overlay) overlay.classList.remove('active');
    if (drawer) drawer.classList.remove('active');
    document.body.style.overflow = '';
  }
  function closeAdmin() {
    var panel = document.getElementById('adminPanel');
    if (!panel) return;
    panel.style.display = 'none';
    panel.classList.remove('active');
  }
  function closeOtherLayers(keep) {
    if (keep !== 'settings') closeSettings();
    if (keep !== 'menu') closeMenu();
    if (keep !== 'admin') closeAdmin();
  }
  function wrap(name) {
    var original = window[name];
    if (typeof original !== 'function' || original.__kafeLayerWrapped) return;
    var wrapped = function () {
      try {
        if (name === 'toggleUserSettings') {
          var panel = document.getElementById('settingsPanel');
          var opening = panel && !(panel.style.display === 'block' || panel.style.display === 'flex' || panel.classList.contains('active'));
          if (opening) closeOtherLayers('settings');
        } else if (name === 'toggleMenuDrawer') {
          var drawer = document.getElementById('menuDrawer');
          var openingMenu = drawer && !drawer.classList.contains('active');
          if (openingMenu) closeOtherLayers('menu');
        } else if (name === 'toggleAdmin') {
          closeOtherLayers('admin');
        }
      } catch (e) {}
      return original.apply(this, arguments);
    };
    wrapped.__kafeLayerWrapped = true;
    window[name] = wrapped;
  }
  function apply() {
    wrap('toggleUserSettings');
    wrap('toggleMenuDrawer');
    wrap('toggleAdmin');
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(apply, 0); });
  } else {
    setTimeout(apply, 0);
  }
  window.addEventListener('load', function () { setTimeout(apply, 200); });
})();


/* ===== Public menu guard: ازدواج با جدایی =====
   فهرست مدیریت و فهرست عمومی ممکن است جداگانه ساخته شوند.
   کارت فقط وقتی اضافه می‌شود که رندر عمومی آن را نساخته باشد. */
(function () {
  'use strict';
  if (window.__KAFE_MARRIAGE_SEPARATION_PUBLIC_CARD_V2__) return;
  window.__KAFE_MARRIAGE_SEPARATION_PUBLIC_CARD_V2__ = true;

  var modalId = 'marriageSeparationModal';

  function hasCard(grid) {
    return !!grid.querySelector(
      '[data-modal-id="' + modalId + '"], [onclick*="' + modalId + '"]'
    );
  }

  function addMarriageSeparationCard() {
    var grid = document.getElementById('modalsHomeGrid');
    if (!grid || !document.getElementById(modalId) || hasCard(grid)) return;

    var card = document.createElement('div');
    card.className = 'modals-home-item';
    card.setAttribute('data-modal-id', modalId);
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.innerHTML =
      '<span class="mh-icon">💔</span>' +
      '<span class="mh-label">ازدواج با جدایی</span>';

    function open() {
      if (typeof window.openModalGlass === 'function') {
        window.openModalGlass(modalId);
      }
    }
    card.addEventListener('click', open);
    card.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });
    grid.appendChild(card);
  }

  function start() {
    addMarriageSeparationCard();
    var grid = document.getElementById('modalsHomeGrid');
    if (grid && typeof MutationObserver !== 'undefined') {
      new MutationObserver(addMarriageSeparationCard).observe(grid, { childList: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();

/* ===== Online-only network gate: no tools/calculations are available offline ===== */
(function () {
  'use strict';
  if (window.__KAFE_ONLINE_ONLY_GATE_V1__) return;
  window.__KAFE_ONLINE_ONLY_GATE_V1__ = true;

  var MESSAGE = 'برای استفاده از کافه سرکتاب میعاد به اینترنت نیاز دارید';
  var HEALTH_URL = 'https://evxxvnlwtbaqpjbjaxdk.supabase.co/auth/v1/health';
  var API_KEY = 'sb_publishable_yqampnRU4wIzRn-3ENi81g_ojYSM4le';
  var overlay = null;
  var locked = false;
  var checking = false;

  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'kafeOnlineOnlyLock';
    overlay.setAttribute('role', 'alert');
    overlay.setAttribute('aria-live', 'assertive');
    overlay.style.cssText = 'display:flex;position:fixed;inset:0;z-index:2147483647;align-items:center;justify-content:center;box-sizing:border-box;padding:24px;background:#070B14;color:#F0D878;text-align:center;direction:rtl;font:800 18px/2 Tahoma,Arial,sans-serif;';
    var message = document.createElement('div');
    message.textContent = MESSAGE;
    overlay.appendChild(message);
    (document.body || document.documentElement).appendChild(overlay);
    return overlay;
  }

  function lock() {
    locked = true;
    ensureOverlay().style.display = 'flex';
    try { document.documentElement.classList.add('kafe-online-only-locked'); } catch (e) {}
  }

  function unlock() {
    locked = false;
    if (overlay) overlay.style.display = 'none';
    try { document.documentElement.classList.remove('kafe-online-only-locked'); } catch (e) {}
  }

  function checkOnline() {
    if (navigator.onLine === false) {
      lock();
      return;
    }
    if (checking) return;
    checking = true;
    var controller = null;
    var timer = setTimeout(function () {
      try { if (controller) controller.abort(); } catch (e) {}
    }, 4500);
    var options = { method: 'GET', cache: 'no-store', mode: 'cors', credentials: 'omit',
      headers: { apikey: API_KEY } };
    try {
      if (typeof AbortController !== 'undefined') {
        controller = new AbortController();
        options.signal = controller.signal;
      }
    } catch (e) {}
    fetch(HEALTH_URL + '?online_only=' + Date.now(), options)
      .then(function (response) {
        // A temporary health-check failure must not block an already-open app.
        // Only a confirmed browser-level offline state locks the interface.
        if (response && response.ok) unlock();
      })
      .catch(function () {
        // Keep the current UI state during transient network/server failures.
      })
      .then(function () {
        clearTimeout(timer);
        checking = false;
      });
  }

  document.addEventListener('click', function (event) {
    if (!locked || (overlay && overlay.contains(event.target))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  document.addEventListener('keydown', function (event) {
    if (!locked) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  window.addEventListener('offline', lock);
  window.addEventListener('online', checkOnline);

  // Do not cover the app while the initial health check is still pending.
  // checkOnline() will still lock immediately when the browser reports offline.
  checkOnline();
  setInterval(checkOnline, 20000);
})();
