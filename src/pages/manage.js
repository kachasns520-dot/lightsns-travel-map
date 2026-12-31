(function () {
  var MODULE_ID = 'lightsns-pc-page-travel-map';
  var PAGE_NAME = 'manage';
  function loadApp(asset, version) {
    return new Promise(function (resolve, reject) {
      if (window.LSTravelMap) return resolve();
      var s = document.createElement('script');
      s.src = asset + 'app.js?v=' + encodeURIComponent(version);
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('加载失败')); };
      document.body.appendChild(s);
    });
  }
  if (window.module && window.module.id === MODULE_ID && window.module.action_base) {
    var root = document.createElement('div');
    document.body.appendChild(root);
    loadApp(window.module.asset_base, String(window.module.version || '0')).then(function () {
      window.LSTravelMap.launch({
        action: window.module.action_base,
        asset: window.module.asset_base,
        version: String(window.module.version || '0'),
        container: root,
        mobile: false
      });
    });
    return;
  }
  if (window.LS && LS.page && typeof LS.page.register === 'function') {
    LS.page.register('module-' + MODULE_ID + '__' + PAGE_NAME, {
      css: 'module.css',
      init: function (page) {
        var self = this;
        var ver = String(self.__moduleVersion || '0');
        page.el.innerHTML = LS.ui.loadingHtml();
        return loadApp(self.__moduleCdnUrl + '/', ver).then(function () {
          if (page._lstm) page._lstm.leave();
          page._lstm = window.LSTravelMap.launch({
            action: self.__moduleUrl + '/',
            asset: self.__moduleCdnUrl + '/',
            version: ver,
            container: page.el,
            mobile: true
          });
        });
      },
      onShow: function (page) { if (page._lstm && page._lstm.show) page._lstm.show(); },
      onDestroy: function (page) { if (page._lstm) page._lstm.leave(); page._lstm = null; }
    });
  }
}());
