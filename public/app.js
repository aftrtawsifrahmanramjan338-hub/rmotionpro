const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
let selectedRatio = "9:16";
let selectedStyle = "Bold Kinetic";
let audioUrl = null;
let projects = [];
try { projects = JSON.parse(localStorage.getItem("motionzProjects") || "[]"); } catch { projects = []; }
let editingProjectId = null;
function safeSave() {
  try { localStorage.setItem("motionzProjects", JSON.stringify(projects)); return true; }
  catch { toast("Browser storage is full. Export your projects and remove large data."); return false; }
}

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
$("#scriptInput").addEventListener("input", () => { $("#charCount").textContent = `${$("#scriptInput").value.length.toLocaleString()} / 12,000`; window.generatedScenes = null; });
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
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      const detail = data.error || `AI request failed (HTTP ${res.status}).`;
      throw new Error(detail);
    }
    const scenes = Array.isArray(data.result?.scenes) ? data.result.scenes : [];
    if (!scenes.length) throw new Error("AI did not return a scene list. Try a clearer prompt.");
    window.generatedScenes = scenes;
    toast(`${scenes.length} scenes generated with ${data.model || "Gemini"}. Build your storyboard to save.`);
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
function persist() { safeSave(); }
function updateStats() {
  $("#projectCount").textContent = projects.length;
  $("#sceneCount").textContent = projects.reduce((n,p)=>n+(p.scenes?.length||0),0);
}
function renderProjects() {
  const list = $("#projectList");
  if (!projects.length) {
    list.innerHTML = `<div class="empty-state"><div class="empty-symbol">▤</div><h3>No projects yet</h3><p>Your saved storyboards will appear here.</p><button class="outline-btn" data-view="studio">Create your first project</button></div>`;
  } else {
    list.innerHTML = projects.map(p => `<article class="project-row"><div><b>${escapeHtml(p.name)}</b><small>${new Date(p.createdAt).toLocaleDateString()} · ${(p.scenes||[]).length} scenes · ${escapeHtml(p.ratio||'9:16')} · ${escapeHtml(p.style||'')}</small></div><div class="project-actions"><button data-edit="${p.id}">Edit scenes</button><button data-export="${p.id}">Export JSON</button><button data-open="${p.id}">Preview ↗</button><button class="danger-btn" data-delete="${p.id}">Delete</button></div></article>`).join("");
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

function openSceneEditor(project) {
  editingProjectId = project.id;
  $("#sceneModalTitle").textContent = project.name;
  $("#sceneModalMeta").textContent = `${project.scenes.length} scenes · ${project.ratio} · ${project.style}`;
  renderSceneEditor(project.scenes);
  $("#sceneModal").classList.remove("hidden");
}
function renderSceneEditor(scenes) {
  $("#sceneEditorList").innerHTML = scenes.map((scene, index) => `<article class="scene-edit-card" data-scene-index="${index}"><div class="scene-edit-top"><b>SCENE ${index+1}</b><button class="danger-btn" data-remove-scene="${index}">Remove</button></div><label>Duration (seconds)<input class="text-input scene-duration" type="number" min="1" max="120" value="${Number(scene.durationSeconds)||5}"></label><label>Narration<textarea class="script-input scene-narration" rows="2">${escapeHtml(scene.narration||'')}</textarea></label><label>Visual direction<textarea class="script-input scene-visual" rows="2">${escapeHtml(scene.visual||'')}</textarea></label></article>`).join("");
}
function readEditedScenes() {
  return $$(".scene-edit-card").map((card, index) => ({id:index+1,durationSeconds:Math.max(1,Math.min(120,Number(card.querySelector('.scene-duration').value)||5)),narration:card.querySelector('.scene-narration').value.trim(),visual:card.querySelector('.scene-visual').value.trim()}));
}
function downloadText(filename, text, type='application/json') {
  const blob = new Blob([text], {type}); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href=url; a.download=filename; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$("#projectList").addEventListener("click", e => {
  const edit=e.target.closest('[data-edit]');
  if(edit){const p=projects.find(x=>x.id===edit.dataset.edit);if(p)openSceneEditor(p);return;}
  const del=e.target.closest('[data-delete]');
  if(del){if(!confirm('Delete this project?'))return;projects=projects.filter(x=>x.id!==del.dataset.delete);persist();renderProjects();toast('Project deleted.');return;}
  const exp=e.target.closest('[data-export]');
  if(exp){const p=projects.find(x=>x.id===exp.dataset.export);if(p)downloadText(`${(p.name||'motionz-project').replace(/[^a-z0-9-_]+/gi,'-')}.json`,JSON.stringify(p,null,2));return;}
});
$("#closeSceneModal").addEventListener('click',()=>$("#sceneModal").classList.add('hidden'));
$("#sceneModal").addEventListener('click',e=>{if(e.target.id==='sceneModal')$("#sceneModal").classList.add('hidden');});
$("#addSceneBtn").addEventListener('click',()=>{const p=projects.find(x=>x.id===editingProjectId);if(!p)return;const scenes=readEditedScenes();scenes.push({id:scenes.length+1,durationSeconds:5,narration:'',visual:''});renderSceneEditor(scenes);});
$("#sceneEditorList").addEventListener('click',e=>{const b=e.target.closest('[data-remove-scene]');if(!b)return;const scenes=readEditedScenes();scenes.splice(Number(b.dataset.removeScene),1);renderSceneEditor(scenes);});
$("#saveScenesBtn").addEventListener('click',()=>{const p=projects.find(x=>x.id===editingProjectId);if(!p)return;p.scenes=readEditedScenes();persist();$("#sceneModal").classList.add('hidden');renderProjects();updateStats();toast('Scene changes saved.');});

updateStats();
