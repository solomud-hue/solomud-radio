/* Solomud Radio — translations for the statically-rendered quality refresh */
(() => {
  "use strict";
  const translations = {
    ru: {
      title: "Создано для дороги",
      body: "Полноценный Android Auto · управление с экрана автомобиля · Bluetooth",
      version: "APK-файл · Android Auto",
      help: "Как установить APK",
      steps: ["Скачайте APK-файл на телефон.", "Если Android попросит, разрешите браузеру устанавливать неизвестные приложения.", "Откройте скачанный файл и подтвердите установку."],
      note: "После установки подключите телефон к совместимой системе Android Auto. Bluetooth также поддерживается.",
      pwa: "Установить веб-приложение"
    },
    en: {
      title: "Made for the road",
      body: "Android Auto support · controls on your car display · Bluetooth",
      version: "APK · Android Auto",
      help: "How to install the APK",
      steps: ["Download the APK file to your phone.", "If Android asks, allow your browser to install unknown apps.", "Open the downloaded file and confirm installation."],
      note: "After installation, connect your phone to a compatible Android Auto system. Bluetooth is also supported.",
      pwa: "Install the web app"
    },
    ro: {
      title: "Creat pentru drum",
      body: "Compatibilitate Android Auto · control de pe ecranul mașinii · Bluetooth",
      version: "APK · Android Auto",
      help: "Cum instalezi fișierul APK",
      steps: ["Descarcă fișierul APK pe telefon.", "Dacă Android solicită, permite browserului instalarea aplicațiilor necunoscute.", "Deschide fișierul descărcat și confirmă instalarea."],
      note: "După instalare, conectează telefonul la un sistem compatibil Android Auto. Este acceptat și Bluetooth.",
      pwa: "Instalează aplicația web"
    }
  };
  const getLang = () => {
    const value = (document.documentElement.lang || "ru").slice(0, 2).toLowerCase();
    return translations[value] ? value : "ru";
  };
  const update = () => {
    const t = translations[getLang()];
    const setText = (id, value) => {
      const node = document.getElementById(id);
      if (node) node.textContent = value;
    };
    setText("solomud-auto-title", "🚘 " + t.title);
    setText("solomud-auto-copy", t.body);
    setText("solomud-download-meta", t.version);
    setText("downloadAndroidLabel", getLang() === "ru" ? "Скачать приложение для Android" : getLang() === "en" ? "Download the Android app" : "Descarcă aplicația pentru Android");
    setText("solomud-install-help", t.help);
    setText("solomud-install-note", t.note);
    setText("installAppLabel", t.pwa);
    const list = document.getElementById("solomud-install-steps");
    if (list) list.replaceChildren(...t.steps.map(line => {
      const item = document.createElement("li");
      item.textContent = line;
      return item;
    }));
  };
  const repairEmptyImages = () => {
    document.querySelectorAll('img[src=""]').forEach(img => {
      img.removeAttribute("src");
      img.hidden = true;
      img.setAttribute("aria-hidden", "true");
    });
  };
  const start = () => {
    update();
    repairEmptyImages();
    document.querySelectorAll("[data-lang]").forEach(button => {
      button.addEventListener("click", () => requestAnimationFrame(update));
    });
    new MutationObserver(update).observe(document.documentElement, {
      attributes: true, attributeFilter: ["lang"]
    });
    new MutationObserver(repairEmptyImages).observe(document.documentElement, {
      subtree: true, childList: true, attributes: true, attributeFilter: ["src"]
    });
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();