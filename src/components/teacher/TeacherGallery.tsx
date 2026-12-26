import React, { useId } from 'react';
import { TEACHER_AVATARS, TeacherAvatarId } from '../../profile/teacherAvatars';
import { TeacherAvatar } from './TeacherAvatar';

interface TeacherGalleryProps {
  value: TeacherAvatarId;
  onChange: (id: TeacherAvatarId) => void;
}

/** Escolha da aparência do professor. Os retratos daqui ficam parados. */
export const TeacherGallery: React.FC<TeacherGalleryProps> = ({ value, onChange }) => {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1 text-[13px] font-medium desk-muted">Aparência do professor</legend>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
        {TEACHER_AVATARS.map((avatar) => (
          <label key={avatar.id} className="relative cursor-pointer text-center text-[12px]">
            <input
              type="radio"
              name={name}
              value={avatar.id}
              checked={value === avatar.id}
              onChange={() => onChange(avatar.id)}
              aria-label={`${avatar.styleLabel}, ${avatar.gender === 'mulher' ? 'professora' : 'professor'}`}
              className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
            <TeacherAvatar
              id={avatar.id}
              className="aspect-square w-full rounded-xl outline-2 outline-offset-2 outline-transparent peer-checked:outline-[var(--accent)] peer-focus-visible:outline-4 peer-focus-visible:outline-[var(--accent)]"
            />
            <span className="mt-1.5 block truncate desk-muted peer-checked:font-semibold peer-checked:text-[var(--text)]">
              {avatar.styleLabel}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
};
