/* Solomud Radio — accessible feature placement and small UI repairs */
(() => {
  "use strict";
  const translations = {
    ru: {
      title: "Создано для дороги", body: "Полноценный Android Auto · управление с экрана автомобиля · Bluetooth",
      version: "Android APK · версия 1.2.0 · около 3,6 МБ",
      help: "Как установить APK", steps: ["Скачайте APK-файл на телефон.", "Если Android попросит, разрешите браузеру устанавливать неизвестные приложения.", "Откройте скачанный файл и подтвердите установку."],
      note: "После установки подключите телефон к совместимой системе Android Auto. Bluetooth также поддерживается.",
      pwa: "Установить веб-приложение"
    },
    en: {
      title: "Made for the road", body: "Android Auto support · controls on your car display · Bluetooth",
      version: "Android APK · version 1.2.0 · approx. 3.6 MB",
      help: "How to install the APK", steps: ["Download the APK file to your phone.", "If Android asks, allow your browser to install unknown apps.", "Open the downloaded file and confirm installation."],
      note: "After installation, connect your phone to a compatible Android Auto system. Bluetooth is also supported.",
      pwa: "Install the web app"
    },
    ro: {
      title: "Creat pentru drum", body: "Compatibilitate Android Auto · control de pe ecranul mașinii · Bluetooth",
      version: "Android APK · versiunea 1.2.0 · aproximativ 3,6 MB",
      help: "Cum instalezi fișierul APK", steps: ["Descarcă fișierul APK pe telefon.", "Dacă Android solicită, permite browserului instalarea aplicațiilor necunoscute.", "Deschide fișierul descărcat și confirmă instalarea."],
      note: "După instalare, conectează telefonul la un sistem compatibil Android Auto. Este acceptat și Bluetooth.",
      pwa: "Instalează aplicația web"
    }
  };
  const getLang = () => {
    const value = (document.documentElement.lang || "ru").slice(0,2).toLowerCase();
    return translations[value] ? value : "ru";
  };
  const build = () => {
    if (document.getElementById("solomud-quality-actions")) return;
    const hero = document.querySelector(".hero");
    const copy = hero && hero.querySelector(".hero-copy");
    const download = document.getElementById("androidDownload");
    if (!hero || !copy || !download) return;

    const actions = document.createElement("section");
    actions.className = "hero-actions";
    actions.id = "solomud-quality-actions";
    actions.setAttribute("aria-label", "Android Auto and installation");

    const downloadWrap = document.createElement("div");
    downloadWrap.className = "hero-download-wrap";
    download.setAttribute("aria-label", "Download Solomud Radio for Android and Android Auto");
    downloadWrap.append(download);

    const meta = document.createElement("div");
    meta.className = "download-meta";
    meta.id = "solomud-download-meta";
    downloadWrap.append(meta);

    const benefit = document.createElement("div");
    benefit.className = "auto-benefit";
    benefit.innerHTML = '<strong id="solomud-auto-title"></strong><p id="solomud-auto-copy"></p>';

    const help = document.createElement("details");
    help.className = "install-help";
    help.innerHTML = '<summary id="solomud-install-help"></summary><ol id="solomud-install-steps"></ol><p id="solomud-install-note"></p>';

    const install = document.getElementById("installApp");
    if (install) {
      install.classList.add("install-app");
      install.setAttribute("type", "button");
      install.id = "installApp";
      help.append(install);
    }
    actions.append(downloadWrap, benefit, help);
    copy.append(actions);

    const clock = document.querySelector(".world-clock");
    const footer = document.querySelector("footer");
    if (clock && footer) footer.prepend(clock);

    const update = () => {
      const t = translations[getLang()];
      document.getElementById("solomud-auto-title").textContent = "🚘 " + t.title;
      document.getElementById("solomud-auto-copy").textContent = t.body;
      meta.textContent = t.version;
      document.getElementById("solomud-install-help").textContent = t.help;
      const list = document.getElementById("solomud-install-steps");
      list.replaceChildren(...t.steps.map(line => { const li = document.createElement("li"); li.textContent = line; return li; }));
      document.getElementById("solomud-install-note").textContent = t.note;
      if (install) {
        const label = document.getElementById("installAppLabel");
        if (label) label.textContent = t.pwa;
      }
    };
    update();
    document.querySelectorAll("[data-lang]").forEach(button => button.addEventListener("click", () => requestAnimationFrame(update)));
    new MutationObserver(update).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  };

  const repairEmptyImages = () => {
    document.querySelectorAll('img[src=""]').forEach(img => {
      img.removeAttribute("src");
      img.classList.add("image-source-missing");
      img.setAttribute("aria-hidden", "true");
    });
  };
  const start = () => { build(); repairEmptyImages(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
  new MutationObserver(repairEmptyImages).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });
})();