'use strict';
// ───────── 부트스트랩 / 게임 루프 ─────────
(async function boot() {
  const pct = U.$('#load-pct');
  await Promise.all([A.load(p => pct.textContent = Math.round(p * 100) + '%'), Audio2.init()]);
  U.$('#splash-loading').classList.add('hidden');
  U.$('#splash-tap').classList.remove('hidden');
  U.$('#splash').addEventListener('click', start, { once: true });
})();

function start() {
  Audio2.unlock();
  U.$('#splash').remove();
  const firstRun = !S.tutorial;
  G.checkDay();
  if (!S.daily.p.login) G.daily('login', 1);
  B.init();
  UI.init();
  Audio2.music('battle');
  if (firstRun) cutscene(() => { S.tutorial = true; Save.write(); UI.banner('마왕군 진격 개시!', '퀘스트를 따라 힘을 되찾으세요', 2400); });
  else {
    const away = (Date.now() - S.lastSeen) / 1000;
    if (away > 60) UI.offlinePopup(G.offlineReward(away));
    if (G.attCan()) setTimeout(() => UI.open('attendance'), away > 60 ? 600 : 300);
  }
  let last = performance.now();
  const speed = Math.min(8, +new URLSearchParams(location.search).get('speed') || 1); // 개발용 배속
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    for (let i = 0; i < speed; i++) B.update(dt);
    B.draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  setInterval(() => { if (G.checkDay()) UI.toast('새로운 하루! 일일 미션과 던전이 초기화됐어요'); Save.write(); }, 10000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) Save.write();
    else {
      const away = (Date.now() - S.lastSeen) / 1000;
      if (away > 120) UI.offlinePopup(G.offlineReward(away));
      S.lastSeen = Date.now();
    }
  });
  window.addEventListener('pagehide', () => Save.write());
}

function cutscene(done) {
  const lines = [
    { who: '', text: '천 년 전, 마왕은 용사 파티에게 패배해 봉인당했다…', pose: 'dim' },
    { who: '', text: '그리고 오늘 밤. 붉은 달이 뜨자, 봉인이 풀렸다!', pose: 'glow' },
    { who: '마왕', text: '크하하하! 마왕님의 귀환이다! 세상아, 공포에 떨어라!', pose: 'big' },
    { who: '마왕', text: '……어라? 몸이 왜 이렇게 작아?! 내 힘이… 겨우 이것뿐이라고?!', pose: 'small' },
    { who: '마왕', text: '용사 놈들… 흩어진 부하들을 다시 모아서, 전부 사냥해주마!', pose: 'small' },
  ];
  const el = U.el(`<div class="cutscene"><button class="skip">건너뛰기 ▶▶</button><div class="art"></div><div class="line"><span class="who"></span><span class="txt"></span><span class="next">▼</span></div></div>`);
  document.body.appendChild(el);
  const cv = A.portrait('lord', 96); el.querySelector('.art').appendChild(cv);
  let i = 0;
  const show = () => {
    const l = lines[i];
    el.querySelector('.who').textContent = l.who; el.querySelector('.txt').textContent = l.text;
    cv.style.opacity = l.pose === 'dim' ? 0 : 1;
    cv.style.filter = l.pose === 'glow' ? 'brightness(0) drop-shadow(0 0 12px #e43b44)' : 'none';
    cv.style.width = cv.style.height = l.pose === 'big' ? '240px' : l.pose === 'small' ? '110px' : '160px';
    if (l.pose === 'small') Audio2.play('hit', 0.6);
    if (l.pose === 'glow') Audio2.play('boss', 0.6);
  };
  const end = () => { el.remove(); done(); };
  el.querySelector('.skip').onclick = e => { e.stopPropagation(); end(); };
  el.onclick = () => { i++; if (i >= lines.length) end(); else show(); };
  show();
}
