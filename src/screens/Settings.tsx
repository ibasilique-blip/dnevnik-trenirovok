import { useState } from "react";
import { useDiary } from "../store";
import { useNav } from "../nav";
import { parseBackup, toBackup } from "../logic";
import type { BackupFile } from "../types";

export function SettingsScreen() {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  const [error, setError] = useState("");
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [resetArmed, setResetArmed] = useState(false);

  function exportFile() {
    const blob = new Blob([JSON.stringify(toBackup(program, diary.sessions), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dnevnik-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <h1 className="display">Ещё</h1>
      <h2 className="section-title">Отдых</h2>
      <div className="weight-row">
        <button type="button" className="round" aria-label="Меньше" onClick={() => diary.patchProgram((p) => ({ ...p, restSeconds: Math.max(15, p.restSeconds - 15) }))}>
          −
        </button>
        <div className="field field-lg" style={{ display: "grid", placeItems: "center" }}>
          {program.restSeconds} с
        </div>
        <button type="button" className="round" aria-label="Больше" onClick={() => diary.patchProgram((p) => ({ ...p, restSeconds: p.restSeconds + 15 }))}>
          +
        </button>
      </div>
      <label className="check">
        <input type="checkbox" checked={program.sound} onChange={() => diary.patchProgram((p) => ({ ...p, sound: !p.sound }))} />
        Звук в конце отдыха
      </label>
      <label className="check">
        <input type="checkbox" checked={program.vibrate} onChange={() => diary.patchProgram((p) => ({ ...p, vibrate: !p.vibrate }))} />
        Вибрация, если телефон умеет
      </label>
      <h2 className="section-title">История</h2>
      <button type="button" className="row-btn" onClick={() => nav.push({ name: "history" })}>
        <span>
          <strong>Все тренировки</strong>
          <small>{diary.sessions.filter((s) => s.status === "done").length} записей</small>
        </span>
      </button>
      <h2 className="section-title">Копия</h2>
      <p className="hint">Файл JSON со всей программой и историей. Его можно вернуть на этот или другой телефон.</p>
      <button type="button" className="btn-primary" onClick={exportFile}>
        Скачать копию
      </button>
      <label className="btn-ghost" style={{ width: "100%", marginTop: 8 }}>
        Загрузить копию
        <input
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            try {
              const parsed = parseBackup(JSON.parse(await file.text()));
              if (!parsed.ok) setError(parsed.error);
              else {
                setError("");
                setPending(parsed.data);
              }
            } catch {
              setError("Не получилось прочитать файл.");
            }
          }}
        />
      </label>
      {error && <p className="error">{error}</p>}
      {pending && (
        <div className="banner">
          <strong>Заменить данные на телефоне?</strong>
          <p className="hint">Текущая программа и история будут стёрты и заменены файлом.</p>
          <div className="row">
            <button
              type="button"
              className="btn-tiny"
              onClick={() => {
                diary.importBackup(pending);
                setPending(null);
              }}
            >
              Заменить
            </button>
            <button type="button" className="btn-tiny" onClick={() => setPending(null)}>
              Отмена
            </button>
          </div>
        </div>
      )}
      <h2 className="section-title">Программа тренера</h2>
      {!resetArmed ? (
        <button type="button" className="btn-ghost" style={{ width: "100%" }} onClick={() => setResetArmed(true)}>
          Вернуть схему и веса тренера
        </button>
      ) : (
        <div className="banner">
          <strong>Вернуть исходные веса и упражнения?</strong>
          <p className="hint">История подходов останется. Упражнения, которые вы добавили сами, пропадут из списка. Заметки и ссылки на видео сохранятся.</p>
          <div className="row">
            <button
              type="button"
              className="btn-tiny"
              onClick={() => {
                diary.resetPlan();
                setResetArmed(false);
              }}
            >
              Вернуть
            </button>
            <button type="button" className="btn-tiny" onClick={() => setResetArmed(false)}>
              Отмена
            </button>
          </div>
        </div>
      )}
      <h2 className="section-title">На экран «Домой»</h2>
      <p className="hint">
        В Safari на iPhone нажмите «Поделиться», затем «На экран Домой». Откройте иконку «Дневник» один раз при сети — после этого тренировки открываются без интернета.
      </p>
    </div>
  );
}
