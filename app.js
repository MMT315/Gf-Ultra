/* Gf-Mode Pro v2 — Vanilla JS. کلید GT فقط در Cloudflare Worker نگهداری می‌شود. */
const state = {
  config: null, active: null, theme: "dark",
  profile: { display_name: "", username: "", phone: "" },
  voice: { speed: 1, pitch: 1, volume: 80 },
  modelOverrides: {}
};
const $ = s => document.querySelector(s);
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const assetURL = path => new URL(path, state.config.app.asset_base_url).href;

function avatarFallback(label = "G") {
  return `<svg viewBox="0 0 100 100" role="img" aria-label="تصویر جایگزین"><defs><linearGradient id="avbg" x2="1" y2="1"><stop stop-color="#ec82c1"/><stop offset="1" stop-color="#7859d8"/></linearGradient></defs><rect width="100" height="100" rx="24" fill="url(#avbg)"/><circle cx="50" cy="37" r="17" fill="#fff" opacity=".8"/><path d="M17 94c3-22 15-34 33-34s30 12 33 34" fill="#fff" opacity=".8"/><text x="50" y="52" text-anchor="middle" font-size="1" fill="#fff">${escapeHTML(label)}</text></svg>`;
}
function imageFallback(label = "NSFW") {
  return `<div class="image-fallback" role="img" aria-label="جایگزین تصویر ${escapeHTML(label)}">
    <svg viewBox="0 0 420 235" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><radialGradient id="fallbackGlow"><stop stop-color="#a855f7" stop-opacity=".55"/><stop offset="1" stop-color="#171323" stop-opacity="0"/></radialGradient></defs>
      <rect width="420" height="235" fill="url(#fallbackGlow)"/>
      <circle cx="210" cy="83" r="39" fill="#d8a2f1" opacity=".24"/>
      <path d="M112 235c8-65 42-96 98-96s90 31 98 96" fill="#d8a2f1" opacity=".2"/>
      <path d="M112 235c8-65 42-96 98-96s90 31 98 96" fill="none" stroke="#e9b6ed" stroke-opacity=".45" stroke-width="2"/>
    </svg><span>${escapeHTML(label)}</span></div>`;
}
function setImage(container, path, alt, fallbackLabel) {
  container.innerHTML = "";
  const img = new Image();
  img.alt = alt;
  img.loading = state.config.app.image_handling?.image_loading || "lazy";
  img.referrerPolicy = state.config.app.image_handling?.image_referrer_policy || "no-referrer";
  img.src = assetURL(path);
  img.onerror = () => { container.innerHTML = avatarFallback(alt); };
  container.appendChild(img);
}
function setAvatar(container, character) { setImage(container, character.avatar, character.name, character.name); }

function showView(name) {
  ["homeView", "chatView", "settingsView"].forEach(id => $("#" + id).classList.toggle("hidden", id !== name));
  $("#topTitle").textContent = name === "homeView" ? "شخصیت‌ها" : name === "chatView" ? "گفت‌وگو" : "تنظیمات";
  $("#navHome").classList.toggle("active", name === "homeView");
  $("#navSettings").classList.toggle("active", name === "settingsView");
  window.scrollTo({top:0,behavior:"smooth"});
}
function renderCharacters() {
  const grid = $("#characterGrid"); grid.innerHTML = "";
  state.config.characters.forEach((character, index) => {
    const card = document.createElement("button");
    card.type = "button"; card.className = "character-card"; card.style.animationDelay = `${index * 90}ms`;
    card.innerHTML = `<div class="character-top"><div class="character-avatar"></div><div><div class="character-name">${escapeHTML(character.name)}</div><p class="character-desc">${escapeHTML(character.description)}</p></div></div><div class="character-bottom"><span>ورود به گفت‌وگو</span><span class="card-arrow">←</span></div>`;
    setAvatar(card.querySelector(".character-avatar"), character);
    card.addEventListener("click", () => openChat(character.id));
    grid.appendChild(card);
  });
}
function openChat(id) {
  state.active = state.config.characters.find(c => c.id === id);
  if (!state.active) return;
  setAvatar($("#chatAvatar"), state.active);
  setAvatar($("#asideAvatar"), state.active);
  $("#chatName").textContent = state.active.name;
  $("#asideName").textContent = state.active.name;
  $("#asideDescription").textContent = state.active.description;
  $("#messages").innerHTML = `<div class="welcome-state"><div class="welcome-icon">✦</div><b>${escapeHTML(state.config.ui.empty_chat_title)}</b><p>${escapeHTML(state.config.ui.empty_chat_subtitle)}</p></div>`;
  showView("chatView"); $("#messageInput").focus();
}
function addBubble(text, role = "character", extraClass = "") {
  const root = $("#messages"); root.querySelector(".welcome-state")?.remove();
  const bubble = document.createElement("div");
  bubble.className = `bubble ${role} ${extraClass}`.trim(); bubble.textContent = text;
  root.appendChild(bubble); root.scrollTop = root.scrollHeight; return bubble;
}
function appendCharacterImage(bubble, character) {
  const frame = document.createElement("div"); frame.className = "bubble-image";
  const img = new Image(); img.alt = `تصویر ${character.name}`; img.loading = "lazy";
  img.referrerPolicy = state.config.app.image_handling?.image_referrer_policy || "no-referrer";
  img.onerror = () => { frame.innerHTML = imageFallback(state.config.app.image_handling?.fallback_label || "NSFW"); };
  img.src = assetURL(character.nsfw_image); frame.appendChild(img); bubble.appendChild(frame);
  $("#messages").scrollTop = $("#messages").scrollHeight;
}
function isNodeMessage(message, metadata) {
  return metadata?.type === state.config.app.image_handling.node_metadata_type ||
    new RegExp(`^${state.config.app.image_handling.node_trigger.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s|$)`, "i").test(message.trim());
}
async function sendMessage(raw, metadata = {}) {
  const message = raw.trim(); if (!message || !state.active) return;
  addBubble(message, "user"); $("#messageInput").value = "";
  if (isNodeMessage(message, metadata)) {
    const bubble = addBubble(state.config.app.ui.image_loading, "character");
    appendCharacterImage(bubble, state.active);
    return;
  }
  const pending = addBubble("در حال دریافت پاسخ...", "character", "pending");
  try {
    const answer = await requestChat(message, state.active);
    pending.classList.remove("pending"); pending.textContent = answer;
  } catch (error) {
    console.error(error); pending.classList.remove("pending");
    pending.textContent = state.config.app.ui.network_error;
  }
}
async function requestChat(message, character) {
  const endpoint = state.config.app.api.endpoint;
  if (!endpoint || endpoint.includes("YOUR-WORKER-NAME")) throw new Error("Worker endpoint is not configured");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), state.config.app.api.timeout_ms || 45000);
  try {
    const model = state.modelOverrides[character.id]?.text || character.model;
    const response = await fetch(endpoint, {
      method: "POST", headers: {"Content-Type":"application/json"},
      body: JSON.stringify({
        message, character_id: character.id, model,
        system_prompt: character.system_prompt,
        profile: { display_name: state.profile.display_name || undefined }
      }),
      signal: controller.signal
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || `HTTP ${response.status}`);
    return payload.reply || payload.choices?.[0]?.message?.content || "پاسخی از سرویس دریافت نشد.";
  } finally { clearTimeout(timeout); }
}
function renderModelSettings() {
  const root = $("#modelSettings"); root.innerHTML = "";
  state.config.characters.forEach(character => {
    const item = document.createElement("div"); item.className = "model-item";
    item.innerHTML = `<b>${escapeHTML(character.name)}</b><label>مدل متنی<select data-text-model="${character.id}"></select></label><label>مدل تصویری<select data-image-model="${character.id}"></select></label>`;
    const textSelect = item.querySelector(`[data-text-model="${character.id}"]`);
    const imageSelect = item.querySelector(`[data-image-model="${character.id}"]`);
    state.config.models.text.forEach(m => textSelect.add(new Option(m,m)));
    state.config.models.image.forEach(m => imageSelect.add(new Option(m,m)));
    textSelect.value = state.modelOverrides[character.id]?.text || character.model;
    imageSelect.value = state.modelOverrides[character.id]?.image || character.image_model;
    root.appendChild(item);
  });
}
function updateRange(id, outputId, suffix = "") {
  const input = $("#" + id), output = $("#" + outputId);
  const fmt = v => Number(v).toLocaleString("fa-IR", {maximumFractionDigits:1}) + suffix;
  const update = () => output.textContent = fmt(input.value);
  input.addEventListener("input", update); update();
}
function openSettings() {
  $("#profileName").value = state.profile.display_name;
  $("#profileUsername").value = state.profile.username;
  $("#profilePhone").value = state.profile.phone;
  $("#voiceSpeed").value = state.voice.speed; $("#voicePitch").value = state.voice.pitch; $("#voiceVolume").value = state.voice.volume;
  $("#themeToggle").checked = state.theme === "light";
  renderModelSettings(); showView("settingsView");
}
function saveSettings() {
  state.profile = {display_name:$("#profileName").value.trim(),username:$("#profileUsername").value.trim(),phone:$("#profilePhone").value.trim()};
  state.voice = {speed:Number($("#voiceSpeed").value),pitch:Number($("#voicePitch").value),volume:Number($("#voiceVolume").value)};
  state.theme = $("#themeToggle").checked ? "light" : "dark";
  document.body.classList.toggle("light", state.theme === "light");
  state.config.characters.forEach(c => state.modelOverrides[c.id] = {
    text: $(`[data-text-model="${c.id}"]`).value,
    image: $(`[data-image-model="${c.id}"]`).value
  });
  // برای ذخیره دائمی، state را به سرویس حساب کاربری متصل کنید؛ GT هرگز در مرورگر ذخیره نمی‌شود.
  showView(state.active ? "chatView" : "homeView");
}
function applyTheme() { document.body.classList.toggle("light", state.theme === "light"); }
async function loadConfig() {
  const response = await fetch("./data.json", {cache:"no-store"});
  if (!response.ok) throw new Error("data.json load failed");
  return response.json();
}
async function preloadAvatars() {
  await Promise.all(state.config.characters.map(c => new Promise(resolve => {
    const img = new Image(); img.onload = img.onerror = resolve; img.src = assetURL(c.avatar);
    setTimeout(resolve, 5000);
  })));
}
async function init() {
  try {
    state.config = await loadConfig();
    renderCharacters();
    await preloadAvatars();
  } catch (error) {
    console.error(error);
    $("#characterGrid").innerHTML = `<p>بارگذاری تنظیمات ناموفق بود. فایل data.json و آدرس انتشار را بررسی کن.</p>`;
  }
  $("#chatForm").addEventListener("submit", e => { e.preventDefault(); sendMessage($("#messageInput").value); });
  $("#navHome").addEventListener("click", () => showView("homeView"));
  $("#homeLink").addEventListener("click", e => { e.preventDefault(); showView("homeView"); });
  $("#backHome").addEventListener("click", () => showView("homeView"));
  $("#navSettings").addEventListener("click", openSettings);
  $("#settingsQuick").addEventListener("click", openSettings);
  $("#themeQuick").addEventListener("click", () => { state.theme = state.theme === "dark" ? "light" : "dark"; $("#themeToggle").checked = state.theme === "light"; applyTheme(); });
  $("#themeToggle").addEventListener("change", e => { state.theme = e.target.checked ? "light" : "dark"; applyTheme(); });
  $("#saveSettings").addEventListener("click", saveSettings);
  updateRange("voiceSpeed","speedValue"); updateRange("voicePitch","pitchValue"); updateRange("voiceVolume","volumeValue","٪");
  $("#boot").classList.add("done"); $("#app").classList.remove("is-hidden");
}
document.addEventListener("DOMContentLoaded", init);
