// Home: Record first, then every other page in three groups (the list is Chrome.PAGES), who is playing, and a line about today.
(function () {
  'use strict';
  var h = PC.h, $ = function (id) { return document.getElementById(id); };
  function rooms() {
    Chrome.GROUPS.forEach(function (g) {
      $('rooms').appendChild(h('section', { 'class': 'room' }, [h('h2', { text: g.label })].concat(
        Chrome.PAGES.filter(function (p) { return p.group === g.id; }).map(function (p) {
          return h('a', { 'class': 'door', href: p.href }, [h('span', { 'class': 'doorIcon', style: 'background:' + p.tint }, [Chrome.icon(p.icon)]),
            h('span', { 'class': 'doorText' }, [h('b', { text: p.label }), h('small', { text: p.sub })])]);
        }))));
    });
  }
  async function paint() {
    var takes = Store.live(await Store.all('takes')), today = PC.sessionId(new Date());
    var mine = takes.filter(function (t) { return PC.sessionOf(t) === today; });
    $('today').textContent = mine.length ? 'Today: ' + mine.length + (mine.length === 1 ? ' take' : ' takes') + ' so far' : (takes.length ? 'A new day. The next take is Take 1.' : 'No takes yet. Tap Record to begin.');
    var days = {}; takes.forEach(function (t) { var d = PC.sessionOf(t); days[d] = (days[d] || 0) + 1; });
    var box = $('days'); box.textContent = '';
    Object.keys(days).sort().reverse().slice(0, 30).forEach(function (d) {
      box.appendChild(h('div', { 'class': 'dayRow' }, [new Date(d.slice(2) + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }), days[d] + (days[d] === 1 ? ' take' : ' takes')]));
    });
    if (!Object.keys(days).length) box.appendChild(h('div', { 'class': 'hint', text: 'Nothing yet.' }));
  }
  document.addEventListener('DOMContentLoaded', function () {
    Players.mount($('who'));
    Chrome.init({ page: 'home', desc: 'Pick where to go. Everything you can change is in ⚙️ on each page.', sections: [] });
    rooms(); ToyKeys.mount($('toy'));
    var id = PC.store.get('lastPage', null), last = Chrome.PAGES.filter(function (p) { return p.id === id && p.group; })[0];
    if (last) { $('cont').hidden = false; $('cont').href = last.href.split('#')[0]; $('cont').textContent = '↩ Back to ' + last.label; }
    PC.on('store', paint); paint();
  });
})();
