/* FYNX My Home alerts, shown inside Customize Home. Off unless the page says <meta name="fynx-my-home-alerts"
 * content="on">, because delivery needs backend/home-alerts.cjs to be deployed first. Alerts are saved apart from
 * follows, in notificationPreferences.homeAlerts, and each change is saved at once so turning one off is immediate. */
(function (root) {
  'use strict';
  const doc = root.document; if (doc.querySelector('meta[name="fynx-my-home-alerts"]')?.content !== 'on') return;
  const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  root.FynxHomeViewsAlerts = {
    /** One row per saved follow and timeline. `rows` is [{id, name}]. */
    draw(host, rows, tell) {
      const api = root.FynxAccountSync, uid = api?.sync.uid; host.replaceChildren(); if (!uid) { host.append(el('p', 'hv-note', 'Sign in to set alerts.')); return; }
      const prefs = api.accountData('notificationPreferences') || {}, saved = prefs.homeAlerts || {};
      const note = el('p', 'hv-note', 'Alerts are off until you turn one on here. Email and browser alerts also need to be on in '), a = el('a', '', 'Notifications'); a.href = '/notifications'; note.append(a, '.'); host.append(note);
      for (const {id, name} of rows) {
        const now = saved[id] || {}, set = el('fieldset', 'hv-alert'), pick = el('select'); set.append(el('legend', '', name)); pick.setAttribute('aria-label', 'How often for ' + name); for (const [v, t] of [['', 'Off'], ['day', 'Once a day'], ['hours', 'Every few hours']]) pick.append(new Option(t, v)); pick.value = now.email || now.push ? now.every || '' : '';
        const box = (c, t) => { const l = el('label', 'hv-choice'), i = el('input'); i.type = 'checkbox'; i.checked = now[c] === true; l.append(i, el('span', '', t)); return [l, i]; }, [le, email] = box('email', 'Email'), [lp, push] = box('push', 'Browser'); set.append(pick, le, lp); host.append(set);
        const save = async () => {
          const on = pick.value && (email.checked || push.checked); if (pick.value && !on) { tell('Choose Email or Browser to turn on alerts for ' + name + '.'); return; }
          try { if (api.sync.uid !== uid) throw Error(); await api.save('notificationPreferences', 'default', {homeAlerts: {[id]: on ? {every: pick.value, email: email.checked, push: push.checked, at: Date.now()} : null}}); tell(on ? 'Alerts on for ' + name + '.' : 'Alerts off for ' + name + '.'); } catch (_) { tell('Not saved yet. FYNX will keep trying while this page is open.'); }
        };
        for (const i of [pick, email, push]) i.addEventListener('change', save);
      }
    }
  };
})(window);
