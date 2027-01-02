// Contact page: prepares an email in the visitor's own email app, or copies it. This page sends nothing itself.
(function () {
  'use strict';
  const form = document.querySelector('[data-contact-form]');
  if (!form) return;
  const TO = 'fynxteam5@gmail.com', {topic, page, company, message} = form.elements;
  const status = form.querySelector('[data-contact-status]'), hint = form.querySelector('[data-contact-hint]');
  const business = () => /^(?:advertising|partnerships)$/.test(topic.value);
  const SUPPORT = hint.textContent;
  function sync() {
    form.querySelector('[data-for=business]').hidden = !business();
    form.querySelector('[data-for=support]').hidden = business();
    hint.textContent = business()
      ? 'Describe the product, the placement or integration you have in mind, your timing and your budget or terms.'
      : SUPPORT;
  }
  function draft() {
    const about = topic.selectedOptions[0].text, extra = (business() ? company : page).value.trim();
    return {
      subject: 'FYNX: ' + about,
      body: (extra ? (business() ? 'Company: ' : 'Page: ') + extra + '\n\n' : '') + message.value.trim() + '\n'
    };
  }
  const wanted = new URLSearchParams(location.search).get('topic');
  if ([...topic.options].some(o => o.value === wanted)) topic.value = wanted;
  sync();
  topic.addEventListener('change', sync);
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!message.value.trim()) { message.value = ''; form.reportValidity(); return; }
    const {subject, body} = draft();
    location.href = 'mailto:' + TO + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body.replace(/\n/g, '\r\n'));
    status.textContent = 'Check your email app and press Send there. If nothing opened, use Copy message.';
  });
  form.querySelector('[data-contact-copy]').addEventListener('click', async () => {
    if (!message.value.trim()) { message.value = ''; form.reportValidity(); return; }
    const {subject, body} = draft();
    try {
      await navigator.clipboard.writeText('To: ' + TO + '\nSubject: ' + subject + '\n\n' + body);
      status.textContent = 'Copied. Paste it into an email to ' + TO + '.';
    } catch {
      status.textContent = 'Copying was blocked. Email ' + TO + ' instead.';
    }
  });
})();
