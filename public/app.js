const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
let selectedRatio = "9:16";
let selectedStyle = "Bold Kinetic";
let audioUrl = null;
let projects = JSON.parse(localStorage.getItem("motionzProjects") || "[]");

function toast(message) {
  const el = $("#toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 2600);
}
function showView(name) {
  $$(".view").forEach(v => v.classList.remove("active-view"));
  const target = $(`#${name}View`); if (target) target.classList.add("active-view");
  $$(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.view === name));
  $("#crumbTitle").textContent = ({dashboard:"Dashboard",studio:"Create video",projects:"My projects",settings:"Settings"})[name] || "Dashboard";
  $("#sidebar").classList.remove("open");
  if (name === "projects") renderProjects();
  if (name === "dashboard") updateStats();
  window.scrollTo({top:0,behavior:"smooth"});
}
document.addEventListener("click", e => {
  const nav = e.target.closest("[data-view]");
  if (nav) showView(nav.dataset.view);
});
$("#menuBtn").addEventListener("click", () => $("#sidebar").classList.toggle("open"));
$("#helpBtn").addEventListener("click", () => toast("Help: create a project, add a script, then build your storyboard."));

$("#audioFile").addEventListener("change", e => {
  const file = e.target.files[0]; if (!file) return;
  if (!file.type.startsWith("audio/")) { toast("Please choose an audio file."); e.target.value = ""; return; }
  if (file.size > 80 * 1024 * 1024) { toast("This file is larger than the 80 MB starter limit."); e.target.value = ""; return; }
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = URL.createObjectURL(file);
  $("#audioName").textContent = file.name;
  $("#audioSize").textContent = `${(file.size / 1024 / 1024).toFixed(2)} MB`;
  $("#audioPlayer").src = audioUrl;
  $("#audioPreview").classList.remove("hidden");
});
$("#removeAudio").addEventListener("click", () => {
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = null; $("#audioPlayer").removeAttribute("src"); $("#audioFile").value = "";
  $("#audioPreview").classList.add("hidden");
});
$("#scriptInput").addEventListener("input", () => $("#charCount").textContent = `${$("#scriptInput").value.length.toLocaleString()} / 12,000`);
$("#sampleBtn").addEventListener("click", () => {
  $("#scriptInput").value = "Every great idea begins with a single thought. With focus, creativity and courage, that thought can become something extraordinary. This is your moment to turn imagination into motion.";
  $("#scriptInput").dispatchEvent(new Event("input")); toast("Sample script added.");
});
$$("[data-ratio]").forEach(btn => btn.addEventListener("click", () => {
  $$("[data-ratio]").forEach(b => b.classList.remove("selected")); btn.classList.add("selected");
  selectedRatio = btn.dataset.ratio; $("#previewRatio").textContent = `${selectedRatio} FORMAT`;
  const [w,h] = selectedRatio.split(":").map(Number); $("#previewCanvas").style.aspectRatio = `${w}/${h}`;
}));
$$("[data-style]").forEach(btn => btn.addEventListener("click", () => {
  $$("[data-style]").forEach(b => b.classList.remove("selected")); btn.classList.add("selected");
  selectedStyle = btn.dataset.style; $("#previewStyle").textContent = selectedStyle.toUpperCase();
}));
$("#aiBtn").addEventListener("click", async () => {
  const prompt = $("#scriptInput").value.trim();
  if (!prompt) return toast("Add a script or idea first.");
  $("#aiBtn").disabled = true; $("#aiBtn").textContent = "Working…";
  try {
    const res = await fetch("/api/generate-script", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({prompt})});
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "AI request failed.");
    const scenes = Array.isArray(data.result?.scenes) ? data.result.scenes : [];
    if (!scenes.length) throw new Error("AI did not return a scene list. Try a clearer prompt.");
    window.generatedScenes = scenes;
    toast(`${scenes.length} scenes generated. Build your storyboard to save.`);
  } catch (err) { toast(err.message); }
  finally { $("#aiBtn").disabled = false; $("#aiBtn").innerHTML = 'Generate scenes <span>✦</span>'; }
});
function splitScenes(text) {
  const chunks = text.split(/(?<=[.!?।])\s+|\n+/).map(s => s.trim()).filter(Boolean);
  return (chunks.length ? chunks : [text]).slice(0, 20).map((line, i) => ({
    narration: line, visual: "Create a visual that supports this narration.", durationSeconds: Math.max(3, Math.min(8, Math.ceil(line.split(/\s+/).length / 2.5)))
  }));
}
$("#buildBtn").addEventListener("click", () => {
  const script = $("#scriptInput").value.trim();
  if (!script) return toast("Please add your script or idea first.");
  const scenes = window.generatedScenes?.length ? window.generatedScenes : splitScenes(script);
  const project = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    name: $("#projectName").value.trim() || "Untitled motion story",
    createdAt: new Date().toISOString(), ratio: selectedRatio, style: selectedStyle,
    scenes: scenes.map((s,i) => ({id:i+1,narration:s.narration || "",visual:s.visual || "",durationSeconds:Number(s.durationSeconds)||5}))
  };
  projects.unshift(project); persist(); toast("Storyboard saved in this browser.");
  renderProjects(); showView("projects");
});
function persist() { localStorage.setItem("motionzProjects", JSON.stringify(projects)); }
function updateStats() {
  $("#projectCount").textContent = projects.length;
  $("#sceneCount").textContent = projects.reduce((n,p)=>n+(p.scenes?.length||0),0);
}
function renderProjects() {
  const list = $("#projectList");
  if (!projects.length) {
    list.innerHTML = `<div class="empty-state"><div class="empty-symbol">▤</div><h3>No projects yet</h3><p>Your saved storyboards will appear here.</p><button class="outline-btn" data-view="studio">Create your first project</button></div>`;
  } else {
    list.innerHTML = projects.map(p => `<article class="project-row"><div><b>${escapeHtml(p.name)}</b><small>${new Date(p.createdAt).toLocaleDateString()} · ${p.scenes.length} scenes · ${p.ratio} · ${escapeHtml(p.style)}</small></div><button data-open="${p.id}">View storyboard ↗</button></article>`).join("");
  }
  updateStats();
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
$("#projectList").addEventListener("click", e => {
  const btn = e.target.closest("[data-open]"); if (!btn) return;
  const p = projects.find(x => x.id === btn.dataset.open); if (!p) return;
  const detail = p.scenes.map(s => `Scene ${s.id} · ${s.durationSeconds}s\n${s.narration}\nVisual: ${s.visual}`).join("\n\n");
  const w = window.open("", "_blank");
  if (w) {
    w.document.write(`<title>${escapeHtml(p.name)}</title><body style="font:16px Arial;background:#101710;color:#eaf1e9;padding:30px;max-width:850px;margin:auto"><h1>${escapeHtml(p.name)}</h1><p>${escapeHtml(p.ratio)} · ${escapeHtml(p.style)}</p><pre style="white-space:pre-wrap;line-height:1.7">${escapeHtml(detail)}</pre><p>This is a storyboard preview, not a rendered video.</p></body>`);
    w.document.close();
  } else toast("Allow pop-ups to open the storyboard.");
});
updateStats();
