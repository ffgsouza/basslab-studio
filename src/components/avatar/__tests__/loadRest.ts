import { Vector3 } from 'three';
import { RestPose } from '../handRig';
import model from './skeleton.json';

/** Esqueleto do modelo na pose original, sem precisar abrir o GLB. */
export function loadRest(): RestPose {
  return Object.fromEntries(
    Object.entries(model as Record<string, number[][]>).map(([name, [head, tail]]) => [
      name,
      { head: new Vector3().fromArray(head), tail: new Vector3().fromArray(tail) },
    ])
  );
}
