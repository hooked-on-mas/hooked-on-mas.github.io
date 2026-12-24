// Googleアナリティクスが送った中身を読み取り、「送った情報を見る」で見せる。
// 送る処理に割りこむので、アナリティクスのタグより先に読む。
(() => {
  const events = [];
  const $ = id => document.getElementById(id);

  // 記録はすべてここを通る。訪問を数えるのに使うものだけを通す: 1回目の「開いた」、押したリンク、見ていた時間。
  // スクロールしていなくても出る「下まで見た」などは送らない。
  const kept = ['page_view', 'click', 'user_engagement'];
  let viewed = false;

  // このページのアドレス（dl）は「?」よりうしろを、来る前のページのアドレス（dr）はサイト名よりうしろを落とす
  const plain = text => text.replace(/(^|[?&])(dl|dr)=([^&]*)/g, (all, before, name, value) => {
    let at = '';
    try { at = decodeURIComponent(value); } catch {}
    return `${before}${name}=${encodeURIComponent(name === 'dl' ? at.split(/[?#]/)[0] : at.replace(/^([\w-]+:\/\/[^/?#]*).*$/, '$1/'))}`;
  });

  // 1回の送信に、いくつかの出来事がまとまっていることがある（本文の1行が1つ）。記録の送信でなければ null
  function sift(url, body) {
    if (!new URL(url, location.href).pathname.endsWith('/g/collect')) return null;
    url = plain(String(url));
    const shared = Object.fromEntries(new URL(url, location.href).searchParams), lines = [], found = [];
    for (const line of (typeof body === 'string' ? plain(body.trim()) : '').split(/\r?\n/)) {
      const event = { ...shared, ...Object.fromEntries(new URLSearchParams(line)) }, view = event.en === 'page_view';
      if (!kept.includes(event.en) || (view && viewed)) continue;
      viewed ||= view;
      lines.push(line);
      found.push(event);
    }
    return { url, body: typeof body === 'string' ? lines.join('\r\n') : body, events: found };
  }

  // 広告ブロックなどで止められたものは、送ったものに入れない
  function keep(found, sent) {
    if (!sent) {
      if (found.some(e => e.en === 'page_view')) viewed = false;
      return;
    }
    events.push(...found);
    show();
  }

  const { fetch, navigator } = window, beacon = navigator.sendBeacon;
  window.fetch = function (input, options) {
    const record = sift(input?.url || input, options?.body);
    if (!record) return fetch.apply(this, arguments);
    if (!record.events.length) return Promise.resolve(new Response(null, { status: 204 }));
    const result = fetch.call(this, record.url, { ...options, body: record.body });
    result.then(() => keep(record.events, true), () => keep(record.events, false));
    return result;
  };
  if (beacon) navigator.sendBeacon = function (url, body) {
    const record = sift(url, body);
    if (!record) return beacon.apply(navigator, arguments);
    if (!record.events.length) return true;
    const sent = beacon.call(navigator, record.url, record.body);
    keep(record.events, sent);
    return sent;
  };

  const ua = navigator.userAgent;
  const find = (list, other) => (list.find(([pattern]) => pattern.test(ua)) || [, other])[1];
  // 名前と版。送った中身にくわしいものがあれば、それを使う
  function browser(first) {
    const brand = decodeURIComponent(first.uafvl || '').split('|').map(b => b.split(';')).find(([n]) => n && !/^Chromium$|Not.*Brand/i.test(n));
    if (brand) return brand.join(' ').replace(/^(Google|Microsoft) /, '');
    const [name, mark] = find([[/Edg/, ['Edge', 'Edg']], [/OPR/, ['Opera', 'OPR']], [/SamsungBrowser/, ['Samsung Internet', 'SamsungBrowser']], [/FxiOS/, ['Firefox', 'FxiOS']], [/Firefox/, ['Firefox', 'Firefox']], [/CriOS/, ['Chrome', 'CriOS']], [/Chrome/, ['Chrome', 'Chrome']], [/Safari/, ['Safari', 'Version']]], ['', '-']);
    return [name, ua.match(new RegExp(mark + '/([\\d.]+)'))?.[1]].filter(Boolean).join(' ');
  }
  function device(first) {
    const name = find([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Mac/, 'Mac'], [/Windows/, 'Windows'], [/CrOS/, 'ChromeOS'], [/Linux/, 'Linux']], '分からない機器');
    // Windows 11 は、ここでは13以上の番号になる。スマホの版は、ブラウザの名乗りにも入っている
    const release = first.uap === 'Windows' && first.uapv ? (parseInt(first.uapv) >= 13 ? '11' : '10')
      : first.uapv || ua.match(/(?:Android|iPhone OS|CPU OS) ([\d._]+)/)?.[1].replaceAll('_', '.');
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
