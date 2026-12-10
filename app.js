/* =========================================================
   GF-MODE PRO v2.1
   Vanilla JavaScript
   Cloudflare Worker API
   GT token must NEVER be exposed in browser.
========================================================= */

"use strict";

/* ===================== STATE ===================== */

const state = {
  config: null,
  active: null,

  theme: "dark",

  profile: {
    display_name: "",
    username: "",
    phone: ""
  },

  voice: {
    speed: 1,
    pitch: 1,
    volume: 80
  },

  modelOverrides: {},
  initialized: false
};


/* ===================== HELPERS ===================== */

const $ = selector => document.querySelector(selector);

const escapeHTML = value =>
  String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);

function bind(selector, event, callback) {
  const element = $(selector);

  if (element) {
    element.addEventListener(event, callback);
  }

  return element;
}

function getAppConfig() {
  return state.config?.app || {};
}

function getUIConfig() {
  return getAppConfig().ui || {};
}

function getImageConfig() {
  return getAppConfig().image_handling || {};
}

function getAPIConfig() {
  return getAppConfig().api || {};
}

function assetURL(path) {
  if (!path) return "";

  const base =
    getAppConfig().asset_base_url ||
    new URL("./", window.location.href).href;

  try {
    return new URL(path, base).href;
  } catch (error) {
    console.error("Invalid asset URL:", error);
    return "";
  }
}

function showError(message) {
  const grid = $("#characterGrid");

  if (!grid) return;

  grid.innerHTML = "";

  const wrapper = document.createElement("div");
  wrapper.className = "error-message";

  const title = document.createElement("h3");
  title.textContent = "خطا در راه‌اندازی برنامه";

  const description = document.createElement("p");
  description.textContent = message;

  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = "تلاش دوباره";
  retry.addEventListener("click", initializeData);

  wrapper.append(title, description, retry);
  grid.appendChild(wrapper);
}


/* ===================== IMAGE FALLBACKS ===================== */

function avatarFallback(label = "G") {
  return `
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label="تصویر جایگزین"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="avbg" x2="1" y2="1">
          <stop stop-color="#ec82c1"/>
          <stop offset="1" stop-color="#7859d8"/>
        </linearGradient>
      </defs>

      <rect
        width="100"
        height="100"
        rx="24"
        fill="url(#avbg)"
      />

      <circle
        cx="50"
        cy="37"
        r="17"
        fill="#fff"
        opacity=".8"
      />

      <path
        d="M17 94c3-22 15-34 33-34s30 12 33 34"
        fill="#fff"
        opacity=".8"
      />

      <text
        x="50"
        y="52"
        text-anchor="middle"
        font-size="1"
        fill="#fff"
      >${escapeHTML(label)}</text>
    </svg>
  `;
}


function imageFallback(label = "NSFW") {
  return `
    <div
      class="image-fallback"
      role="img"
      aria-label="جایگزین تصویر ${escapeHTML(label)}"
    >
      <svg
        viewBox="0 0 420 235"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="fallbackGlow">
            <stop stop-color="#a855f7" stop-opacity=".55"/>
            <stop offset="1" stop-color="#171323" stop-opacity="0"/>
          </radialGradient>
        </defs>

        <rect
          width="420"
          height="235"
          fill="url(#fallbackGlow)"
        />

        <circle
          cx="210"
          cy="83"
          r="39"
          fill="#d8a2f1"
          opacity=".24"
        />

        <path
          d="M112 235c8-65 42-96 98-96s90 31 98 96"
          fill="#d8a2f1"
          opacity=".2"
        />

        <path
          d="M112 235c8-65 42-96 98-96s90 31 98 96"
          fill="none"
          stroke="#e9b6ed"
          stroke-opacity=".45"
          stroke-width="2"
        />
      </svg>

      <span>${escapeHTML(label)}</span>
    </div>
  `;
}


/* ===================== IMAGE LOADING ===================== */

function setImage(container, path, alt, fallbackLabel) {
  if (!container) return;

  container.innerHTML = "";

  if (!path) {
    container.innerHTML = avatarFallback(fallbackLabel || alt);
    return;
  }

  const img = new Image();

  img.alt = alt || "";

  img.loading =
    getImageConfig().image_loading || "lazy";

  img.referrerPolicy =
    getImageConfig().image_referrer_policy || "no-referrer";

  img.onerror = () => {
    container.innerHTML = avatarFallback(
      fallbackLabel || alt || "G"
    );
  };

  img.src = assetURL(path);

  container.appendChild(img);
}


function setAvatar(container, character) {
  if (!character) return;

  setImage(
    container,
    character.avatar,
    character.name,
    character.name
  );
}


function appendCharacterImage(bubble, character) {
  if (!bubble || !character) return;

  const frame = document.createElement("div");
  frame.className = "bubble-image";

  const img = new Image();

  img.alt = `تصویر ${character.name}`;

  img.loading = "lazy";

  img.referrerPolicy =
    getImageConfig().image_referrer_policy || "no-referrer";

  img.onerror = () => {
    frame.innerHTML = imageFallback(
      getImageConfig().fallback_label || "NSFW"
    );
  };

  if (!character.nsfw_image) {
    frame.innerHTML = imageFallback(
      getImageConfig().fallback_label || "NSFW"
    );
  } else {
    img.src = assetURL(character.nsfw_image);
    frame.appendChild(img);
  }

  bubble.appendChild(frame);

  const messages = $("#messages");

  if (messages) {
    messages.scrollTop = messages.scrollHeight;
  }
}


/* ===================== CONFIGURATION ===================== */

async function loadConfig() {
  const configURL = new URL(
    "./data.json",
    window.location.href
  );

  const response = await fetch(configURL.href, {
    method: "GET",
    cache: "no-store",
    headers: {
      "Accept": "application/json"
    }
  });

  const rawContent = await response.text();

  if (!response.ok) {
    throw new Error(
      `خطای دریافت تنظیمات: HTTP ${response.status}`
    );
  }

  let config;

  try {
    config = JSON.parse(rawContent);
  } catch (error) {
    throw new Error(
      `فایل data.json معتبر نیست: ${error.message}`
    );
  }

  validateConfig(config);

  return config;
}


function validateConfig(config) {
  if (!config || typeof config !== "object") {
    throw new Error("ساختار اصلی data.json معتبر نیست.");
  }

  if (!config.app || typeof config.app !== "object") {
    throw new Error("بخش app در data.json پیدا نشد.");
  }

  if (!Array.isArray(config.characters)) {
    throw new Error("آرایه characters در تنظیمات وجود ندارد.");
  }

  if (config.characters.length === 0) {
    throw new Error("هیچ شخصیتی در data.json تعریف نشده است.");
  }

  if (!config.app.api?.endpoint) {
    throw new Error("آدرس API در تنظیمات تعریف نشده است.");
  }

  if (!config.app.asset_base_url) {
    throw new Error("آدرس asset_base_url تعریف نشده است.");
  }

  config.app.ui ||= {};

  config.app.image_handling ||= {
    node_trigger: "/node",
    node_metadata_type: "node",
    fallback: "inline_svg",
    fallback_label: "NSFW",
    allow_external_images: true,
    image_loading: "lazy",
    image_referrer_policy: "no-referrer"
  };

  config.app.api.timeout_ms ||= 45000;

  config.models ||= {};

  config.models.text ||= [];

  config.models.image ||= [];

  config.characters.forEach(character => {
    if (!character.id || !character.name) {
      throw new Error(
        "یکی از شخصیت‌ها فاقد id یا name است."
      );
    }

    if (!character.model) {
      character.model = config.models.text[0] || "";
    }

    if (!character.image_model) {
      character.image_model = config.models.image[0] || "";
    }

    character.system_prompt ||= "";
    character.description ||= "";
    character.avatar ||= "";
    character.nsfw_image ||= "";
  });
}


/* ===================== VIEW MANAGEMENT ===================== */

function showView(name) {
  const views = [
    "homeView",
    "chatView",
    "settingsView"
  ];

  views.forEach(id => {
    const element = $("#" + id);

    if (element) {
      element.classList.toggle(
        "hidden",
        id !== name
      );
    }
  });

  const title = $("#topTitle");

  if (title) {
    title.textContent =
      name === "homeView"
        ? "شخصیت‌ها"
        : name === "chatView"
          ? "گفت‌وگو"
          : "تنظیمات";
  }

  $("#navHome")?.classList.toggle(
    "active",
    name === "homeView"
  );

  $("#navSettings")?.classList.toggle(
    "active",
    name === "settingsView"
  );

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}


/* ===================== CHARACTER RENDERING ===================== */

function renderCharacters() {
  const grid = $("#characterGrid");

  if (!grid || !state.config) return;

  grid.innerHTML = "";

  state.config.characters.forEach((character, index) => {
    const card = document.createElement("button");

    card.type = "button";

    card.className = "character-card";

    card.style.animationDelay =
      `${index * 90}ms`;

    card.innerHTML = `
      <div class="character-top">
        <div class="character-avatar"></div>

        <div>
          <div class="character-name">
            ${escapeHTML(character.name)}
          </div>

          <p class="character-desc">
            ${escapeHTML(character.description)}
          </p>
        </div>
      </div>

      <div class="character-bottom">
        <span>ورود به گفت‌وگو</span>
        <span class="card-arrow">←</span>
      </div>
    `;

    setAvatar(
      card.querySelector(".character-avatar"),
      character
    );

    card.addEventListener("click", () => {
      openChat(character.id);
    });

    grid.appendChild(card);
  });
}


/* ===================== CHAT MANAGEMENT ===================== */

function openChat(id) {
  if (!state.config) return;

  state.active = state.config.characters.find(
    character => character.id === id
  );

  if (!state.active) return;

  setAvatar($("#chatAvatar"), state.active);

  setAvatar($("#asideAvatar"), state.active);

  const chatName = $("#chatName");
  const asideName = $("#asideName");
  const asideDescription = $("#asideDescription");

  if (chatName) {
    chatName.textContent = state.active.name;
  }

  if (asideName) {
    asideName.textContent = state.active.name;
  }

  if (asideDescription) {
    asideDescription.textContent =
      state.active.description;
  }

  const messages = $("#messages");

  if (messages) {
    messages.innerHTML = `
      <div class="welcome-state">
        <div class="welcome-icon">✦</div>

        <b>
          ${escapeHTML(
            getUIConfig().empty_chat_title ||
            "شروع یک گفت‌وگوی تازه"
          )}
        </b>

        <p>
          ${escapeHTML(
            getUIConfig().empty_chat_subtitle ||
            "پیامت را بنویس؛ من اینجا هستم."
          )}
        </p>
      </div>
    `;
  }

  showView("chatView");

  $("#messageInput")?.focus();
}


function addBubble(text, role = "character", extraClass = "") {
  const root = $("#messages");

  if (!root) return null;

  root.querySelector(".welcome-state")?.remove();

  const bubble = document.createElement("div");

  bubble.className =
    `bubble ${role} ${extraClass}`.trim();

  bubble.textContent = String(text ?? "");

  root.appendChild(bubble);

  root.scrollTop = root.scrollHeight;

  return bubble;
}


/* ===================== NODE IMAGE COMMAND ===================== */

function isNodeMessage(message, metadata = {}) {
  const imageConfig = getImageConfig();

  const nodeType =
    imageConfig.node_metadata_type || "node";

  const trigger =
    imageConfig.node_trigger || "/node";

  if (metadata?.type === nodeType) {
    return true;
  }

  const escapedTrigger = trigger.replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );

  const pattern = new RegExp(
    `^${escapedTrigger}(?:\\s|$)`,
    "i"
  );

  return pattern.test(message.trim());
}


/* ===================== CHAT REQUEST ===================== */

async function requestChat(message, character) {
  if (!state.config || !character) {
    throw new Error("شخصیت یا تنظیمات بارگذاری نشده است.");
  }

  const apiConfig = getAPIConfig();

  const endpoint = apiConfig.endpoint;

  if (!endpoint) {
    throw new Error("آدرس Worker تنظیم نشده است.");
  }

  if (endpoint.includes("YOUR-WORKER-NAME")) {
    throw new Error("آدرس Worker هنوز تنظیم نشده است.");
  }

  const controller = new AbortController();

  const timeoutDuration =
    Number(apiConfig.timeout_ms) || 45000;

  const timeout = setTimeout(() => {
    controller.abort();
  }, timeoutDuration);

  try {
    const selectedModel =
      state.modelOverrides[character.id]?.text ||
      character.model;

    const response = await fetch(endpoint, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },

      body: JSON.stringify({
        message: message,

        character_id: character.id,

        model: selectedModel,

        system_prompt: character.system_prompt,

        profile: {
          display_name:
            state.profile.display_name || undefined
        }
      }),

      signal: controller.signal
    });

    const responseText = await response.text();

    let payload = {};

    try {
      payload = responseText
        ? JSON.parse(responseText)
        : {};
    } catch {
      throw new Error(
        "پاسخ سرور JSON معتبر نیست."
      );
    }

    if (!response.ok) {
      throw new Error(
        payload.error ||
        payload.message ||
        `خطای سرور: HTTP ${response.status}`
      );
    }

    const answer =
      payload.reply ||
      payload.message ||
      payload.choices?.[0]?.message?.content;

    if (typeof answer !== "string" || !answer.trim()) {
      throw new Error(
        "سرور پاسخ متنی معتبری برنگرداند."
      );
    }

    return answer;

  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error(
        "زمان انتظار برای پاسخ سرور به پایان رسید."
      );
    }

    throw error;

  } finally {
    clearTimeout(timeout);
  }
}


/* ===================== SEND MESSAGE ===================== */

async function sendMessage(raw, metadata = {}) {
  const message = String(raw ?? "").trim();

  if (!message || !state.active) return;

  addBubble(message, "user");

  const input = $("#messageInput");

  if (input) {
    input.value = "";
  }

  if (isNodeMessage(message, metadata)) {
    const bubble = addBubble(
      getUIConfig().image_loading ||
      "در حال بارگذاری تصویر...",
      "character"
    );

    appendCharacterImage(
      bubble,
      state.active
    );

    return;
  }

  const pending = addBubble(
    "در حال دریافت پاسخ...",
    "character",
    "pending"
  );

  if (!pending) return;

  try {
    const answer = await requestChat(
      message,
      state.active
    );

    pending.classList.remove("pending");

    pending.textContent = answer;

  } catch (error) {
    console.error("Chat request error:", error);

    pending.classList.remove("pending");

    pending.classList.add("error");

    pending.textContent =
      getUIConfig().network_error ||
      "ارتباط برقرار نشد. اتصال سرور را بررسی کن و دوباره تلاش کن.";
  }
}


/* ===================== MODEL SETTINGS ===================== */

function getModelId(model) {
  if (typeof model === "string") {
    return model;
  }

  return model?.id || "";
}


function getModelName(model) {
  if (typeof model === "string") {
    return model;
  }

  return model?.name || model?.id || "";
}


function addModelOptions(select, models) {
  if (!select) return;

  select.innerHTML = "";

  models.forEach(model => {
    const id = getModelId(model);

    if (!id) return;

    const option = new Option(
      getModelName(model),
      id
    );

    select.add(option);
  });
}


function ensureOption(select, value) {
  if (!select || !value) return;

  const exists = Array.from(select.options).some(
    option => option.value === value
  );

  if (!exists) {
    select.add(new Option(value, value));
  }

  select.value = value;
}


function renderModelSettings() {
  const root = $("#modelSettings");

  if (!root || !state.config) return;

  root.innerHTML = "";

  const textModels = state.config.models.text || [];

  const imageModels = state.config.models.image || [];

  state.config.characters.forEach(character => {
    const item = document.createElement("div");

    item.className = "model-item";

    item.innerHTML = `
      <b>${escapeHTML(character.name)}</b>

      <label>
        مدل متنی

        <select data-text-model="${escapeHTML(character.id)}"></select>
      </label>

      <label>
        مدل تصویری

        <select data-image-model="${escapeHTML(character.id)}"></select>
      </label>
    `;

    const textSelect = item.querySelector(
      "[data-text-model]"
    );

    const imageSelect = item.querySelector(
      "[data-image-model]"
    );

    addModelOptions(textSelect, textModels);

    addModelOptions(imageSelect, imageModels);

    const selectedText =
      state.modelOverrides[character.id]?.text ||
      character.model;

    const selectedImage =
      state.modelOverrides[character.id]?.image ||
      character.image_model;

    ensureOption(textSelect, selectedText);

    ensureOption(imageSelect, selectedImage);

    root.appendChild(item);
  });
}


/* ===================== RANGE CONTROLS ===================== */

function updateRange(id, outputId, suffix = "") {
  const input = $("#" + id);

  const output = $("#" + outputId);

  if (!input || !output) return;

  const format = value =>
    Number(value).toLocaleString("fa-IR", {
      maximumFractionDigits: 1
    }) + suffix;

  const update = () => {
    output.textContent = format(input.value);
  };

  input.addEventListener("input", update);

  update();
}


/* ===================== SETTINGS ===================== */

function openSettings() {
  if (!state.config) return;

  const profileName = $("#profileName");
  const profileUsername = $("#profileUsername");
  const profilePhone = $("#profilePhone");

  if (profileName) {
    profileName.value = state.profile.display_name;
  }

  if (profileUsername) {
    profileUsername.value = state.profile.username;
  }

  if (profilePhone) {
    profilePhone.value = state.profile.phone;
  }

  const speed = $("#voiceSpeed");
  const pitch = $("#voicePitch");
  const volume = $("#voiceVolume");

  if (speed) speed.value = state.voice.speed;

  if (pitch) pitch.value = state.voice.pitch;

  if (volume) volume.value = state.voice.volume;

  const themeToggle = $("#themeToggle");

  if (themeToggle) {
    themeToggle.checked = state.theme === "light";
  }

  renderModelSettings();

  showView("settingsView");
}


function saveSettings() {
  if (!state.config) return;

  state.profile = {
    display_name:
      $("#profileName")?.value.trim() || "",

    username:
      $("#profileUsername")?.value.trim() || "",

    phone:
      $("#profilePhone")?.value.trim() || ""
  };

  state.voice = {
    speed: Number($("#voiceSpeed")?.value || 1),

    pitch: Number($("#voicePitch")?.value || 1),

    volume: Number($("#voiceVolume")?.value || 80)
  };

  state.theme =
    $("#themeToggle")?.checked
      ? "light"
      : "dark";

  applyTheme();

  state.config.characters.forEach(character => {
    const textSelect = Array.from(
      document.querySelectorAll("[data-text-model]")
    ).find(element =>
      element.dataset.textModel === character.id
    );

    const imageSelect = Array.from(
      document.querySelectorAll("[data-image-model]")
    ).find(element =>
      element.dataset.imageModel === character.id
    );

    state.modelOverrides[character.id] = {
      text:
        textSelect?.value || character.model,

      image:
        imageSelect?.value || character.image_model
    };
  });

  /*
    برای ذخیره دائمی تنظیمات باید سرویس حساب کاربری
    به برنامه متصل شود.

    هیچ توکن GT در مرورگر ذخیره نمی‌شود.
  */

  showView(
    state.active ? "chatView" : "homeView"
  );
}


/* ===================== THEME ===================== */

function applyTheme() {
  document.body.classList.toggle(
    "light",
    state.theme === "light"
  );
}


/* ===================== AVATAR PRELOADING ===================== */

async function preloadAvatars() {
  if (!state.config) return;

  const tasks = state.config.characters.map(character => {
    return new Promise(resolve => {
      if (!character.avatar) {
        resolve();
        return;
      }

      const img = new Image();

      let completed = false;

      const finish = () => {
        if (completed) return;

        completed = true;

        resolve();
      };

      img.onload = finish;

      img.onerror = finish;

      img.src = assetURL(character.avatar);

      setTimeout(finish, 5000);
    });
  });

  await Promise.all(tasks);
}


/* ===================== EVENT LISTENERS ===================== */

function setupEvents() {
  bind("#chatForm", "submit", event => {
    event.preventDefault();

    sendMessage(
      $("#messageInput")?.value || ""
    );
  });

  bind("#navHome", "click", () => {
    showView("homeView");
  });

  bind("#homeLink", "click", event => {
    event.preventDefault();

    showView("homeView");
  });

  bind("#backHome", "click", () => {
    showView("homeView");
  });

  bind("#navSettings", "click", openSettings);

  bind("#settingsQuick", "click", openSettings);

  bind("#themeQuick", "click", () => {
    state.theme =
      state.theme === "dark"
        ? "light"
        : "dark";

    const toggle = $("#themeToggle");

    if (toggle) {
      toggle.checked = state.theme === "light";
    }

    applyTheme();
  });

  bind("#themeToggle", "change", event => {
    state.theme =
      event.target.checked
        ? "light"
        : "dark";

    applyTheme();
  });

  bind("#saveSettings", "click", saveSettings);

  updateRange(
    "voiceSpeed",
    "speedValue"
  );

  updateRange(
    "voicePitch",
    "pitchValue"
  );

  updateRange(
    "voiceVolume",
    "volumeValue",
    "٪"
  );
}


/* ===================== INITIALIZATION ===================== */

async function initializeData() {
  const grid = $("#characterGrid");

  if (grid) {
    grid.innerHTML = `
      <p class="loading-message">
        در حال بارگذاری شخصیت‌ها...
      </p>
    `;
  }

  try {
    state.config = await loadConfig();

    renderCharacters();

    applyTheme();

    // بارگذاری آواتارها در پس‌زمینه
    preloadAvatars().catch(error => {
      console.warn("Avatar preload warning:", error);
    });

    console.info(
      "Gf-Mode Pro configuration loaded successfully."
    );

  } catch (error) {
    console.error(
      "Gf-Mode initialization error:",
      error
    );

    showError(error.message || "خطای ناشناخته در بارگذاری تنظیمات.");
  }
}


async function init() {
  if (state.initialized) return;

  state.initialized = true;

  setupEvents();

  await initializeData();

  $("#boot")?.classList.add("done");

  $("#app")?.classList.remove("is-hidden");
}


/* ===================== START ===================== */

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    init,
    { once: true }
  );
} else {
  init();
}
