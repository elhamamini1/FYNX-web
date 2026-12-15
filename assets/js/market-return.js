(() => {
  const back = document.querySelector('[data-market-back]');
  if (!back) return;
  const tools = {
    markets: ['','currencies','crypto'],
    analysis: ['indicators','patterns','volatility','correlation','liquidity','historical-data'],
    positioning: ['cot']
  };
  const query = new URLSearchParams(location.search);
  const section = query.get('fromNews');
  const tool = query.get('fromTool');
  if (Object.hasOwn(tools,section) && tools[section].some(id=>tool==='/markets/'+id)) {
    back.href = '/news?'+new URLSearchParams({section, tool});
    back.textContent = '← News · '+section[0].toUpperCase()+section.slice(1);
    for (const link of document.querySelectorAll('.tabbar a.tab, a.market-card')) {
      const url = new URL(link.href);
      url.searchParams.set('fromNews', section);
      url.searchParams.set('fromTool', tool);
      link.href = url.href;
    }
  }
  document.querySelector('.tabbar a.active')?.setAttribute('aria-current','page');
})();
