// Googleアナリティクスが送った中身を読み取り、「送った情報を見る」で見せる。
// 送る処理に割りこむので、アナリティクスのタグより先に読む。
(() => {
  const events = [];
  const $ = id => document.getElementById(id);

  // 1回の送信に、いくつかの出来事がまとまっていることがある（本文の1行が1つ）
  function keep(url, body) {
    try {
      const { pathname, searchParams } = new URL(url, location.href);
      if (!pathname.endsWith('/g/collect')) return;
      const lines = typeof body === 'string' && body.trim() ? body.trim().split(/\r?\n/) : [''];
      for (const line of lines) events.push({ ...Object.fromEntries(searchParams), ...Object.fromEntries(new URLSearchParams(line)) });
      show();
    } catch {}
  }

  // 広告ブロックなどで止められたものは数えない
  const { fetch, navigator } = window, beacon = navigator.sendBeacon;
  window.fetch = function (input, options) {
    const result = fetch.apply(this, arguments);
    result.then(() => keep(input?.url || input, options?.body), () => {});
    return result;
  };
  if (beacon) navigator.sendBeacon = function (url, body) {
    const sent = beacon.apply(navigator, arguments);
    if (sent) keep(url, body);
    return sent;
  };

  const ua = navigator.userAgent;
  const find = (list, other) => (list.find(([pattern]) => pattern.test(ua)) || [, other])[1];
  const browser = find([[/Edg/, 'Edge'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']], '');
  const device = model => find([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android' + (model ? `（${model}）` : '')], [/Mac/, 'Mac'], [/Windows/, 'Windowsのパソコン'], [/Linux|CrOS/, 'パソコン']], '分からない機器');
  const language = code => { try { return new Intl.DisplayNames('ja', { type: 'language' }).of(code); } catch { return code; } };
  const host = url => { try { return new URL(url).host; } catch { return url; } };

  function action(event) {
    if (event.en === 'page_view') return '開いた';
    if (event.en === 'scroll') return '下まで見た';
    if (event.en === 'user_engagement') return '見ていた時間';
    if (event.en === 'click') {
      const url = event['ep.link_url'], link = [...document.links].find(a => a.href === url);
      return `「${(link?.querySelector('h2')?.lastChild || link)?.textContent || host(url)}」を押した`;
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
      ['見たページ', (first.dt || '').split(' | ')[0]],
      ['したこと', [...new Set(events.map(action))].join('、')],
      ['どこから来たか', first.dr ? host(first.dr) : '直接開いた'],
      ['使っている機器', [device(first.uam), browser].filter(Boolean).join('、')],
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
