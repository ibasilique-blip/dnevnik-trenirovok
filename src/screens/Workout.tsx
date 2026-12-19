import {useDiary} from "../store";
import {useNav} from "../nav";
import {createSession} from "../logic";
import {TopBar} from "../parts";
import {Plan} from "./Home";

export function WorkoutScreen({workoutId}:{workoutId:string}) {
  const diary = useDiary();
  const nav = useNav();
  const workout = diary.program!.workouts.find(w=>w.id===workoutId);
  if (!workout) return <TopBar title="Нет тренировки" onBack={nav.pop}/>;
  const current = diary.active?.workoutId === workoutId;
  const session = current ? diary.active! : createSession(diary.program!,workoutId,"preview");
  return <div><TopBar title={workout.name} onBack={nav.pop}/>
    <Plan session={session} workout={workout} live={current}/>
    <div className="dock"><button type="button" className="btn-primary" disabled={!diary.active && !session.queue.length}
      onClick={()=>{if(!diary.active)diary.startWorkout(workoutId);nav.push({name:"session"})}}>
      {diary.active ? "Продолжить · " + diary.active.workoutName : "Начать тренировку"}
    </button></div>
  </div>;
}
