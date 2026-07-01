window.NCS_CONFIG = (function() {
  var host = window.location.hostname;
  var ip = host && host !== "localhost" && host !== "127.0.0.1"
    ? host
    : "127.0.0.1";
  return {
    VITE_API_URL: "http://" + ip + ":3000",
    VITE_WS_URL: "ws://" + ip + ":3000"
  };
})();
