(() => {
  const SLUG = __SLUG_JSON__;
  const API_BASE = __API_BASE_JSON__;
  const RADIUS_MAP = { none: '0px', sm: '4px', md: '8px', lg: '14px' };
  const currentScript = document.currentScript;

  function el(tag, attrs, text) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
    }
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function storageKey(freq) {
    return 'zozo_popup_' + SLUG + '_' + freq;
  }

  function wasPopupShown(freq) {
    try {
      if (freq === 'once') return window.localStorage.getItem(storageKey(freq)) === '1';
      if (freq === 'session') return window.sessionStorage.getItem(storageKey(freq)) === '1';
    } catch (_) {}
    return false;
  }

  function markPopupShown(freq) {
    try {
      if (freq === 'once') window.localStorage.setItem(storageKey(freq), '1');
      if (freq === 'session') window.sessionStorage.setItem(storageKey(freq), '1');
    } catch (_) {}
  }

  function buildStyles(d, isPopup) {
    const radius = RADIUS_MAP[d.radius || 'md'] || '8px';
    const bg = d.backgroundColor || '#ffffff';
    const fg = d.textColor || '#1f2937';
    const btn = d.buttonColor || '#0d5c4d';
    const inline = d.layout === 'inline';
    return `
      :host { all: initial; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: ${fg}; }
      * { box-sizing: border-box; }
      .zm-card { background: ${bg}; color: ${fg}; border: 1px solid rgba(17,24,39,0.12); border-radius: ${radius}; padding: 24px; max-width: ${inline ? '640px' : '460px'}; width: 100%; box-shadow: 0 1px 3px rgba(0,0,0,0.06); position: relative; }
      .zm-title { margin: 0 0 6px; font-size: 20px; font-weight: 600; line-height: 1.3; color: ${fg}; }
      .zm-desc { margin: 0 0 16px; font-size: 14px; line-height: 1.5; opacity: 0.78; color: ${fg}; }
      .zm-form { display: flex; flex-direction: column; gap: 14px; }
      .zm-row { display: flex; flex-direction: ${inline ? 'row' : 'column'}; gap: 12px; flex-wrap: wrap; align-items: ${inline ? 'flex-end' : 'stretch'}; }
      .zm-field { display: flex; flex-direction: column; gap: 5px; ${inline ? 'flex: 1 1 180px;' : 'width: 100%;'} }
      .zm-label { font-size: 13px; font-weight: 500; color: ${fg}; }
      .zm-req { color: #dc2626; margin-left: 2px; }
      .zm-input, .zm-select, .zm-textarea { width: 100%; padding: 9px 12px; font-size: 14px; font-family: inherit; color: #111827; background: #ffffff; border: 1px solid #d1d5db; border-radius: ${radius}; outline: none; transition: border-color 0.15s; }
      .zm-input:focus, .zm-select:focus, .zm-textarea:focus { border-color: ${btn}; box-shadow: 0 0 0 2px ${btn}26; }
      .zm-textarea { min-height: 82px; resize: vertical; }
      .zm-check, .zm-radio-opt { display: flex; align-items: flex-start; gap: 8px; font-size: 13px; line-height: 1.45; cursor: pointer; color: ${fg}; }
      .zm-check input, .zm-radio-opt input { margin-top: 2px; accent-color: ${btn}; width: 15px; height: 15px; }
      .zm-radio-group { display: flex; flex-direction: column; gap: 6px; }
      .zm-help { font-size: 12px; opacity: 0.7; color: ${fg}; margin: 0; }
      .zm-btn { padding: 10px 18px; border: 0; border-radius: ${radius}; background: ${btn}; color: #ffffff; font-size: 14px; font-weight: 600; font-family: inherit; cursor: pointer; ${inline ? 'height: 40px; white-space: nowrap;' : 'width: 100%;'} transition: opacity 0.15s; }
      .zm-btn:hover { opacity: 0.92; }
      .zm-btn:disabled { opacity: 0.6; cursor: not-allowed; }
      .zm-err { color: #dc2626; font-size: 13px; margin: 0; }
      .zm-success { text-align: center; padding: 16px 8px; font-size: 15px; font-weight: 500; color: ${fg}; }
      .zm-hp { position: absolute !important; left: -9999px !important; width: 1px; height: 1px; overflow: hidden; }
      ${isPopup ? `
      .zm-backdrop { position: fixed; inset: 0; z-index: 2147483000; background: rgba(15,23,42,0.58); display: flex; align-items: center; justify-content: center; padding: 16px; }
      .zm-close { position: absolute; top: 12px; right: 12px; width: 28px; height: 28px; border: 0; border-radius: 999px; background: rgba(17,24,39,0.08); color: ${fg}; font-size: 18px; line-height: 1; cursor: pointer; display: flex; align-items: center; justify-content: center; }
      .zm-close:hover { background: rgba(17,24,39,0.16); }
      ` : ''}
      @media (max-width: 520px) { .zm-row { flex-direction: column; align-items: stretch; } .zm-btn { width: 100%; } }
    `;
  }

  function renderField(field) {
    const wrap = el('div', { class: 'zm-field' });
    const fid = 'zm-' + SLUG + '-' + field.name;

    if (field.type === 'checkbox') {
      const lbl = el('label', { class: 'zm-check', for: fid });
      const cb = el('input', { type: 'checkbox', id: fid, name: field.name });
      if (field.required) cb.required = true;
      const span = el('span', null, field.label);
      if (field.required) span.appendChild(el('span', { class: 'zm-req' }, '*'));
      lbl.appendChild(cb);
      lbl.appendChild(span);
      wrap.appendChild(lbl);
      if (field.helpText) wrap.appendChild(el('p', { class: 'zm-help' }, field.helpText));
      return wrap;
    }

    const lbl = el('label', { class: 'zm-label', for: fid }, field.label);
    if (field.required) lbl.appendChild(el('span', { class: 'zm-req' }, '*'));
    wrap.appendChild(lbl);

    if (field.type === 'textarea') {
      const ta = el('textarea', { class: 'zm-textarea', id: fid, name: field.name, placeholder: field.placeholder || '' });
      if (field.required) ta.required = true;
      wrap.appendChild(ta);
    } else if (field.type === 'select') {
      const sel = el('select', { class: 'zm-select', id: fid, name: field.name });
      if (field.required) sel.required = true;
      sel.appendChild(el('option', { value: '' }, field.placeholder || 'Select an option...'));
      (field.options || []).forEach((opt) => sel.appendChild(el('option', { value: opt }, opt)));
      wrap.appendChild(sel);
    } else if (field.type === 'radio') {
      const grp = el('div', { class: 'zm-radio-group' });
      (field.options || []).forEach((opt, i) => {
        const optLbl = el('label', { class: 'zm-radio-opt' });
        const radio = el('input', { type: 'radio', name: field.name, value: opt });
        if (field.required && i === 0) radio.required = true;
        optLbl.appendChild(radio);
        optLbl.appendChild(el('span', null, opt));
        grp.appendChild(optLbl);
      });
      wrap.appendChild(grp);
    } else {
      const t = ['email', 'tel', 'number', 'date'].includes(field.type) ? field.type : 'text';
      const inp = el('input', { class: 'zm-input', type: t, id: fid, name: field.name, placeholder: field.placeholder || '' });
      if (field.required) inp.required = true;
      wrap.appendChild(inp);
    }

    if (field.helpText) wrap.appendChild(el('p', { class: 'zm-help' }, field.helpText));
    return wrap;
  }

  function mountForm(host, config, isPopup, onClosePopup) {
    const d = config.design || {};
    const shadow = host.shadowRoot || host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '';

    const style = el('style', null, buildStyles(d, isPopup));
    shadow.appendChild(style);

    const card = el('div', { class: 'zm-card', role: isPopup ? 'dialog' : 'region', 'aria-modal': isPopup ? 'true' : undefined });
    if (isPopup && onClosePopup) {
      const closeBtn = el('button', { type: 'button', class: 'zm-close', 'aria-label': 'Close' }, '×');
      closeBtn.addEventListener('click', onClosePopup);
      card.appendChild(closeBtn);
    }

    if (config.title) card.appendChild(el('h3', { class: 'zm-title' }, config.title));
    if (config.description) card.appendChild(el('p', { class: 'zm-desc' }, config.description));

    const formEl = el('form', { class: 'zm-form', novalidate: '' });
    const inlineMode = d.layout === 'inline' && !(config.fields || []).length;
    const primaryRow = el('div', { class: inlineMode ? 'zm-row' : 'zm-form' });

    if (d.showName !== false) {
      const nameWrap = el('div', { class: 'zm-field' });
      const nameLbl = el('label', { class: 'zm-label', for: 'zm-name-' + SLUG }, 'Name');
      if (d.nameRequired) nameLbl.appendChild(el('span', { class: 'zm-req' }, '*'));
      const nameInp = el('input', { class: 'zm-input', id: 'zm-name-' + SLUG, name: 'name', autocomplete: 'name', placeholder: 'Your name' });
      if (d.nameRequired) nameInp.required = true;
      nameWrap.appendChild(nameLbl);
      nameWrap.appendChild(nameInp);
      primaryRow.appendChild(nameWrap);
    }

    const emailWrap = el('div', { class: 'zm-field' });
    const emailLbl = el('label', { class: 'zm-label', for: 'zm-email-' + SLUG }, 'Email');
    emailLbl.appendChild(el('span', { class: 'zm-req' }, '*'));
    const emailInp = el('input', { class: 'zm-input', id: 'zm-email-' + SLUG, name: 'email', type: 'email', autocomplete: 'email', placeholder: 'you@example.com', required: '' });
    emailWrap.appendChild(emailLbl);
    emailWrap.appendChild(emailInp);
    primaryRow.appendChild(emailWrap);

    if (inlineMode) {
      const submitBtn = el('button', { type: 'submit', class: 'zm-btn' }, d.buttonText || 'Subscribe');
      primaryRow.appendChild(submitBtn);
      formEl.appendChild(primaryRow);
    } else {
      formEl.appendChild(primaryRow);
    }

    (config.fields || []).forEach((field) => formEl.appendChild(renderField(field)));

    const hpWrap = el('div', { class: 'zm-hp', 'aria-hidden': 'true' });
    hpWrap.appendChild(el('input', { type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off' }));
    formEl.appendChild(hpWrap);

    if (d.showConsent !== false) {
      const cLbl = el('label', { class: 'zm-check' });
      const cBox = el('input', { type: 'checkbox', name: 'consent', required: '' });
      cLbl.appendChild(cBox);
      cLbl.appendChild(el('span', null, d.consentText || 'I agree to receive marketing emails. Unsubscribe anytime.'));
      formEl.appendChild(cLbl);
    }

    const errEl = el('p', { class: 'zm-err', role: 'alert', hidden: '' });
    formEl.appendChild(errEl);

    if (!inlineMode) {
      formEl.appendChild(el('button', { type: 'submit', class: 'zm-btn' }, d.buttonText || 'Subscribe'));
    }

    formEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      errEl.hidden = true;
      errEl.textContent = '';

      const fd = new FormData(formEl);
      const nameVal = String(fd.get('name') || '').trim();
      const emailVal = String(fd.get('email') || '').trim();
      const websiteVal = String(fd.get('website') || '');
      const consentChecked = d.showConsent === false ? true : Boolean(fd.get('consent'));

      if (d.nameRequired && !nameVal) {
        errEl.textContent = 'Please enter your name.';
        errEl.hidden = false;
        return;
      }
      if (!/^\S+@\S+\.\S+$/.test(emailVal)) {
        errEl.textContent = 'Please enter a valid email address.';
        errEl.hidden = false;
        return;
      }
      if (d.showConsent !== false && !consentChecked) {
        errEl.textContent = 'Please agree to receive emails.';
        errEl.hidden = false;
        return;
      }

      const fieldsPayload = {};
      for (const field of config.fields || []) {
        const val = field.type === 'checkbox' ? (fd.get(field.name) ? 'true' : 'false') : String(fd.get(field.name) || '').trim();
        if (field.required && (!val || (field.type === 'checkbox' && val !== 'true'))) {
          errEl.textContent = 'Please fill in "' + field.label + '".';
          errEl.hidden = false;
          return;
        }
        if (val) fieldsPayload[field.name] = val;
      }

      const btn = formEl.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;

      try {
        const res = await fetch(API_BASE + '/public/forms/' + encodeURIComponent(SLUG) + '/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: nameVal, email: emailVal, website: websiteVal, consent: consentChecked, fields: fieldsPayload }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Could not submit the form. Please try again.');
        }
        const data = json.data || {};
        if (isPopup) markPopupShown(d.popupFrequency || 'once');
        if (data.redirectUrl) {
          window.location.assign(data.redirectUrl);
          return;
        }
        formEl.hidden = true;
        card.appendChild(el('div', { class: 'zm-success' }, data.message || config.successMessage || 'Thanks for subscribing!'));
      } catch (err) {
        errEl.textContent = err && err.message ? err.message : 'Something went wrong.';
        errEl.hidden = false;
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    card.appendChild(formEl);

    if (isPopup) {
      const backdrop = el('div', { class: 'zm-backdrop' });
      backdrop.addEventListener('click', (ev) => {
        if (ev.target === backdrop && onClosePopup) onClosePopup();
      });
      backdrop.appendChild(card);
      shadow.appendChild(backdrop);
    } else {
      shadow.appendChild(card);
    }
  }

  async function init() {
    let res;
    try {
      res = await fetch(API_BASE + '/public/forms/' + encodeURIComponent(SLUG));
    } catch (_) {
      return;
    }
    if (!res.ok) return;
    const payload = await res.json().catch(() => null);
    if (!payload || !payload.success || !payload.data) return;
    const config = payload.data;
    const d = config.design || {};

    if (config.kind === 'Popup Forms') {
      const freq = d.popupFrequency || 'once';
      if (wasPopupShown(freq)) return;
      const delayMs = Math.max(0, Number(d.popupDelaySeconds ?? 3)) * 1000;
      window.setTimeout(() => {
        const host = document.createElement('div');
        host.setAttribute('data-zozo-popup', SLUG);
        document.body.appendChild(host);
        const onKey = (ev) => { if (ev.key === 'Escape') close(); };
        const close = () => {
          document.removeEventListener('keydown', onKey);
          markPopupShown(freq);
          host.remove();
        };
        document.addEventListener('keydown', onKey);
        mountForm(host, config, true, close);
        fetch(API_BASE + '/public/forms/' + encodeURIComponent(SLUG) + '/view', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {});
      }, delayMs);
      return;
    }

    let targets = Array.from(document.querySelectorAll('[data-zozo-form="' + SLUG + '"]'));
    if (!targets.length && currentScript && currentScript.parentNode) {
      const fallbackHost = document.createElement('div');
      fallbackHost.setAttribute('data-zozo-form', SLUG);
      currentScript.parentNode.insertBefore(fallbackHost, currentScript);
      targets = [fallbackHost];
    }
    if (!targets.length) return;

    targets.forEach((host) => mountForm(host, config, false, null));
    fetch(API_BASE + '/public/forms/' + encodeURIComponent(SLUG) + '/view', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
