/* =========================================================
   AI Bro — imageGen.js
   Image generation via Pollinations.AI (free, no API key)
   ========================================================= */

const ImageGen = (() => {
  let isRunning = false;

  function tip(promptText) {
    document.getElementById("imgPrompt").value = promptText;
    document.getElementById("imgPrompt").focus();
  }

  async function run() {
    if (isRunning) return;

    const promptRaw = document.getElementById("imgPrompt").value.trim();
    if (!promptRaw) {
      const ta = document.getElementById("imgPrompt");
      ta.style.borderColor = "rgba(255,107,43,.55)";
      ta.focus();
      setTimeout(() => (ta.style.borderColor = ""), 1500);
      App.showToast("⚠️ Please enter an image description");
      return;
    }

    const style    = document.getElementById("imgStyle").value;
    const ratioRaw = document.getElementById("imgRatio").value;   // "1344x768"
    const count    = parseInt(document.getElementById("imgCount").value, 10);
    const enhance  = document.getElementById("imgQuality").value; // "true" / "false"

    const [width, height] = ratioRaw.split("x").map(Number);
    const fullPrompt = promptRaw + style;

    isRunning = true;
    const btn = document.getElementById("imgGenBtn");
    btn.disabled = true;
    btn.innerHTML = `<div style="width:16px;height:16px;border:2.5px solid rgba(255,255,255,.3);border-top-color:#fff;border-radius:50%;animation:spin .7s linear infinite"></div> Generating…`;

    // Show progress bar
    const progWrap = document.getElementById("imgProgWrap");
    const progBar  = document.getElementById("imgProgBar");
    progWrap.style.display = "block";
    progBar.style.width = "8%";

    // Hide placeholder, build grid skeleton
    document.getElementById("imgPlaceholder").style.display = "none";
    const grid = document.getElementById("imgGrid");
    grid.style.display = "grid";
    grid.className = "img-grid " + (count === 1 ? "g1" : count === 2 ? "g2" : "g4");

    // Create skeleton cards
    grid.innerHTML = "";
    const cards = [];
    for (let i = 0; i < count; i++) {
      const cell = document.createElement("div");
      cell.className = "img-spin-cell";
      cell.innerHTML = `<div class="spinner"></div><div class="spin-lbl">Creating image ${i + 1}…</div>`;
      grid.appendChild(cell);
      cards.push(cell);
    }

    // Generate each image concurrently
    const seeds = Array.from({ length: count }, () => Math.floor(Math.random() * 999999));
    let done = 0;

    const tasks = seeds.map(async (seed, i) => {
      const url = buildURL(fullPrompt, width, height, seed, enhance);
      try {
        const img = await loadImage(url);
        cards[i].innerHTML = "";
        cards[i].className = "img-card";
        img.style.cssText = "width:100%;height:100%;object-fit:cover;display:block;transition:transform .4s ease";
        img.title = promptRaw;

        // Hover zoom
        img.addEventListener("mouseover", () => { img.style.transform = "scale(1.04)"; });
        img.addEventListener("mouseout",  () => { img.style.transform = "scale(1)"; });

        // Overlay
        const ov = document.createElement("div");
        ov.className = "img-card-ov";
        ov.innerHTML = `
          <a class="img-ov-btn" href="${url}" download="aibro-${seed}.jpg" target="_blank">
            ⬇ Download
          </a>
          <button class="img-ov-btn" onclick="ImageGen.openFull('${url}')">🔍 View</button>`;

        cards[i].appendChild(img);
        cards[i].appendChild(ov);
      } catch {
        cards[i].innerHTML = `<div style="padding:20px;text-align:center;color:var(--tx3);font-size:12.5px">⚠️ Failed to load<br><button onclick="ImageGen.run()" style="margin-top:8px;padding:5px 12px;border-radius:100px;background:var(--surf2);border:1px solid var(--bdr2);color:var(--tx2);cursor:pointer;font-size:11.5px">Retry</button></div>`;
      }
      done++;
      progBar.style.width = Math.round(10 + (done / count) * 85) + "%";
    });

    await Promise.all(tasks);

    progBar.style.width = "100%";
    setTimeout(() => {
      progWrap.style.display = "none";
      progBar.style.width = "0%";
      btn.disabled = false;
      btn.innerHTML = `<svg width="16" height="16" fill="none" viewBox="0 0 24 24"><path stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 3l14 9-14 9V3z"/></svg> Generate Images`;
      isRunning = false;
    }, 700);
  }

  function buildURL(prompt, w, h, seed, enhance) {
    const encoded = encodeURIComponent(prompt);
    return `https://image.pollinations.ai/prompt/${encoded}?width=${w}&height=${h}&seed=${seed}&nologo=true&enhance=${enhance}&model=flux`;
  }

  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload  = () => resolve(img);
      img.onerror = () => reject(new Error("Load failed"));
      // Timeout after 45 seconds
      const timer = setTimeout(() => reject(new Error("Timeout")), 45000);
      img.onload = () => { clearTimeout(timer); resolve(img); };
      img.src = url;
    });
  }

  function openFull(url) {
    const win = window.open("", "_blank");
    if (!win) return;
    win.document.write(`
      <!DOCTYPE html>
      <html><head><title>AI Bro — Image</title>
      <style>body{margin:0;background:#000;display:flex;align-items:center;justify-content:center;min-height:100vh}
      img{max-width:100%;max-height:100vh;object-fit:contain}</style></head>
      <body><img src="${url}" /></body></html>`);
    win.document.close();
  }

  return { run, tip, openFull };
})();
