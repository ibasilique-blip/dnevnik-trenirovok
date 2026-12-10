import { useDiary } from "../store";
import { useNav } from "../nav";
import { formatRepRange } from "../logic";

export function LibraryScreen() {
  const diary = useDiary();
  const nav = useNav();
  const program = diary.program!;
  return (
    <div>
      <h1 className="display">Проба</h1>
      {program.library.map((item) => (
        <button key={item.id} type="button" className="row-btn" onClick={() => nav.push({ name: "libraryDetail", libraryId: item.id })}>
          <span>
            <strong>{item.name}</strong>
            <small>
              {item.sets} × {formatRepRange(item)}
              {item.unilateral ? " · сторона" : ""}
            </small>
          </span>
        </button>
      ))}
    </div>
  );
}
