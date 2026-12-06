const $ = id => document.getElementById(id);
let mode = "reflex", reflexState = "idle", readyAt = 0, reflexTimer = null;
let sequence = [], playerSequence = [], level = 0, accepting = false, gameEnded = false;

document.querySelectorAll(".mode-tab").forEach(button => button.addEventListener("click", () => {
  mode = button.dataset.mode;
  document.querySelectorAll(".mode-tab").forEach(b => b.classList.toggle("selected", b === button));
  $("reflex-game").classList.toggle("hidden", mode !== "reflex");
  $("memory-game").classList.toggle("hidden", mode !== "memory");
}));

function showReaction(state, title, sub) {
  const zone = $("reaction-zone");
  zone.className = `reaction-zone ${state}`;
  $("reaction-title").textContent = title;
  $("reaction-sub").textContent = sub;
  zone.querySelector(".reaction-emoji").textContent = ({waiting:"⌛",ready:"⚡",early:"✋",done:"🏁"})[state];
}
function startReflex() {
  clearTimeout(reflexTimer);
  reflexState = "waiting";
  $("reaction-result").textContent = "—";
  $("reflex-message").textContent = "Aguarde o sinal verde...";
  $("start-reflex").disabled = true;
  showReaction("waiting", "Espere...", "Não clique ainda!");
  reflexTimer = setTimeout(() => {
    if (reflexState !== "waiting") return;
    reflexState = "ready";
    readyAt = performance.now();
    showReaction("ready", "JÁ!", "Clique aqui ou aperte a barra de espaço!");
  }, 1600 + Math.random() * 3400);
}
async function reactionClick() {
  if (reflexState === "waiting") {
    clearTimeout(reflexTimer);
    reflexState = "idle";
    showReaction("early", "Muito cedo!", "Você clicou antes do sinal. Tente novamente.");
    $("reflex-message").textContent = "Ops! Espere a tela ficar verde.";
    $("start-reflex").disabled = false;
  } else if (reflexState === "ready") {
    const ms = Math.round(performance.now() - readyAt);
    reflexState = "idle";
    $("reaction-result").textContent = `${ms} ms`;
    $("reflex-message").textContent = "Resultado registrado no ranking!";
    showReaction("done", `${ms} ms`, "Esse foi seu tempo de reação.");
    $("start-reflex").disabled = false;
    await submitScore("reflex", ms);
  }
}
$("start-reflex").addEventListener("click", startReflex);
$("reaction-zone").addEventListener("click", reactionClick);
document.addEventListener("keydown", e => {
  if (e.code === "Space" && mode === "reflex" && !e.repeat) {
    e.preventDefault();
    reactionClick();
  }
});

const pads = [...document.querySelectorAll(".pad")];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function flash(index, duration=420) {
  pads[index].classList.add("lit");
  await sleep(duration);
  pads[index].classList.remove("lit");
  await sleep(140);
}
async function showSequence() {
  accepting = false;
  $("memory-message").textContent = "Observe as cores...";
  await sleep(450);
  for (const color of sequence) await flash(color, Math.max(170, 420 - level * 10));
  playerSequence = [];
  accepting = true;
  $("memory-message").textContent = "Sua vez! Repita a sequência.";
}
async function nextLevel() {
  level++;
  sequence.push(Math.floor(Math.random() * 4));
  $("level").textContent = level;
  $("best-level").textContent = level;
  $("sequence-count").textContent = sequence.length;
  await showSequence();
}
function startMemory() {
  sequence = []; playerSequence = []; level = 0; gameEnded = false; accepting = false;
  $("level").textContent = "0"; $("sequence-count").textContent = "0";
  $("memory-message").textContent = "Prepare-se...";
  $("start-memory").disabled = true;
  nextLevel();
}
pads.forEach(pad => pad.addEventListener("click", async () => {
  if (!accepting || gameEnded || mode !== "memory") return;
  accepting = false;
  const chosen = Number(pad.dataset.color);
  await flash(chosen, 140);
  playerSequence.push(chosen);
  const index = playerSequence.length - 1;
  if (playerSequence[index] !== sequence[index]) {
    gameEnded = true;
    $("memory-message").textContent = `Fim de jogo! Você chegou ao nível ${level}.`;
    $("start-memory").disabled = false;
    await submitScore("memory", level);
    return;
  }
  if (playerSequence.length === sequence.length) {
    $("memory-message").textContent = "Muito bem! Próximo nível...";
    await sleep(650);
    nextLevel();
  } else {
    accepting = true;
  }
}));
$("start-memory").addEventListener("click", startMemory);

async function submitScore(gameMode, value) {
  try {
    const response = await fetch("/api/score", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({mode:gameMode, value})
    });
    if (response.status === 401) { window.location.href = "/entrar"; return; }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Não foi possível salvar.");
    loadRanking();
  } catch (error) {
    if (gameMode === "reflex") $("reflex-message").textContent = error.message;
    else $("memory-message").textContent = error.message;
  }
}

async function loadRanking() {
  const rankMode = $("rank-mode").value;
  const turno = $("rank-turno").value;
  const serie = $("rank-serie").value;
  $("rank-score-heading").textContent = rankMode === "reflex" ? "Tempo (menor é melhor)" : "Nível (maior é melhor)";
  const list = $("ranking-list");
  list.innerHTML = '<li class="rank-empty">Carregando...</li>';
  try {
    const response = await fetch(`/api/ranking?mode=${rankMode}&turno=${encodeURIComponent(turno)}&serie=${encodeURIComponent(serie)}`);
    const rows = await response.json();
    if (!response.ok) throw new Error(rows.error || "Erro ao carregar ranking.");
    list.innerHTML = "";
    if (!rows.length) {
      list.innerHTML = '<li class="rank-empty">Ainda não há resultados para esta turma.</li>';
      return;
    }
    rows.forEach((row, i) => {
      const li = document.createElement("li");
      const left = document.createElement("span");
      left.className = "rank-name";
      const pos = document.createElement("span");
      pos.className = "rank-number";
      pos.textContent = i + 1;
      const name = document.createElement("span");
      name.textContent = row.nome;
      left.append(pos, name);
      const value = document.createElement("strong");
      value.className = "rank-value";
      value.textContent = rankMode === "reflex" ? `${row.value} ms` : `Nível ${row.value}`;
      li.append(left, value);
      list.append(li);
    });
  } catch {
    list.innerHTML = '<li class="rank-empty">Não foi possível carregar o ranking.</li>';
  }
}
["rank-mode","rank-turno","rank-serie"].forEach(id => $(id).addEventListener("change", loadRanking));
$("refresh-ranking").addEventListener("click", loadRanking);
loadRanking();
