import { entries } from "../directory";
import { useNav } from "../nav";
import { useDiary } from "../store";
import { IconChevron } from "../icons";

export default function CardSaved({ keys, close }: { keys: string[]; close: () => void }) {
  const nav = useNav();
  const { program } = useDiary();
  const saved = new Set(keys);
  const items = entries(program!).filter(e => saved.has(e.contentKey));
  return <>
    <p className="ec-muted">Закладки хранятся на этом устройстве.</p>
    {items.map(e => <button type="button" key={e.id} className="ec-action"
      onClick={() => {
        close();
        if (nav.route.name === "libraryDetail" && nav.route.libraryId === e.id) return;
        nav.push({ name: "libraryDetail", libraryId: e.id });
      }}>
      {e.name}<IconChevron />
    </button>)}
  </>;
}
