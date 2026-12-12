(function () {
  'use strict';
  if (window.__AF_LOADED__) return;
  window.__AF_LOADED__ = true;

  const D = window.BOT_DATA || {};
  const savedName = D.name || "Nguyen Van A";
  const savedPhone = D.phone || "0912345678";
  const savedBankAcc = D.bank_acc || "1234567890";
  const savedBankName = D.bank_name || "MB BANK";
  const savedPin = D.pin || "123456";

  const log = (m) => { try { console.log('[AutoTool] ' + m); } catch(e){} };
  log('🚀 Loaded for ' + savedPhone);

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const setVal = (el, val) => {
    if (!el) return;
    el.focus();
    try {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, val);
    } catch (e) { el.value = val; }
    el.dispatchEvent(new Event('input',  { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new Event('blur',   { bubbles: true }));
  };

  const click = (el) => {
    if (!el) return;
    const r = el.getBoundingClientRect();
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: r.left + r.width/2, clientY: r.top + r.height/2 };
    try {
      el.dispatchEvent(new TouchEvent('touchstart', opts));
      el.dispatchEvent(new TouchEvent('touchend', opts));
    } catch (e) {}
    el.dispatchEvent(new MouseEvent('mousedown', opts));
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    el.dispatchEvent(new MouseEvent('click', opts));
  };

  const visibleInputs = () => Array.from(document.querySelectorAll('input')).filter(el =>
    el.type !== 'hidden' && !el.readOnly && !el.disabled &&
    (el.offsetParent !== null || el.offsetWidth > 0 || el.offsetHeight > 0)
  );

  const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
  const rand = a => a[Math.floor(Math.random() * a.length)];
  const rd = n => Array.from({length: n}, () => Math.floor(Math.random() * 10)).join('');
  const rl = n => Array.from({length: n}, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
  const user = rl(4 + Math.floor(Math.random() * 4)) + rd(2);
  const pass = 'Aa' + rd(6) + rand(['x','y','z']);

  window.__AF_USERNAME__ = user;
  window.__AF_PASSWORD__ = pass;

  function fillRegister() {
    const vis = visibleInputs();
    const uI = vis.find(el => /username|tên đăng nhập|tài khoản/i.test(el.placeholder || ''))
            || vis.find(el => el.type === 'text' && !/mật khẩu|password|họ|tên|email|sđt|số điện thoại/i.test(el.placeholder || ''));
    if (uI && !uI.value) setVal(uI, user);

    vis.filter(el => el.type === 'password' || /mật khẩu|password|nhập lại/i.test(el.placeholder || ''))
       .forEach(el => { if (!el.value) setVal(el, pass); });

    const nI = vis.find(el => /họ và tên|họ tên|tên thật/i.test(el.placeholder || ''));
    if (nI && !nI.value) setVal(nI, savedName);

    let phoneInput = vis.find(el => el.type === 'tel')
                  || vis.find(el => /sđt|số điện thoại|phone/i.test(el.placeholder || '') && !/tài khoản|username/i.test(el.placeholder || ''));
    if (phoneInput && !phoneInput.value) {
      let p = String(savedPhone).replace(/\D/g, '');
      if (p.startsWith('84')) p = p.substring(2);
      if (p.startsWith('0'))  p = p.substring(1);
      const phText = (phoneInput.placeholder || '').toLowerCase();
      const maxLen = phoneInput.getAttribute('maxlength');
      const need10 = phText.includes('10 số') || (maxLen && +maxLen >= 10);
      let finalPhone = (phText.includes('+84') && !need10) ? p : '0' + p;
      setVal(phoneInput, finalPhone);
      log('📱 Điền SĐT: ' + finalPhone);
    }
  }

  function clickRegister() {
    let btn = document.getElementById('insideRegisterSubmitClick')
           || Array.from(document.querySelectorAll('button, div[role="button"], input[type="submit"]'))
              .find(b => /đăng ký|register|tạo tài khoản/i.test(b.innerText) && b.offsetParent !== null);
    if (!btn) return false;
    btn.removeAttribute('disabled');
    btn.classList.remove('disabled', 'is-disabled', 'ui-button--disabled');
    click(btn);
    if (btn.parentElement) click(btn.parentElement);
    log('🚀 Clicked register!');
    return true;
  }

  let submitted = false;
  const check = () => {
    if (!/register|signup|dang-ky|reg/i.test(location.pathname + location.search)) return;
    fillRegister();
    if (!submitted && visibleInputs().some(el => el.value === user)) {
      submitted = true;
      setTimeout(clickRegister, 800);
    }
  };

  const start = () => {
    setInterval(check, 1200);
    setInterval(() => {
      const isOtp = Array.from(document.querySelectorAll('input'))
        .some(e => e.maxLength >= 4 && e.maxLength <= 6);
      if (isOtp && !window.__AF_OTP_NOTIFIED__) {
        window.__AF_OTP_NOTIFIED__ = true;
        log('📩 Đã tới trang OTP');
      }
    }, 1500);
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();