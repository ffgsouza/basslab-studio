import { Vector3 } from 'three';
import { RestPose } from '../handRig';
import { DEFAULT_TEACHER_AVATAR, TeacherAvatarId } from '../../../profile/teacherAvatars';
import skeletons from './skeletons.json';

/** Esqueleto de um professor na pose original, sem precisar abrir o GLB. */
export function loadRest(teacher: TeacherAvatarId = DEFAULT_TEACHER_AVATAR): RestPose {
  return Object.fromEntries(
    Object.entries(skeletons[teacher] as Record<string, number[][]>).map(([name, [head, tail]]) => [
      name,
      { head: new Vector3().fromArray(head), tail: new Vector3().fromArray(tail) },
    ])
  );
}
