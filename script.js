(() => {
  // ===== CONFIG (easy to change) =====
  const AI_NAME = "Ebenz AI";
  const AI_IMAGE = "https://res.cloudinary.com/dqqyvozdw/image/upload/v1794829406/lxzzqilpwcoxyhpl940a.jpg";
  const STORAGE_KEY = "ebenz_ai_chats_v1";

  // ===== Elements =====
  const $ = (id) => document.getElementById(id);
  const messagesEl = $("messages");
  const welcomeEl = $("welcome");
  const scrollEl = $("scroll");
  const inputEl = $("input");
  const sendBtn = $("send");
  const listEl = $("chatList");
  const sidebar = $("sidebar");
  const overlay = $("overlay");

  // ===== State =====
  let chats = loadChats();
  let currentId = null;
  let loading = false;

  // ===== Helpers =====
  function loadChats() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return Array.isArray(data) ? data : [];
    } catch (e) { return []; }
  }
  function saveChats() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(chats)); } catch (e) {}
  }
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const fmtTime = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const getChat = () => chats.find((c) => c.id === currentId);

  // ===== Avatars with fallback =====
  function wireAvatar(avatarEl) {
    const img = avatarEl.querySelector("img");
    const letter = avatarEl.querySelector(".letter");
    if (letter) letter.textContent = AI_NAME.charAt(0).toUpperCase();
    if (!img) return;
    const fail = () => avatarEl.classList.add("fallback");
    img.addEventListener("error", fail);
    img.src = AI_IMAGE;
    setTimeout(() => { if (img.complete && img.naturalWidth === 0) fail(); }, 4000);
  }
  function makeAvatar(size) {
    const d = document.createElement("div");
    d.className = "avatar " + size;
    d.innerHTML = '<img alt="' + esc(AI_NAME) + '" /><span class="letter"></span>';
    wireAvatar(d);
    return d;
  }
  document.querySelectorAll(".avatar").forEach(wireAvatar);

  // ===== Formatting (safe) =====
  function inline(s) {
    const codes = [];
    s = s.replace(/`([^`\n]+)`/g, (m, c) => { codes.push(c); return "@@C" + (codes.length - 1) + "@@"; });
    s = esc(s).replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
    return s.replace(/@@C(\d+)@@/g, (m, i) => "<code>" + esc(codes[i]) + "</code>");
  }
  function codeBlock(lang, code) {
    return '<div class="code"><div class="code-head"><span>' + esc(lang || "code") +
      '</span><button class="copy-code" type="button"><i class="fa-regular fa-copy"></i> Copy code</button></div>' +
      "<pre><code>" + esc(code) + "</code></pre></div>";
  }
  function formatMessage(text) {
    const blocks = [];
    text = String(text).replace(/```([\w+#.-]*)[^\n]*\n([\s\S]*?)(```|$)/g, (m, lang, code) => {
      blocks.push(codeBlock(lang, code.replace(/\n$/, "")));
      return "\n@@B" + (blocks.length - 1) + "@@\n";
    });
    const lines = text.split("\n");
    let out = "", list = null, para = [];
    const flushPara = () => {
      if (para.length) { out += "<p>" + inline(para.join("\n")).replace(/\n/g, "<br>") + "</p>"; para = []; }
    };
    const closeList = () => { if (list) { out += "</" + list + ">"; list = null; } };
    for (const raw of lines) {
      const line = raw.trimEnd();
      let m;
      if ((m = line.match(/^@@B(\d+)@@$/))) {
        flushPara(); closeList(); out += blocks[+m[1]];
      } else if ((m = line.match(/^(#{1,4})\s+(.*)$/))) {
        flushPara(); closeList();
        const lvl = Math.min(m[1].length + 2, 5);
        out += "<h" + lvl + ">" + inline(m[2]) + "</h" + lvl + ">";
      } else if ((m = line.match(/^\s*[-*•]\s+(.*)$/))) {
        flushPara();
        if (list !== "ul") { closeList(); out += "<ul>"; list = "ul"; }
        out += "<li>" + inline(m[1]) + "</li>";
      } else if ((m = line.match(/^\s*(\d+)[.)]\s+(.*)$/))) {
        flushPara();
        if (list !== "ol") { closeList(); out += '<ol start="' + m[1] + '">'; list = "ol"; }
        out += "<li>" + inline(m[2]) + "</li>";
      } else if (line.trim() === "") {
        flushPara(); closeList();
      } else {
        closeList(); para.push(line);
      }
    }
    flushPara(); closeList();
    return out;
  }

  // ===== Clipboard =====
  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const t = document.createElement("textarea");
      t.value = text; t.style.position = "fixed"; t.style.opacity = "0";
      document.body.appendChild(t); t.select();
      try { document.execCommand("copy"); } catch (_) {}
      t.remove();
    }
  }

  // ===== Rendering =====
  function scrollToBottom() { scrollEl.scrollTop = scrollEl.scrollHeight; }

  function renderMessage(m) {
    const row = document.createElement("div");
    if (m.role === "user") {
      row.className = "msg user";
      const b = document.createElement("div");
      b.className = "bubble";
      b.textContent = m.content;
      row.appendChild(b);
      return row;
    }
    row.className = "msg ai";
    row.appendChild(makeAvatar("sm"));
    const body = document.createElement("div");
    body.className = "body";
    const content = document.createElement("div");
    content.className = "content";
    content.innerHTML = formatMessage(m.content);
    body.appendChild(content);

    const bar = document.createElement("div");
    bar.className = "actions";
    bar.innerHTML =
      '<button class="act copy" type="button" title="Copy reply"><i class="fa-regular fa-copy"></i></button>' +
      '<span class="time">' + esc(fmtTime(m.time)) + "</span>" +
      '<button class="act up" type="button" title="Good response"><i class="fa-regular fa-thumbs-up"></i></button>' +
      '<button class="act down" type="button" title="Bad response"><i class="fa-regular fa-thumbs-down"></i></button>';
    const copyBtn = bar.querySelector(".copy");
    const up = bar.querySelector(".up");
    const down = bar.querySelector(".down");

    const paint = () => {
      up.classList.toggle("on", m.fb === "up");
      down.classList.toggle("on", m.fb === "down");
      up.querySelector("i").className = (m.fb === "up" ? "fa-solid" : "fa-regular") + " fa-thumbs-up";
      down.querySelector("i").className = (m.fb === "down" ? "fa-solid" : "fa-regular") + " fa-thumbs-down";
    };
    paint();
    up.addEventListener("click", () => { m.fb = m.fb === "up" ? null : "up"; paint(); saveChats(); });
    down.addEventListener("click", () => { m.fb = m.fb === "down" ? null : "down"; paint(); saveChats(); });
    copyBtn.addEventListener("click", async () => {
      await copyText(m.content);
      copyBtn.classList.add("done");
      copyBtn.innerHTML = '<i class="fa-solid fa-check"></i> Copied';
      setTimeout(() => {
        copyBtn.classList.remove("done");
        copyBtn.innerHTML = '<i class="fa-regular fa-copy"></i>';
      }, 1500);
    });
    body.appendChild(bar);
    row.appendChild(body);
    return row;
  }

  function renderErrorRow(text) {
    const row = document.createElement("div");
    row.className = "msg ai error";
    row.appendChild(makeAvatar("sm"));
    const body = document.createElement("div");
    body.className = "body";
    body.innerHTML = '<div class="content"><i class="fa-solid fa-circle-exclamation"></i> ' + esc(text) + "</div>";
    row.appendChild(body);
    return row;
  }

  function showTyping() {
    const row = document.createElement("div");
    row.className = "msg ai";
    row.id = "typingRow";
    row.appendChild(makeAvatar("sm"));
    const body = document.createElement("div");
    body.className = "body";
    body.innerHTML = '<div class="typing"><i></i><i></i><i></i></div>';
    row.appendChild(body);
    messagesEl.appendChild(row);
    scrollToBottom();
  }
  const hideTyping = () => { const t = $("typingRow"); if (t) t.remove(); };

  function renderChat() {
    messagesEl.innerHTML = "";
    const chat = getChat();
    if (!chat || chat.messages.length === 0) {
      welcomeEl.style.display = "flex";
    } else {
      welcomeEl.style.display = "none";
      chat.messages.forEach((m) => messagesEl.appendChild(renderMessage(m)));
    }
    scrollToBottom();
  }

  function renderList() {
    listEl.innerHTML = "";
    if (!chats.length) {
      listEl.innerHTML = '<div class="empty-list">No chats yet. Start one!</div>';
      return;
    }
    [...chats].sort((a, b) => b.updated - a.updated).forEach((c) => {
      const item = document.createElement("div");
      item.className = "chat-item" + (c.id === currentId ? " active" : "");
      item.innerHTML = '<i class="fa-regular fa-message"></i><span class="t">' + esc(c.title) +
        '</span><button class="del" type="button" title="Delete chat"><i class="fa-solid fa-trash-can"></i></button>';
      item.addEventListener("click", (e) => {
        if (e.target.closest(".del")) {
          chats = chats.filter((x) => x.id !== c.id);
          if (currentId === c.id) currentId = null;
          saveChats(); renderList(); renderChat();
          return;
        }
        if (loading) return;
        currentId = c.id;
        renderList(); renderChat(); closeSidebar();
      });
      listEl.appendChild(item);
    });
  }

  // ===== Sending =====
  async function send(text) {
    text = (text || "").trim();
    if (!text || loading) return;

    let chat = getChat();
    if (!chat) {
      chat = { id: uid(), title: text.slice(0, 40), messages: [], updated: Date.now() };
      chats.push(chat);
      currentId = chat.id;
    }
    chat.messages.push({ role: "user", content: text, time: new Date().toISOString() });
    chat.updated = Date.now();
    saveChats();

    inputEl.value = "";
    autoGrow();
    welcomeEl.style.display = "none";
    messagesEl.appendChild(renderMessage(chat.messages[chat.messages.length - 1]));
    renderList();
    setLoading(true);
    showTyping();

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: chat.messages.map((m) => ({ role: m.role, content: m.content })) }),
      });
      let data = {};
      try { data = await res.json(); } catch (e) {}
      hideTyping();
      if (!res.ok || !data.reply) {
        throw new Error(data.error || "Something went wrong. Please try again.");
      }
      const reply = { role: "assistant", content: data.reply, time: new Date().toISOString(), fb: null };
      chat.messages.push(reply);
      chat.updated = Date.now();
      saveChats();
      if (currentId === chat.id) messagesEl.appendChild(renderMessage(reply));
    } catch (err) {
      hideTyping();
      const msg = err && err.message && !/Failed to fetch|NetworkError|Load failed/i.test(err.message)
        ? err.message
        : "I couldn't reach the server. Check your internet connection and try again.";
      if (currentId === chat.id) messagesEl.appendChild(renderErrorRow(msg));
    } finally {
      setLoading(false);
      renderList();
      scrollToBottom();
    }
  }

  function setLoading(v) { loading = v; updateSend(); }
  function updateSend() { sendBtn.disabled = loading || inputEl.value.trim() === ""; }
  function autoGrow() {
    inputEl.style.height = "auto";
    inputEl.style.height = Math.min(inputEl.scrollHeight, 180) + "px";
    updateSend();
  }

  // ===== Sidebar =====
  function openSidebar() { sidebar.classList.add("open"); overlay.classList.add("show"); }
  function closeSidebar() { sidebar.classList.remove("open"); overlay.classList.remove("show"); }

  // ===== Events =====
  inputEl.addEventListener("input", autoGrow);
  inputEl.addEventListener("keydown", (e) => {
    const desktop = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (e.key === "Enter" && !e.shiftKey && desktop && !e.isComposing) {
      e.preventDefault();
      send(inputEl.value);
    }
  });
  sendBtn.addEventListener("click", () => send(inputEl.value));
  $("menuBtn").addEventListener("click", openSidebar);
  overlay.addEventListener("click", closeSidebar);
  $("newChat").addEventListener("click", () => {
    if (loading) return;
    currentId = null;
    renderList(); renderChat(); closeSidebar(); inputEl.focus();
  });
  document.querySelectorAll(".card").forEach((c) =>
    c.addEventListener("click", () => send(c.dataset.prompt))
  );
  messagesEl.addEventListener("click", async (e) => {
    const btn = e.target.closest(".copy-code");
    if (!btn) return;
    const code = btn.closest(".code").querySelector("code").textContent;
    await copyText(code);
    btn.innerHTML = '<i class="fa-solid fa-check"></i> Copied';
    setTimeout(() => { btn.innerHTML = '<i class="fa-regular fa-copy"></i> Copy code'; }, 1500);
  });

  // ===== Init =====
  renderList();
  renderChat();
  autoGrow();
})();
