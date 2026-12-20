const WIDGET_JS = `(function () {
  if (window.__SITEBOT_WIDGET_LOADED__) return;
  window.__SITEBOT_WIDGET_LOADED__ = true;

  var script = document.currentScript;
  if (!script) {
    var scripts = document.getElementsByTagName("script");
    for (var i = scripts.length - 1; i >= 0; i--) {
      if (scripts[i].src && scripts[i].src.indexOf("/widget.js") !== -1) {
        script = scripts[i];
        break;
      }
    }
  }

  var siteId = (script && script.getAttribute("data-site-id")) || "default";
  var origin = "";
  try {
    origin = script && script.src ? new URL(script.src).origin : window.location.origin;
  } catch (e) {
    origin = window.location.origin;
  }

  var COLORS = {
    indigo: "#4f46e5",
    emerald: "#059669",
    cyan: "#0891b2",
    violet: "#7c3aed",
    rose: "#e11d48",
  };

  var CHAT_ICON =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/></svg>';
  var CLOSE_ICON =
    '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';

  function mount(config) {
    if (!config || config.enabled === false) return;

    var accent = COLORS[config.accentColor] || COLORS.indigo;
    var isOpen = false;

    var root = document.createElement("div");
    root.id = "sitebot-widget-root";
    root.style.cssText =
      "position:fixed;right:20px;bottom:20px;z-index:2147483647;display:flex;flex-direction:column;align-items:flex-end;font-family:system-ui,-apple-system,sans-serif;";

    var frameWrap = document.createElement("div");
    frameWrap.style.cssText =
      "display:none;margin-bottom:12px;width:min(390px,calc(100vw - 32px));height:min(540px,80vh);border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;background:#f3f4f6;box-shadow:0 20px 50px rgba(0,0,0,0.2);";

    var iframe = document.createElement("iframe");
    iframe.src = origin + "/embed/" + encodeURIComponent(config.id || siteId);
    iframe.title = config.botName || "AI Chatbot";
    iframe.style.cssText = "width:100%;height:100%;border:0;display:block;";
    iframe.setAttribute("loading", "lazy");
    frameWrap.appendChild(iframe);

    var btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-label", "Open chat");
    btn.innerHTML = CHAT_ICON;
    btn.style.cssText =
      "width:56px;height:56px;border-radius:9999px;border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;color:#ffffff;background:" +
      accent +
      ";box-shadow:0 12px 28px rgba(0,0,0,0.35);transition:transform 0.15s ease;";

    btn.onmouseenter = function () {
      btn.style.transform = "scale(1.06)";
    };
    btn.onmouseleave = function () {
      btn.style.transform = "scale(1)";
    };

    btn.onclick = function () {
      isOpen = !isOpen;
      frameWrap.style.display = isOpen ? "block" : "none";
      btn.innerHTML = isOpen ? CLOSE_ICON : CHAT_ICON;
      btn.setAttribute("aria-label", isOpen ? "Close chat" : "Open chat");
    };

    root.appendChild(frameWrap);
    root.appendChild(btn);
    document.body.appendChild(root);
  }

  fetch(origin + "/api/websites/" + encodeURIComponent(siteId))
    .then(function (r) {
      return r.ok ? r.json() : null;
    })
    .then(function (data) {
      if (data && data.config) mount(data.config);
    })
    .catch(function () {});
})();
`;

export async function GET() {
  return new Response(WIDGET_JS, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
