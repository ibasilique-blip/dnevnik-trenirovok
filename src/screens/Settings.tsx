import { useEffect, useRef, useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import { parseBackup, toBackup } from "../logic";
import { restoredLoad } from "../load-data";
import { IconChevron } from "../icons";
import type { BackupFile, LoadEntry } from "../types";
import "./extras.css";

type Change = { type: "restore"; backup: BackupFile; filename: string } | { type: "reset" };

function loadWarning(backup: BackupFile, current: LoadEntry[]) {
  if (backup.loadEntries !== undefined) {
    return `Заменим записи нагрузки. На устройстве — ${current.length}, в копии — ${backup.loadEntries.length}.`;
  }
  const removed = current.length - restoredLoad(backup, current).length;
  return "В копии нет раздела нагрузки. " + (removed
    ? `Занятия вне зала сохранятся. Удалим оценки отсутствующих в копии тренировок · ${removed}.`
    : "Все текущие занятия вне зала и оценки сохранятся.");
}

export function SettingsScreen() {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reading, setReading] = useState(false);
  const [change, setChange] = useState<Change | null>(null);
  const upload = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const supportsVibration = typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
  const seconds = program.restSeconds;

  useEffect(() => {
    if (change) dialog.current?.showModal();
    else dialog.current?.close();
  }, [change]);

  function exportFile() {
    const blob = new Blob([JSON.stringify(toBackup(program, diary.sessions, diary.loadEntries), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dnevnik-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function inspect(file: File) {
    setError("");
    setNotice("");
    setReading(true);
    try {
      const parsed = parseBackup(JSON.parse(await file.text()));
      if (!parsed.ok) return setError(parsed.error);
      const { program: plan, sessions } = parsed.data;
      if (!plan.workouts.length || !Array.isArray(plan.library) ||
          plan.workouts.some(w => w.slots.some(s => !s || typeof s.name !== "string" || !Number.isInteger(s.sets) || s.sets < 1)) ||
          sessions.some(s => !Array.isArray(s.exercises) || !Array.isArray(s.queue))) {
        return setError("Копия неполная. Выберите другой файл дневника.");
      }
      setChange({ type: "restore", backup: parsed.data, filename: file.name });
    } catch {
      setError("Не удалось прочитать копию. Выберите файл JSON из дневника.");
    } finally {
      setReading(false);
    }
  }

  function apply() {
    if (!change) return;
    if (change.type === "restore") {
      diary.importBackup(change.backup);
      setNotice("Дневник восстановлен из копии.");
    } else {
      diary.resetPlan();
      setNotice("Исходный план восстановлен.");
    }
    setChange(null);
    setError("");
  }

  return (
    <div className="preferences">
      <h1 className="display">Настройки</h1>
      <h2 className="section-title" id="rest-title">Отдых между подходами</h2>
      <div className="time-setting" role="group" aria-labelledby="rest-title">
        <button type="button" className="btn-ghost" aria-label="Уменьшить отдых на 15 секунд" disabled={seconds <= 15}
          onClick={() => diary.patchProgram(p => ({ ...p, restSeconds: Math.max(15, p.restSeconds - 15) }))}>−15 с</button>
        <output aria-label="Длительность отдыха">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</output>
        <button type="button" className="btn-ghost" aria-label="Увеличить отдых на 15 секунд"
          onClick={() => diary.patchProgram(p => ({ ...p, restSeconds: p.restSeconds + 15 }))}>+15 с</button>
      </div>
      <label className="pref-control">
        Звук таймера
        <input type="checkbox" role="switch" checked={program.sound}
          onChange={() => diary.patchProgram(p => ({ ...p, sound: !p.sound }))} />
      </label>
      <label className="pref-control">
        <span>Вибрация{!supportsVibration && <small>Недоступна в этом браузере</small>}</span>
        <input type="checkbox" role="switch" disabled={!supportsVibration} checked={supportsVibration && program.vibrate}
          onChange={() => diary.patchProgram(p => ({ ...p, vibrate: !p.vibrate }))} />
      </label>

      <h2 className="section-title">Данные дневника</h2>
      <p className="hint">Записи хранятся в этом браузере. Для переноса на другое устройство скачайте копию.</p>
      <button type="button" className="row-btn" onClick={() => nav.push({ name: "history" })}>
        <span>История тренировок</span>
        <span className="pref-total">{diary.sessions.filter(s => s.status === "done").length}<IconChevron width={18} height={18} /></span>
      </button>
      <input ref={upload} type="file" accept="application/json,.json" hidden
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void inspect(file);
        }} />
      <button type="button" className="row-btn" disabled={reading} onClick={() => upload.current?.click()}>
        <span>{reading ? "Проверяем файл…" : "Восстановить из копии"}</span>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 19v-7a2 2 0 0 1 2-2h4l2-3h8a2 2 0 0 1 2 2v10zM3 16V6a2 2 0 0 1 2-2h4l3 3" />
        </svg>
      </button>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="button" className="row-btn" onClick={() => setChange({ type: "reset" })}>
        <span>Вернуть исходный план</span>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 4v6h6M4 10a8 8 0 1 1 1.3 7" />
        </svg>
      </button>
      {notice && <p role="status" className="hint">{notice}</p>}
      <details className="fold">
        <summary>Как добавить на экран «Домой»</summary>
        <div className="body">
          <p className="hint">В Safari нажмите «Поделиться» и выберите «На экран „Домой“». В первый раз откройте дневник с подключением к интернету.</p>
        </div>
      </details>
      <div className="dock over-tabs">
        <button type="button" className="btn-primary" onClick={exportFile}>Скачать копию</button>
      </div>

      <dialog ref={dialog} className="pref-confirm" aria-labelledby="pref-question" aria-describedby="pref-warning"
        onCancel={() => setChange(null)}>
        {change && <>
          <h2 id="pref-question">{change.type === "restore" ? "Заменить данные дневника?" : "Вернуть исходный план?"}</h2>
          {change.type === "restore" && <p className="hint">{change.filename}<br />
            Завершено тренировок в копии · {change.backup.sessions.filter(s => s.status === "done").length}</p>}
          <p id="pref-warning">{change.type === "restore"
            ? <>Файл заменит программу, настройки и историю тренировок в зале.
              {diary.active && " Текущая тренировка тоже будет заменена."}<br />
              {loadWarning(change.backup, diary.loadEntries)}</>
            : "Веса и упражнения вернутся к исходным. Добавленные упражнения исчезнут из плана. История и заметки к исходным упражнениям сохранятся."}</p>
          <div className="row">
            <button type="button" className="btn-ghost" onClick={() => setChange(null)}>Отмена</button>
            <button type="button" className="btn-danger" onClick={apply}>
              {change.type === "restore" ? "Заменить данные" : "Вернуть план"}
            </button>
          </div>
        </>}
      </dialog>
    </div>
  );
}
