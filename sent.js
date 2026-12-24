// Googleアナリティクスが送った中身を読み取り、「送った情報を見る」で見せる。
// 送る処理に割りこむので、アナリティクスのタグより先に読む。
(() => {
  const events = [];
  const $ = id => document.getElementById(id);

  // 1回の送信に、いくつかの出来事がまとまっていることがある（本文の1行が1つ）。記録の送信でなければ null
  function read(url, body) {
    const { pathname, searchParams } = new URL(url, location.href);
    if (!pathname.endsWith('/g/collect')) return null;
    const shared = Object.fromEntries(searchParams);
    return (typeof body === 'string' ? body.trim() : '').split(/\r?\n/)
      .map(line => ({ line, event: { ...shared, ...Object.fromEntries(new URLSearchParams(line)) } }));
  }

  // 訪問を数えるには「開いた」が1回あればよい。スクロールしていなくても出る「下まで見た」と、2回目からの「開いた」は送らない。
  // 残った本文を返す。何も残らなければ false
  function sift(url, body) {
    const all = read(url, body);
    const left = all?.filter(({ event }) => event.en !== 'scroll' && !(event.en === 'page_view' && events.some(e => e.en === 'page_view')));
    if (!all || left.length === all.length) return body;
    return left.length > 0 && left.map(({ line }) => line).join('\r\n');
  }

  function keep(url, body) {
    const all = read(url, body);
    if (!all) return;
    events.push(...all.map(({ event }) => event));
    show();
  }

  // 広告ブロックなどで止められたものは数えない
  const { fetch, navigator } = window, beacon = navigator.sendBeacon;
  window.fetch = function (input, options) {
    const url = input?.url || input, body = sift(url, options?.body);
    if (body === false) return Promise.resolve(new Response(null, { status: 204 }));
    const result = fetch.call(this, input, options && { ...options, body });
    result.then(() => keep(url, body), () => {});
    return result;
  };
  if (beacon) navigator.sendBeacon = function (url, data) {
    const body = sift(url, data);
    if (body === false) return true;
    const sent = beacon.call(navigator, url, body);
    if (sent) keep(url, body);
    return sent;
  };

  const ua = navigator.userAgent;
  const find = (list, other) => (list.find(([pattern]) => pattern.test(ua)) || [, other])[1];
  // 名前と版。版は、送った中身に細かい番号があればそれを使う
  function browser(first) {
    const [name, mark] = find([[/Edg/, ['Edge', 'Edg']], [/FxiOS/, ['Firefox', 'FxiOS']], [/Firefox/, ['Firefox', 'Firefox']], [/CriOS/, ['Chrome', 'CriOS']], [/Chrome/, ['Chrome', 'Chrome']], [/Safari/, ['Safari', 'Version']]], ['', '-']);
    const full = decodeURIComponent(first.uafvl || '').split('|').map(b => b.split(';')).find(([n]) => name && n.includes(name))?.[1];
    return [name, full || ua.match(new RegExp(mark + '/([\\d.]+)'))?.[1]].filter(Boolean).join(' ');
  }
  function device(first) {
    const name = find([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Mac/, 'Mac'], [/Windows/, 'Windows'], [/CrOS/, 'ChromeOS'], [/Linux/, 'Linux']], '分からない機器');
    // Windows 11 は、ここでは13以上の番号になる
    const release = first.uap === 'Windows' && first.uapv ? (parseInt(first.uapv) >= 13 ? '11' : '10') : first.uapv;
    const more = [first.uam, [first.uaa, first.uab].filter(Boolean).join(' ')].filter(Boolean).join('、');
    return [name, release].filter(Boolean).join(' ') + (more ? `（${more}）` : '');
  }
  const language = code => { try { return new Intl.DisplayNames('ja', { type: 'language' }).of(code); } catch { return code; } };
  const host = url => { try { return new URL(url).host; } catch { return url; } };

  function action(event) {
    if (event.en === 'page_view') return '開いた';
    if (event.en === 'user_engagement') return '見ていた時間';
    if (event.en === 'click') {
      const url = event['ep.link_url'], link = [...document.links].find(a => a.href === url);
      return `「${(link?.querySelector('h2')?.lastChild || link)?.textContent || host(url)}」を押した（${host(url)}）`;
    }
    return event.en;
  }

  function show() {
    const list = $('sent-list');
    if (!list) return;
    const first = events[0];
    $('sent-none').hidden = !!first;
    list.replaceChildren();
    if (!first) return;
    const rows = [
      ['見たページ', [(first.dt || '').split(' | ')[0], (first.dl || '').replace(/^https?:\/\//, '')].filter(Boolean).join('\n')],
      ['したこと', [...new Set(events.map(action))].join('、')],
      ['どこから来たか', first.dr ? host(first.dr) : '直接開いた'],
      ['使っている機器', [device(first), browser(first)].filter(Boolean).join('、')],
      ['画面と言語', [(first.sr || '').replace('x', '×'), language(first.ul)].filter(Boolean).join('、')],
      ['だいたいの場所', '市区町村くらいまで'],
      ['Cookieの番号', first.cid],
    ];
    for (const [name, value] of rows) {
      const dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = name;
      dd.textContent = value || 'なし';
      // 長い番号は、せまい画面では点のところで折る
      if (name === 'Cookieの番号' && value) dd.replaceChildren(...value.split(/(?<=\.)/).flatMap(part => [part, document.createElement('wbr')]));
      list.append(dt, dd);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    show();
    $('sent-open').onclick = () => $('sent').showModal();
    $('sent-close').onclick = () => $('sent').close();
  });
})();
