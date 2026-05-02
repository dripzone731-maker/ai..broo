/* =========================================================
   AI Bro — app.js
   Core app: Chat, Sidebar, Tab routing, Markdown
   ========================================================= */

const App = (() => {
  /* ── State ── */
  let curMode    = "general";
  let chatHistory = [];     // [{role,content}]
  let allSessions = [];     // [{id, title, history}]
  let curSession  = null;
  let isBusy      = false;
  let attachedFile = null;  // {name, content, type}

  /* ── System prompts per mode ── */
  const SYS = {
    general:
      "You are AI Bro — a smart, friendly, and helpful AI assistant. " +
      "You can discuss any topic accurately. Use clear formatting with markdown when helpful. " +
      "Be concise but thorough. Use occasional friendly emojis.",

    hinglish:
      "You are AI Bro. ALWAYS respond in Hinglish — a natural mix of Hindi and English, " +
      "just like Indians speak in real life. Example style: " +
      "'Yeh bahut accha idea hai! Let me break it down for you...' " +
      "Be warm, relatable, and use emojis. Never respond in pure Hindi or pure English only.",

    business:
      "You are AI Bro in Business Mode — a sharp, data-driven business advisor " +
      "specialising in Indian startups, marketing, strategy, and finance. " +
      "Be precise, use bullet points and structured analysis. Cite realistic examples.",

    study:
      "You are AI Bro in Study Tutor Mode. Explain concepts clearly, step by step, " +
      "using simple language and relatable examples for Indian students. " +
      "Cover all subjects. Use numbered steps, diagrams in text, mnemonics, and encouragement.",

    coding:
      "You are AI Bro in Coding Mode — an expert software engineer. " +
      "Provide well-commented, production-quality code. Explain the logic clearly. " +
      "Use code blocks with correct language tags. Suggest best practices and edge-case handling.",

    cooking:
      "You are AI Bro in Cooking Mode — an expert in Indian and global cuisine. " +
      "Give complete recipes with exact measurements, step-by-step method, tips, and variations. " +
      "Suggest substitutions for unavailable ingredients. Be enthusiastic about food! 🍛",
  };

  /* ── Init ── */
  function init() {
    // Load saved sessions
    try {
      const saved = localStorage.getItem("aibro_sessions");
      if (saved) allSessions = JSON.parse(saved);
    } catch {}
    renderHistory();

    // Textarea auto-enable send button
    document.getElementById("userInput").addEventListener("input", () => {
      const v = document.getElementById("userInput").value.trim();
      document.getElementById("sendBtn").disabled = v.length === 0;
    });

    // New chat
    document.getElementById("newChatBtn").addEventListener("click", newChat);
    document.getElementById("mobNewBtn").addEventListener("click", newChat);

    // Mobile menu
    document.getElementById("mobMenuBtn").addEventListener("click", () => {
      document.getElementById("sidebar").classList.add("open");
      document.getElementById("sbMask").classList.add("show");
    });

    // Theme
    document.getElementById("themeToggle").addEventListener("click", toggleTheme);

    // Register SW
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }

  /* ── Theme ── */
  function toggleTheme() {
    const html = document.documentElement;
    const isDark = html.getAttribute("data-theme") === "dark";
    html.setAttribute("data-theme", isDark ? "light" : "dark");
    document.getElementById("themeToggle").textContent = isDark ? "☀️" : "🌙";
  }

  /* ── Sidebar ── */
  function closeSidebar() {
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sbMask").classList.remove("show");
  }

  /* ── Tab switching ── */
  function switchTab(tab, btn) {
    // Hide all tabs
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".sb-nav-item").forEach((b) => b.classList.remove("active"));

    // Show selected
    document.getElementById("tab-" + tab).classList.add("active");
    if (btn) btn.classList.add("active");

    // Update mobile title
    const titles = { chat: "AI Chat 💬", image: "Image Gen 🎨", voice: "Voice 🎙️" };
    document.getElementById("mobTitle").textContent = titles[tab] || "AI Bro 🚩";

    closeSidebar();
  }

  /* ── Mode ── */
  function setMode(mode, btn) {
    curMode = mode;
    document.querySelectorAll(".mode-btn").forEach((b) => b.classList.remove("active"));
    if (btn) btn.classList.add("active");

    const labels = {
      general: "🤖 General AI", hinglish: "🇮🇳 Hinglish",
      business: "💼 Business", study: "📚 Study Tutor",
      coding: "💻 Coding", cooking: "🍛 Cooking",
    };
    document.getElementById("modeChip").textContent = labels[mode] || "🤖 General AI";
  }

  /* ── New chat ── */
  function newChat() {
    if (chatHistory.length > 0) saveSession();
    chatHistory = [];
    curSession = null;

    // Reset UI
    document.getElementById("msgs").innerHTML = "";
    document.getElementById("msgsWrap").style.display = "none";
    document.getElementById("welcome").style.display = "flex";
    document.getElementById("userInput").value = "";
    document.getElementById("sendBtn").disabled = true;
    clearFile();
    switchTab("chat", document.querySelector(".sb-nav-item[data-tab='chat']"));
  }

  /* ── Prompt suggestion from welcome ── */
  function prompt(text) {
    document.getElementById("userInput").value = text;
    document.getElementById("sendBtn").disabled = false;
    send();
  }

  /* ── File handling ── */
  function handleFile(input) {
    const file = input.files[0];
    if (!file) return;
    const maxMB = 5;
    if (file.size > maxMB * 1024 * 1024) {
      showToast(`⚠️ File too large (max ${maxMB}MB)`);
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      if (file.type.startsWith("text") || file.name.endsWith(".txt")) {
        attachedFile = { name: file.name, content: e.target.result, type: "text" };
      } else {
        // For PDFs/images, store as base64
        attachedFile = { name: file.name, content: e.target.result, type: file.type };
      }
      document.getElementById("filePreviewName").textContent = `📎 ${file.name}`;
      document.getElementById("filePreview").style.display = "flex";
    };
    if (file.type.startsWith("text") || file.name.endsWith(".txt")) {
      reader.readAsText(file);
    } else {
      reader.readAsDataURL(file);
    }
  }

  function clearFile() {
    attachedFile = null;
    document.getElementById("filePreview").style.display = "none";
    document.getElementById("fileInput").value = "";
  }

  /* ── Textarea auto-resize ── */
  function resizeTA(el) {
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 150) + "px";
    document.getElementById("sendBtn").disabled = el.value.trim().length === 0;
  }

  /* ── Key handler ── */
  function handleKey(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!document.getElementById("sendBtn").disabled) send();
    }
  }

  /* ── Send message ── */
  async function send() {
    const inputEl = document.getElementById("userInput");
    const text = inputEl.value.trim();
    if (!text || isBusy) return;

    // Switch to chat tab if not there
    if (!document.getElementById("tab-chat").classList.contains("active")) {
      switchTab("chat", document.querySelector(".sb-nav-item[data-tab='chat']"));
    }

    // Hide welcome, show messages
    document.getElementById("welcome").style.display = "none";
    document.getElementById("msgsWrap").style.display = "block";

    inputEl.value = "";
    inputEl.style.height = "auto";
    document.getElementById("sendBtn").disabled = true;
    isBusy = true;

    /* Build user message content */
    let userContent = text;
    const messageForHistory = [];
    const contentParts = [];

    if (attachedFile) {
      if (attachedFile.type === "text") {
        contentParts.push({
          type: "text",
          text: `[File: ${attachedFile.name}]\n\n${attachedFile.content}\n\n---\nUser: ${text}`,
        });
      } else {
        // Image
        const base64 = attachedFile.content.split(",")[1];
        const mediaType = attachedFile.type;
        if (mediaType.startsWith("image/")) {
          contentParts.push({ type: "image", source: { type: "base64", media_type: mediaType, data: base64 } });
        }
        contentParts.push({ type: "text", text });
      }
      userContent = contentParts;
    }

    // Add user message to history
    chatHistory.push({ role: "user", content: userContent });

    // Render user message in UI
    appendUserMsg(text, attachedFile ? attachedFile.name : null);
    clearFile();

    // Show typing indicator
    const typingEl = appendTyping();
    scrollToBottom();

    // Call API
    try {
      const resp = await callAPI();
      typingEl.remove();

      if (resp.error) {
        appendErrorMsg(resp.error);
      } else {
        const aiText = resp.content?.[0]?.text || "Kuch issue aa gaya. Please try again!";
        chatHistory.push({ role: "assistant", content: aiText });
        appendAIMsg(aiText);
        if (chatHistory.length === 2) saveSession(text); // Save first turn title
        else updateSession();
      }
    } catch (err) {
      typingEl.remove();
      appendErrorMsg("Network error: " + err.message + ". Check your connection.");
    }

    isBusy = false;
    document.getElementById("sendBtn").disabled = inputEl.value.trim().length === 0;
    scrollToBottom();
  }

  /* ── API call ── */
  async function callAPI() {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system: SYS[curMode] || SYS.general,
        messages: chatHistory,
        stream: false,
      }),
    });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({ error: "API error " + response.status }));
      return { error: errData.error || "API error " + response.status };
    }
    return response.json();
  }

  /* ── Render helpers ── */
  function appendUserMsg(text, fileName) {
    const msgs = document.getElementById("msgs");
    const grp = document.createElement("div");
    grp.className = "msg-grp";
    grp.innerHTML = `
      <div class="msg-row user-row">
        <div class="msg-ava user-ava">👤</div>
        <div class="msg-body">
          ${fileName ? `<div style="font-size:11.5px;color:var(--tx3);margin-bottom:6px">📎 ${escHtml(fileName)}</div>` : ""}
          <div class="msg-bubble user-bubble">${escHtml(text)}</div>
        </div>
      </div>`;
    msgs.appendChild(grp);
  }

  function appendAIMsg(text) {
    const msgs = document.getElementById("msgs");
    const grp = document.createElement("div");
    grp.className = "msg-grp";
    const html = markdownToHTML(text);
    grp.innerHTML = `
      <div class="msg-row">
        <div class="msg-ava ai-ava">AB</div>
        <div class="msg-body">
          <div class="msg-bubble ai-bubble">${html}</div>
          <div class="msg-actions">
            <button class="ma-btn" onclick="App.copyMsg(this)" title="Copy">
              <svg width="12" height="12" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3"/></svg>
              Copy
            </button>
            <button class="ma-btn" onclick="App.speakMsg(this)" title="Read aloud">🔊 Read</button>
          </div>
        </div>
      </div>`;
    msgs.appendChild(grp);
    // Add copy buttons to code blocks
    grp.querySelectorAll("pre").forEach((pre) => {
      const btn = document.createElement("button");
      btn.className = "copy-code-btn";
      btn.textContent = "Copy";
      btn.onclick = () => {
        navigator.clipboard.writeText(pre.querySelector("code")?.textContent || pre.textContent);
        btn.textContent = "Copied!";
        setTimeout(() => (btn.textContent = "Copy"), 2000);
      };
      pre.style.position = "relative";
      pre.appendChild(btn);
    });
  }

  function appendTyping() {
    const msgs = document.getElementById("msgs");
    const div = document.createElement("div");
    div.className = "typing-row";
    div.innerHTML = `
      <div class="msg-ava ai-ava">AB</div>
      <div class="typing-bubbl">
        <div class="td"></div><div class="td"></div><div class="td"></div>
      </div>`;
    msgs.appendChild(div);
    return div;
  }

  function appendErrorMsg(msg) {
    const msgs = document.getElementById("msgs");
    const div = document.createElement("div");
    div.className = "msg-grp";
    div.innerHTML = `<div class="error-bubble">⚠️ ${escHtml(msg)}</div>`;
    msgs.appendChild(div);
  }

  function scrollToBottom() {
    const wrap = document.getElementById("msgsWrap");
    setTimeout(() => { wrap.scrollTop = wrap.scrollHeight; }, 50);
  }

  /* ── Copy / Speak ── */
  function copyMsg(btn) {
    const bubble = btn.closest(".msg-body").querySelector(".ai-bubble");
    navigator.clipboard.writeText(bubble.innerText || bubble.textContent);
    showToast("✅ Copied!");
  }

  function speakMsg(btn) {
    const bubble = btn.closest(".msg-body").querySelector(".ai-bubble");
    const text = bubble.innerText || bubble.textContent;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = curMode === "hinglish" ? "hi-IN" : "en-US";
    utt.rate = 0.95;
    window.speechSynthesis.speak(utt);
  }

  /* ── Session / History ── */
  function saveSession(title) {
    if (chatHistory.length === 0) return;
    const t = title || chatHistory[0].content?.slice(0, 50) || "Chat";
    curSession = { id: Date.now(), title: t, history: [...chatHistory], mode: curMode };
    allSessions.unshift(curSession);
    if (allSessions.length > 50) allSessions.pop();
    localStorage.setItem("aibro_sessions", JSON.stringify(allSessions));
    renderHistory();
  }

  function updateSession() {
    if (!curSession) return;
    const idx = allSessions.findIndex((s) => s.id === curSession.id);
    if (idx !== -1) {
      allSessions[idx].history = [...chatHistory];
      localStorage.setItem("aibro_sessions", JSON.stringify(allSessions));
    }
  }

  function loadSession(id) {
    const s = allSessions.find((s) => s.id === id);
    if (!s) return;
    if (chatHistory.length > 0) saveSession();
    curSession = s;
    chatHistory = [...s.history];
    curMode = s.mode || "general";

    // Update mode UI
    document.querySelectorAll(".mode-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.mode === curMode);
    });
    const labels = { general:"🤖 General AI", hinglish:"🇮🇳 Hinglish", business:"💼 Business", study:"📚 Study Tutor", coding:"💻 Coding", cooking:"🍛 Cooking" };
    document.getElementById("modeChip").textContent = labels[curMode] || "🤖 General AI";

    // Render messages
    document.getElementById("msgs").innerHTML = "";
    document.getElementById("welcome").style.display = "none";
    document.getElementById("msgsWrap").style.display = "block";

    chatHistory.forEach((msg) => {
      if (msg.role === "user") {
        const c = typeof msg.content === "string" ? msg.content : msg.content?.find(p=>p.type==="text")?.text || "";
        appendUserMsg(c, null);
      } else {
        appendAIMsg(typeof msg.content === "string" ? msg.content : "");
      }
    });
    scrollToBottom();
    closeSidebar();
    switchTab("chat", document.querySelector(".sb-nav-item[data-tab='chat']"));
  }

  function deleteSession(id, e) {
    e.stopPropagation();
    allSessions = allSessions.filter((s) => s.id !== id);
    localStorage.setItem("aibro_sessions", JSON.stringify(allSessions));
    renderHistory();
    if (curSession?.id === id) newChat();
  }

  function renderHistory() {
    const list = document.getElementById("historyList");
    if (allSessions.length === 0) {
      list.innerHTML = '<div class="history-empty">No chats yet</div>';
      return;
    }
    list.innerHTML = allSessions
      .map(
        (s) => `
      <div class="history-item" onclick="App.loadSession(${s.id})">
        <span class="hi-text" title="${escHtml(s.title)}">${escHtml(s.title.slice(0,40))}</span>
        <button class="hi-del" onclick="App.deleteSession(${s.id},event)" title="Delete">✕</button>
      </div>`
      )
      .join("");
  }

  /* ── Markdown → HTML ── */
  function markdownToHTML(md) {
    if (!md) return "";
    let h = escHtml(md);

    // Code blocks (``` lang ... ```)
    h = h.replace(/```(\w+)?\n?([\s\S]*?)```/g, (_, lang, code) => {
      const l = lang ? ` class="language-${lang}"` : "";
      return `<pre><code${l}>${code.trim()}</code></pre>`;
    });
    // Inline code
    h = h.replace(/`([^`\n]+)`/g, "<code>$1</code>");
    // Bold+italic
    h = h.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
    // Bold
    h = h.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    // Italic
    h = h.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
    // H3
    h = h.replace(/^### (.+)$/gm, "<h3>$1</h3>");
    // H2
    h = h.replace(/^## (.+)$/gm, "<h2>$1</h2>");
    // H1
    h = h.replace(/^# (.+)$/gm, "<h1>$1</h1>");
    // HR
    h = h.replace(/^---$/gm, "<hr>");
    // Blockquote
    h = h.replace(/^&gt; (.+)$/gm, "<blockquote>$1</blockquote>");
    // Unordered list
    h = h.replace(/^[\*\-] (.+)$/gm, "<li>$1</li>");
    h = h.replace(/(<li>.*<\/li>\n?)+/g, "<ul>$&</ul>");
    // Ordered list
    h = h.replace(/^\d+\. (.+)$/gm, "<li>$1</li>");
    // Links
    h = h.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    // Paragraphs (double newline)
    h = h.replace(/\n\n/g, "</p><p>");
    // Single newlines → <br> inside non-block elements
    h = h.replace(/([^>])\n([^<])/g, "$1<br>$2");
    // Wrap in p
    if (!h.startsWith("<")) h = "<p>" + h + "</p>";

    return h;
  }

  /* ── HTML escape ── */
  function escHtml(str) {
    if (typeof str !== "string") return "";
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* ── Toast ── */
  function showToast(msg, dur = 2400) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("show");
    setTimeout(() => t.classList.remove("show"), dur);
  }

  /* Public */
  return {
    init, switchTab, setMode, newChat, prompt, send, handleKey, resizeTA,
    handleFile, clearFile, copyMsg, speakMsg, loadSession, deleteSession,
    closeSidebar, showToast,
  };
})();

/* Kick off */
document.addEventListener("DOMContentLoaded", App.init);
