// 訪問者数を数える（Google アナリティクス）。
// ヨーロッパでは、数えるためのCookieに同意が要る。同意を聞く画面は出さず、時間帯がヨーロッパのとき（隠されていて分からないときも）は数えない。
{
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const counted = location.hostname === 'hooked-on-mas.github.io' // 手元で開いたときは数えない
    && /^(Africa|America|Antarctica|Asia|Australia|Indian|Pacific)\//.test(zone)
    // 名前はほかの地域でも、ヨーロッパの決まりが及ぶところ。太平洋などのフランス領にも、フランスの同じ決まりがある
    && !/\/(Ceuta|Cayenne|Guadeloupe|Marigot|Martinique|Miquelon|St_Barthelemy|Famagusta|Nicosia|Mayotte|Reunion|Kerguelen|DumontDUrville|Noumea|Tahiti|Marquesas|Gambier|Wallis)$/.test(zone);

  if (counted) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    // アドレスの「?」よりうしろは送らない
    gtag('set', { page_location: location.origin + location.pathname });
    gtag('js', new Date());
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-T82PQBN2';
    document.head.append(tag);
    document.addEventListener('DOMContentLoaded', () => { document.querySelector('footer').hidden = false; });
  } else {
    // 前に来たときに付いたCookieを消す
    for (const cookie of document.cookie.split('; ')) {
      const name = cookie.split('=')[0];
      if (!name.startsWith('_ga')) continue;
      for (const domain of ['', `; domain=${location.hostname}`]) document.cookie = `${name}=; path=/; max-age=0${domain}`;
    }
  }
}
