/* =========================================================
   AI Bro — voice.js
   Voice input (SpeechRecognition) + TTS output
   ========================================================= */

const Voice = (() => {
  let recognition = null;
  let isListening  = false;
  let currentLang  = "en-IN"; // default Hinglish
  let lastReplyText = "";

  /* ── Init ── */
  function init() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      document.getElementById("voiceOrb").title = "Voice not supported in this browser";
      document.getElementById("voiceStatus").textContent = "Not supported";
      document.getElementById("voiceOrb").style.opacity = "0.45";
      document.getElementById("voiceOrb").style.cursor = "not-allowed";
      return;
    }
    recognition = new SR();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = currentLang;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      isListening = true;
      updateOrbState(true);
      document.getElementById("voiceStatus").textContent = "Listening…";
      document.getElementById("vTranscriptBox").style.display = "none";
      document.getElementById("vReplyBox").style.display = "none";
    };

    recognition.onresult = (e) => {
      let interim = "";
      let final   = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) final += e.results[i][0].transcript;
        else interim += e.results[i][0].transcript;
      }
      const text = (final || interim).trim();
      if (text) {
        document.getElementById("vTranscriptBox").style.display = "block";
        document.getElementById("vTranscriptText").textContent = text;
      }
      if (final) handleFinalResult(final.trim());
    };

    recognition.onerror = (e) => {
      isListening = false;
      updateOrbState(false);
      const msgs = { "no-speech": "No speech detected. Try again.", "not-allowed": "Microphone blocked. Allow access in browser settings.", "network": "Network error. Check connection." };
      document.getElementById("voiceStatus").textContent = msgs[e.error] || "Error: " + e.error;
    };

    recognition.onend = () => {
      isListening = false;
      updateOrbState(false);
      if (document.getElementById("voiceStatus").textContent === "Listening…") {
        document.getElementById("voiceStatus").textContent = "Tap to Speak";
      }
    };
  }

  /* ── Toggle ── */
  function toggle() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      App.showToast("⚠️ Voice not supported. Use Chrome or Edge.");
      return;
    }
    if (!recognition) init();
    if (isListening) {
      recognition.stop();
    } else {
      recognition.lang = currentLang;
      recognition.start();
    }
  }

  /* ── Orb state ── */
  function updateOrbState(listening) {
    const orb = document.getElementById("voiceOrb");
    const micBtn = document.getElementById("micBtn");
    orb.classList.toggle("listening", listening);
    if (micBtn) micBtn.classList.toggle("recording", listening);
  }

  /* ── Handle recognized text ── */
  async function handleFinalResult(text) {
    if (!text) return;
    document.getElementById("voiceStatus").textContent = "Processing…";

    try {
      const resp = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system: "You are AI Bro, a helpful voice assistant. Give concise spoken responses — no markdown, no bullet symbols, just natural clear speech. Respond in the same language the user speaks.",
          messages: [{ role: "user", content: text }],
          stream: false,
        }),
      });
      const data = await resp.json();
      const reply = data.content?.[0]?.text || "Sorry, kuch issue aa gaya.";
      lastReplyText = reply;

      document.getElementById("vReplyBox").style.display = "block";
      document.getElementById("vReplyText").textContent = reply;
      document.getElementById("voiceStatus").textContent = "Tap to Speak";

      // Speak the reply
      speak(reply);
    } catch {
      document.getElementById("voiceStatus").textContent = "Error — try again";
      App.showToast("⚠️ Voice chat failed. Check connection.");
    }
  }

  /* ── TTS ── */
  function speak(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = currentLang === "hi-IN" ? "hi-IN" : "en-US";
    utt.rate = 0.92;
    utt.pitch = 1;

    // Pick a good voice if available
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(
      (v) =>
        (currentLang === "hi-IN" && v.lang.startsWith("hi")) ||
        (currentLang !== "hi-IN" && v.lang.startsWith("en") && v.name.includes("Google"))
    );
    if (preferred) utt.voice = preferred;
    window.speechSynthesis.speak(utt);
  }

  function replay() {
    if (lastReplyText) speak(lastReplyText);
  }

  /* ── Set language ── */
  function setLang(lang, el) {
    currentLang = lang;
    if (recognition) recognition.lang = lang;
    document.querySelectorAll(".vlang").forEach((v) => v.classList.remove("active"));
    if (el) el.classList.add("active");
    App.showToast("🗣️ Language set to " + (el?.textContent || lang));
  }

  /* ── Voice input from chat tab mic button ── */
  function toggleChatMic() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      App.showToast("⚠️ Voice input not supported. Use Chrome or Edge.");
      return;
    }
    if (!recognition) init();

    if (isListening) {
      recognition.stop();
      return;
    }

    // For chat tab, fill the textarea
    recognition.lang = currentLang;
    const onResult = (e) => {
      let interim = "", final = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) final += e.results[i][0].transcript;
        else interim += e.results[i][0].transcript;
      }
      const input = document.getElementById("userInput");
      input.value = final || interim;
      App.resizeTA(input);
      if (final) {
        recognition.removeEventListener("result", onResult);
      }
    };
    recognition.addEventListener("result", onResult);
    recognition.start();
  }

  init();

  return { toggle: toggle, replay, setLang, toggleChatMic };
})();

// Wire mic button to chat voice input
document.addEventListener("DOMContentLoaded", () => {
  const micBtn = document.getElementById("micBtn");
  if (micBtn) {
    micBtn.onclick = () => Voice.toggleChatMic();
  }
});
