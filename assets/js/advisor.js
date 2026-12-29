/* No free text or client records. Meeting choices and workload stay in memory. */
(function () {
  'use strict';
  const investor = 'https://www.investor.gov/introduction-investing/getting-started/';
  const guides = {
    first: {
      name:'First conversation',
      prepare:'Bring the service description and fee schedule. Ask each person to choose one decision they want to make.',
      prompts:[
        ['Priorities', 'Which decision brought us together, and what would make this meeting worthwhile?'],
        ['Timing', 'Which goals have a fixed date? Which could wait a year?'],
        ['Scope', 'Who is involved, and which decisions or services are outside this engagement?'],
        ['Compensation', 'How is each person paid, what conflicts might come up and how will they be handled?'],
        ['Communication', 'What is a comfortable way to exchange documents and ask questions?']
      ],
      client:'Choose the first goal and list any missing information.',
      advisor:'Confirm the agreed scope, costs and next contact date.',
      links:[['Set a goal','/personal-finance/savings-goals'],['Check the cost of advice','/personal-finance/advisor-costs'],['Investor.gov · Choosing a professional',investor+'working-investment-professional']]
    },
    cash: {
      name:'Cash flow and debt',
      prepare:'Bring a blank monthly calendar. Mark the timing of income and bills together, using the client’s own records.',
      prompts:[
        ['Essentials', 'Which bills must be covered before the next payday?'],
        ['Timing', 'Where does the calendar show a gap between income and expenses?'],
        ['Debt', 'Which balances, rates, due dates or payment terms need checking?'],
        ['Unexpected costs', 'If income paused for a month, what funds could be reached and when?'],
        ['Next month', 'Which one change could we check together in a month?']
      ],
      client:'Track one pay cycle and flag any dates that felt tight.',
      advisor:'Compare the agreed scenarios and list any assumptions to confirm.',
      links:[['Build a budget','/personal-finance/budgeting'],['Compare debt payments','/personal-finance/debt-planner'],['CFPB · Money toolkit','https://www.consumerfinance.gov/consumer-tools/educator-tools/your-money-your-goals/toolkit/']]
    },
    risk: {
      name:'Portfolio review',
      prepare:'Gather the previous plan and dated holdings. Compare the same dates, currency and fee basis.',
      prompts:[
        ['Changes', 'What has changed in the household since the last review?'],
        ['Horizon', 'Which goals need money soon, and which have a longer horizon?'],
        ['Exposure', 'Where might several funds, jobs or assets depend on the same industry?'],
        ['Stress test', 'What would a decline mean in dollars? Which plans would be affected first?'],
        ['Benchmarks', 'Does the comparison cover the same period, risk and costs as the portfolio?']
      ],
      client:'Confirm spending dates and any constraints the comparison missed.',
      advisor:'Document the benchmark, dates, costs and scenarios discussed.',
      links:[['Check allocation','/personal-finance/investment-allocation'],['Stress-test a portfolio','/tools/portfolio-stress-test'],['Investor.gov · Diversification',investor+'asset-allocation']]
    },
    retirement: {
      name:'Retirement income',
      prepare:'Use a blank timeline and dated benefit estimates. Mark expected income and spending changes separately.',
      prompts:[
        ['Start dates', 'What could shift your last day of work or first year of retirement?'],
        ['Expenses', 'Which essential, flexible and occasional expenses belong in the first year?'],
        ['Income', 'Which payments are documented, when do they start and how might they change?'],
        ['Uncertainty', 'What happens if care costs rise or the first few years have lower returns?'],
        ['Open questions', 'Which benefit estimates or tax assumptions need an independent check?']
      ],
      client:'Confirm the dates and source of each benefit estimate.',
      advisor:'Compare spending scenarios and note the assumptions that matter most.',
      links:[['Model retirement income','/tools/retirement'],['Review retirement accounts','/personal-finance/retirement-accounts'],['US Social Security · Benefits','https://www.ssa.gov/retirement/plan-for-retirement']]
    },
    fees: {
      name:'Fees and service',
      prepare:'Use current disclosures for each arrangement. Set the same balance, period and level of service for the comparison.',
      prompts:[
        ['Services', 'Which services were used, and which are included but rarely needed?'],
        ['Recurring costs', 'Which advisory, account and fund charges recur? Where are they disclosed?'],
        ['One-time costs', 'Which transaction, transfer or exit charges could apply?'],
        ['Alternatives', 'What changes in support, access and total cost under another arrangement?'],
        ['Conflicts', 'Who receives compensation from each option, and what remains unclear?']
      ],
      client:'Identify the services you want to keep and request missing disclosures.',
      advisor:'Prepare a cost comparison in dollars using consistent inputs.',
      links:[['Compare advisor costs','/personal-finance/advisor-costs'],['Explore investment funds','/learn/funds-howto'],['Investor.gov · Fees',investor+'understanding-fees']]
    },
    family: {
      name:'Family and caregiving',
      prepare:'Agree who may attend and what can be discussed. Keep documents and personal identifiers in approved secure channels.',
      prompts:[
        ['Consent', 'Whose decisions are being discussed and what information may be shared?'],
        ['Support', 'Which tasks could use support while preserving the person’s choices?'],
        ['Authority', 'Which permissions or documents need review by a qualified professional?'],
        ['Continuity', 'Who would handle regular bills or urgent requests if the usual contact were unavailable?'],
        ['Safeguards', 'How will everyone verify an unexpected request before acting?']
      ],
      client:'Identify the questions to take to a qualified local professional.',
      advisor:'Confirm communication permissions before sharing a recap.',
      links:[['Planning checklist','/personal-finance/estate-planner'],['Security checkup','/personal-finance/security-checkup'],['CFPB · Caregiver guides','https://www.consumerfinance.gov/consumer-tools/managing-someone-elses-money/']]
    }
  };

  function agenda(key, minutes, indices) {
    const guide = guides[key];
    const chosen = guide.prompts.filter((_,i) => indices.includes(i));
    if (!chosen.length) return [];
    const close = Math.ceil(minutes / 8);
    const available = minutes - close;
    const rows = chosen.map(([title,question], i) => ({
      title, question, duration: Math.floor(available / chosen.length) + Number(i < available % chosen.length)
    }));
    return [...rows, {title:'Confirm next steps', question:'What did we decide, who will do each task, and when will we check back?', duration:close}];
  }

  function budget(minutes, clients, reviews, extra, weeks, hours) {
    const annualMinutes = weeks * hours * 60;
    const perClient = reviews * (minutes + extra);
    const booked = clients * perClient;
    return {annualMinutes, booked, capacity:Math.floor(annualMinutes / perClient)};
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = {guides, agenda, budget};
    return;
  }
  const byId = id => document.getElementById('ad-' + id);
  const element = (tag, text) => {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    return el;
  };
  const picker = byId('guide'), time = byId('time'), questions = byId('pick');
  for (const [id, guide] of Object.entries(guides)) picker.add(new Option(guide.name, id));
  const requested = new URLSearchParams(location.search).get('guide');
  if (Object.hasOwn(guides, requested)) picker.value = requested;

  function choices() {
    questions.querySelectorAll('label').forEach(el => el.remove());
    guides[picker.value].prompts.forEach(([name], i) => {
      const label = element('label'), check = element('input');
      check.type = 'checkbox';
      check.value = i;
      check.checked = true;
      label.append(check, name);
      questions.append(label);
    });
    draw();
  }

  function draw() {
    const guide = guides[picker.value], minutes = Number(time.value);
    const indices = Array.from(questions.querySelectorAll(':checked'), input => Number(input.value));
    const rows = agenda(picker.value, minutes, indices);
    byId('meta').textContent = 'Client guide  /  ' + minutes + ' minutes';
    byId('title').textContent = guide.name;
    byId('prep').textContent = guide.prepare;
    byId('run').textContent = rows.length ? indices.length + (indices.length === 1 ? ' topic' : ' topics') + ' + follow-up · ' + minutes + ' minutes' : 'Select at least one topic to build a guide.';
    byId('agenda').replaceChildren(...rows.map(row => {
      const item = element('li'), body = element('div');
      body.append(element('h3', row.title), element('p', row.question));
      item.append(element('b', row.duration + ' min'), body);
      return item;
    }));
    const follow = ['Client · ' + guide.client, 'Advisor · ' + guide.advisor];
    byId('follow').replaceChildren(...follow.map(text => element('li', text)));
    byId('refs').replaceChildren(...guide.links.map(([title, href]) => {
      const link = element('a', title);
      link.href = href;
      return link;
    }));
    byId('download').disabled = byId('print').disabled = !rows.length;
    byId('download').onclick = () => {
      const content = ['FYNX  /  ' + guide.name + '  /  ' + minutes + ' minutes', guide.prepare,
        ...rows.map(row => row.duration + ' min · ' + row.title + '\n' + row.question + '\nNotes _____________________________'),
        'Next steps', ...follow.map(task => task + '\nDue ____________________'),
        ...guide.links.map(([title, href]) => title + '\n' + new URL(href, 'https://fynxnews.com').href),
        'Educational discussion prompts only. FYNX does not provide individual financial, tax or legal advice.'];
      const url = URL.createObjectURL(new Blob([content.join('\r\n\r\n')], {type:'text/plain;charset=utf-8'}));
      const link = element('a');
      link.href = url;
      link.download = 'fynx-meeting-' + picker.value + '.txt';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    };
  }

  function updateBudget() {
    const result = byId('result');
    const inputs = Array.from(byId('values').querySelectorAll('input'));
    const bad = inputs.find(input => !input.validity.valid);
    if (bad) {
      result.textContent = bad.closest('label').textContent + ' · Enter ' + (bad.step ? 'a multiple of ' + bad.step : 'a whole number') + ' from ' + bad.min + ' to ' + bad.max + '.';
      return;
    }
    const {annualMinutes, booked, capacity} = budget(Number(time.value), ...inputs.map(input => input.valueAsNumber));
    const used = element('progress');
    used.max = annualMinutes;
    used.value = Math.min(booked, annualMinutes);
    used.setAttribute('aria-label', 'Review time allocated');
    const length = total => {
      const minutes = Math.abs(total), hours = Math.floor(minutes / 60);
      return hours.toLocaleString() + 'h' + (minutes % 60 ? ' ' + minutes % 60 + 'm' : '');
    };
    result.replaceChildren(
      element('strong', capacity.toLocaleString() + (capacity === 1 ? ' household' : ' households')),
      element('p', length(booked) + ' required · ' + length(annualMinutes) + ' available'),
      used, element('p', booked === annualMinutes ? 'Fully allocated.' : length(annualMinutes - booked) + (booked > annualMinutes ? ' over budget.' : ' remaining.'))
    );
  }
  time.addEventListener('change', () => { draw(); updateBudget(); });
  questions.addEventListener('change', draw);
  picker.addEventListener('change', choices);
  byId('reset').addEventListener('click', choices);
  byId('print').addEventListener('click', () => window.print());
  byId('values').addEventListener('input', updateBudget);
  choices();
  updateBudget();
})();
