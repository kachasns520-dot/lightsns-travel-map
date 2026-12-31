(function () {
  var MODULE_ID = 'lightsns-pc-page-travel-map';
  if (!(window.module && window.module.id === MODULE_ID && window.module.action_base)) return;
  function boot() {
    if (typeof LS !== 'undefined' && LS.header) LS.header();
    var root = document.createElement('div');
    document.body.appendChild(root);
    window.LSTravelMap.launch({
      action: window.module.action_base,
      asset: window.module.asset_base,
      version: String(window.module.version || '0'),
      container: root,
      mobile: false
    });
    if (typeof LS !== 'undefined' && LS.footer) LS.footer();
  }
  if (window.LSTravelMap) return boot();
  var s = document.createElement('script');
  s.src = window.module.asset_base + 'app.js?v=' + encodeURIComponent(String(window.module.version || '0'));
  s.onload = boot;
  document.body.appendChild(s);
}());
