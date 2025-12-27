import { useEffect, useMemo, useRef, useState } from "react";
import "./styles.css";

const DEFAULT_FOCUS_MIN = 25;
const DEFAULT_BREAK_MIN = 5;

const LS_THEME = "pomo_theme_v5";
const LS_SETTINGS = "pomo_settings_v5";
const LS_TASKS = "pomo_tasks_v5";
const LS_ACTIVE_TASK = "pomo_active_task_v1";

const pad = (n) => String(n).padStart(2, "0");
const formatMMSS = (sec) => `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`;
const safeParse = (v, fallback) => {
  try {
    return JSON.parse(v);
  } catch {
    return fallback;
  }
};
const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = 880;
    g.gain.value = 0.05;
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.12);
    o.onended = () => ctx.close();
  } catch { }
}

function Ring({ progress, size = 260, stroke = 14 }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  const dash = c * (1 - p);

  return (
    <svg width={size} height={size} className="ring" role="img" aria-label="İlerleme halkası">
      <circle className="ringTrack" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
      <circle
        className="ringFill"
        cx={size / 2}
        cy={size / 2}
        r={r}
        strokeWidth={stroke}
        strokeDasharray={c}
        strokeDashoffset={dash}
      />
    </svg>
  );
}

export default function App() {
  // Theme
  const [theme, setTheme] = useState(() => localStorage.getItem(LS_THEME) || "night");
  useEffect(() => localStorage.setItem(LS_THEME, theme), [theme]);

  // Settings
  const savedSettings = safeParse(localStorage.getItem(LS_SETTINGS), null);
  const [focusMin, setFocusMin] = useState(savedSettings?.focusMin ?? DEFAULT_FOCUS_MIN);
  const [breakMin, setBreakMin] = useState(savedSettings?.breakMin ?? DEFAULT_BREAK_MIN);
  useEffect(() => localStorage.setItem(LS_SETTINGS, JSON.stringify({ focusMin, breakMin })), [focusMin, breakMin]);

  // Mode & Timer
  const [mode, setMode] = useState("focus"); // focus | break
  const [running, setRunning] = useState(false);
  const intervalRef = useRef(null);

  const totalSeconds = useMemo(() => (mode === "focus" ? focusMin : breakMin) * 60, [mode, focusMin, breakMin]);
  const [secondsLeft, setSecondsLeft] = useState(totalSeconds);

  // ✅ Pause reset bug fix: only reset when totalSeconds changes and NOT running
  useEffect(() => {
    if (!running) setSecondsLeft(totalSeconds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalSeconds]);

  // Tasks (+ pomos)
  const [tasks, setTasks] = useState(() => {
    const v = safeParse(localStorage.getItem(LS_TASKS), []);
    const arr = Array.isArray(v) ? v : [];
    // eski kayıtlar varsa pomos alanını ekle
    return arr.map((t) => ({ ...t, pomos: Number.isFinite(t.pomos) ? t.pomos : 0 }));
  });
  useEffect(() => localStorage.setItem(LS_TASKS, JSON.stringify(tasks)), [tasks]);
  const [taskText, setTaskText] = useState("");

  // Active task
  const [activeTaskId, setActiveTaskId] = useState(() => localStorage.getItem(LS_ACTIVE_TASK) || "");
  useEffect(() => localStorage.setItem(LS_ACTIVE_TASK, activeTaskId || ""), [activeTaskId]);

  const activeTask = useMemo(() => tasks.find((t) => t.id === activeTaskId) || null, [tasks, activeTaskId]);

  // Active task deleted? clear
  useEffect(() => {
    if (!activeTaskId) return;
    const exists = tasks.some((t) => t.id === activeTaskId);
    if (!exists) setActiveTaskId("");
  }, [tasks, activeTaskId]);

  // Toast
  const [toast, setToast] = useState(null);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 1700);
    return () => clearTimeout(t);
  }, [toast]);

  // Title
  useEffect(() => {
    document.title = `${formatMMSS(secondsLeft)} • ${mode === "focus" ? "Çalışma" : "Mola"} — Pomodoro`;
  }, [secondsLeft, mode]);

  // Tick
  useEffect(() => {
    if (!running) return;

    intervalRef.current = setInterval(() => {
      setSecondsLeft((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);

    return () => clearInterval(intervalRef.current);
  }, [running]);

  // Finished
  useEffect(() => {
    if (!running) return;
    if (secondsLeft !== 0) return;

    clearInterval(intervalRef.current);
    setRunning(false);

    if (mode === "focus") {
      // ✅ Aktif görev pomodoro +1
      if (activeTaskId) {
        setTasks((prev) =>
          prev.map((t) => (t.id === activeTaskId ? { ...t, pomos: (t.pomos || 0) + 1 } : t))
        );
        setToast("✅ Pomodoro tamamlandı (göreve eklendi)");
      } else {
        setToast("✅ Pomodoro tamamlandı");
      }
    } else {
      setToast("☕ Mola bitti");
    }

    beep();
    setMode((m) => (m === "focus" ? "break" : "focus"));
  }, [secondsLeft, running, mode, activeTaskId]);

  // Keyboard
  useEffect(() => {
    function onKeyDown(e) {
      const el = e.target;
      const typing = el?.closest?.("input, textarea, [contenteditable='true']") != null;

      if (e.code === "Space") {
        if (typing) return;
        e.preventDefault();
        e.stopPropagation();
        setRunning((r) => !r);
        return;
      }
      const k = (e.key || "").toLowerCase();
      if (typing) return;

      if (k === "r") {
        e.preventDefault();
        e.stopPropagation();
        reset();
      }
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [totalSeconds]);

  function reset() {
    setRunning(false);
    setSecondsLeft(totalSeconds);
  }

  function switchMode(next) {
    setRunning(false);
    setMode(next);
  }

  function addTask() {
    const t = taskText.trim();
    if (!t) return;
    const newTask = { id: uid(), text: t, done: false, pomos: 0 };
    setTasks((prev) => [newTask, ...prev]);
    setTaskText("");
    if (!activeTaskId) setActiveTaskId(newTask.id);
  }

  function toggleTask(id) {
    setTasks((prev) => prev.map((x) => (x.id === id ? { ...x, done: !x.done } : x)));
  }

  function deleteTask(id) {
    setTasks((prev) => prev.filter((x) => x.id !== id));
    if (id === activeTaskId) setActiveTaskId("");
  }

  function selectActiveTask(id) {
    setActiveTaskId(id);
    setToast("🎯 Aktif görev seçildi");
  }

  // Optional: görev pomodorosunu sıfırla
  function resetTaskPomos(id) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, pomos: 0 } : t)));
    setToast("↩️ Görev sayacı sıfırlandı");
  }

  const ringProgress = totalSeconds ? 1 - secondsLeft / totalSeconds : 0;

  return (
    <div className={`app ${theme === "night" ? "theme-night" : "theme-day"}`}>
      {toast ? <div className="toast">{toast}</div> : null}

      <div className="topbar">
        <div className="brand">POMODORO</div>
        <button className="themeToggle" onClick={() => setTheme((t) => (t === "day" ? "night" : "day"))}>
          {theme === "day" ? "☀️ Gündüz" : "🌙 Gece"}
        </button>
      </div>

      <div className="board">
        {/* SOL: Görevler */}
        <aside className="panel">
          <div className="panelTitle">GÖREVLER</div>

          <div className="taskAdd">
            <input
              value={taskText}
              onChange={(e) => setTaskText(e.target.value)}
              placeholder="Yeni görev ekle..."
              onKeyDown={(e) => e.key === "Enter" && addTask()}
            />
            <button className="btn" onClick={addTask}>
              Ekle
            </button>
          </div>

          <div className="taskList">
            {tasks.length === 0 ? (
              <div className="empty">Henüz görev yok.</div>
            ) : (
              tasks.map((t) => {
                const isActive = t.id === activeTaskId;
                return (
                  <div
                    key={t.id}
                    className={`taskItem ${t.done ? "done" : ""} ${isActive ? "active" : ""}`}
                    onClick={() => selectActiveTask(t.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && selectActiveTask(t.id)}
                    title="Aktif yapmak için tıkla"
                  >
                    <button
                      className={`check ${t.done ? "on" : ""}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleTask(t.id);
                      }}
                      title="Tamamla"
                    >
                      {t.done ? "✓" : ""}
                    </button>

                    <div className="taskText">
                      {t.text}
                      {isActive ? <span className="badgeActive">Aktif</span> : null}
                    </div>

                    {/* ✅ görev pomodoro sayacı */}
                    <button
                      className="pomoCount"
                      onClick={(e) => {
                        e.stopPropagation();
                        resetTaskPomos(t.id);
                      }}
                      title="Görev pomodoro sayacını sıfırla"
                    >
                      {t.pomos || 0}
                    </button>

                    <button
                      className="del"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteTask(t.id);
                      }}
                      title="Sil"
                    >
                      ✕
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* ORTA: Sayaç */}
        <main className="center">
          <div className="centerHead">
            <div className="centerTitle">{mode === "focus" ? "ÇALIŞMA" : "MOLA"}</div>

            <div className="modeTabs">
              <button className={mode === "focus" ? "tab on" : "tab"} onClick={() => switchMode("focus")}>
                Çalışma
              </button>
              <button className={mode === "break" ? "tab on" : "tab"} onClick={() => switchMode("break")}>
                Mola
              </button>
            </div>
          </div>

          <div className="ringWrap">
            <Ring progress={ringProgress} />
            <div className="timeOverlay">
              <div className="timeBig">{formatMMSS(secondsLeft)}</div>
              <div className="timeSub">{mode === "focus" ? `${focusMin} dk odak` : `${breakMin} dk mola`}</div>
            </div>
          </div>

          <div className="activeTaskLine">
            Aktif görev: <b>{activeTask ? activeTask.text : "Seçilmedi"}</b>
            {activeTask ? (
              <span className="activeTaskPomos"> • Bu görev: <b>{activeTask.pomos || 0}</b> pomodoro</span>
            ) : null}
          </div>

          <div className="controls">
            <button className="btnPrimary" onClick={() => setRunning((r) => !r)}>
              {running ? "Duraklat" : "Başlat"}
            </button>
            <button className="btnGhost" onClick={reset}>
              Sıfırla
            </button>
          </div>

          <div className="hint">
            Kısayollar: <b>Space</b> başlat/duraklat • <b>R</b> sıfırla
          </div>
        </main>

        {/* SAĞ: Ayarlar */}
        <aside className="panel">
          <div className="panelTitle">AYARLAR</div>

          <div className="settingsBox">
            <div className="field">
              <label>Çalışma Süresi (dk)</label>
              <input
                type="number"
                min="1"
                max="180"
                value={focusMin}
                onChange={(e) => {
                  const v = Number(e.target.value || 1);
                  setFocusMin(v);
                  if (mode === "focus") setRunning(false);
                }}
              />
            </div>

            <div className="field">
              <label>Mola Süresi (dk)</label>
              <input
                type="number"
                min="1"
                max="60"
                value={breakMin}
                onChange={(e) => {
                  const v = Number(e.target.value || 1);
                  setBreakMin(v);
                  if (mode === "break") setRunning(false);
                }}
              />
            </div>

            <div className="miniNote">Süre bitince otomatik olarak diğer moda geçer.</div>
          </div>
        </aside>
      </div>
    </div>
  );
}
