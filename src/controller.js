LS.page.registerModule({
  css: 'module.css',
  init: function (page) {
    var self = this;
    var ver = String(self.__moduleVersion || '0');
    page.el.innerHTML = LS.ui.loadingHtml();
    function loadApp() {
      return new Promise(function (resolve, reject) {
        if (window.LSTravelMap) return resolve();
        var s = document.createElement('script');
        s.src = self.__moduleCdnUrl + '/app.js?v=' + encodeURIComponent(ver);
        s.onload = function () { resolve(); };
        s.onerror = function () { reject(new Error('加载失败')); };
        document.body.appendChild(s);
      });
    }
    return loadApp().then(function () {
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
  onShow: function (page) {
    if (page._lstm && page._lstm.show) page._lstm.show();
  },
  onDestroy: function (page) {
    if (page._lstm) page._lstm.leave();
    page._lstm = null;
  }
});
