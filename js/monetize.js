'use strict';
// ───────── 광고 / 결제 어댑터 ─────────
// 원칙: 전면(Interstitial) 광고 없음. 보상형(Rewarded) 광고만, 항상 유저가 눌렀을 때만.
// 웹 빌드: 테스트용 가짜 광고/결제. 네이티브(Capacitor) 빌드: AdMob Rewarded + 스토어 결제로 교체.
const Monetize = {
  native: !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()),

  /** 보상형 광고. 끝까지 보면 true */
  async rewarded(placement) {
    if (S.iap.adfree) { UI.toast('광고 제거 혜택으로 즉시 지급!'); return true; }
    if (this.native && window.AdMobRewarded) {
      // 예: @capacitor-community/admob
      // await AdMob.prepareRewardVideoAd({ adId: AD_UNITS[placement] }); const r = await AdMob.showRewardVideoAd(); return !!r;
      return window.AdMobRewarded(placement);
    }
    return this._fakeAd(placement);
  },
  _fakeAd(placement) {
    return new Promise(res => {
      Audio2.duck(true);
      let t = 3;
      const el = U.el(`<div class="fake-ad"><div class="cnt">${t}</div><div class="box">📺 보상형 광고 (테스트)<br><br><small>실제 앱에서는 AdMob 보상형 광고가 재생됩니다.<br>위치: ${placement}</small></div><div class="tiny">끝까지 시청하면 보상이 지급됩니다</div></div>`);
      document.body.appendChild(el);
      const iv = setInterval(() => {
        t--; el.querySelector('.cnt').textContent = t > 0 ? t : '✕ 닫기';
        if (t <= 0) {
          clearInterval(iv);
          el.querySelector('.cnt').style.cursor = 'pointer';
          el.onclick = () => { el.remove(); Audio2.duck(false); res(true); };
        }
      }, 1000);
    });
  },

  /** 인앱 결제. 성공 시 true */
  async purchase(productId) {
    const p = D.IAP.find(x => x.id === productId);
    if (this.native && window.StorePurchase) return window.StorePurchase(productId); // cordova-plugin-purchase 등
    return new Promise(res => {
      UI.confirm(`[테스트 결제]<br><b>${p.name}</b><br>₩${p.price.toLocaleString()}<br><small class="tiny">실제 앱에서는 Google Play / App Store 결제창이 열립니다.</small>`, '결제하기', ok => res(ok));
    });
  },
  restore() { UI.toast('구매 내역을 복원했습니다'); },
};
