import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  defaultTeacherName,
  MAX_NAME_CHARS,
  MAX_STORY_CHARS,
  StudentProfile,
} from '../profile/studentProfile';
import { DEFAULT_TEACHER_AVATAR } from '../profile/teacherAvatars';
import { HelpButton } from './HelpButton';
import { DragHandle } from './layout/DragHandle';
import { TeacherGallery } from './teacher/TeacherGallery';

interface ProfileDialogProps {
  profile: StudentProfile;
  onSave: (patch: Partial<StudentProfile>) => void;
  onClose: () => void;
}

/** Nome do professor e perfil do aluno. Cada campo é salvo ao sair dele e ao fechar a janela. */
export const ProfileDialog: React.FC<ProfileDialogProps> = ({ profile, onSave, onClose }) => {
  const [teacherName, setTeacherName] = useState(profile.teacherName);
  const [studentName, setStudentName] = useState(profile.studentName);
  const [story, setStory] = useState(profile.story);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const id = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const save = () => onSave({ teacherName, studentName, story });

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      data-popup=""
      className="help-dialog"
      onClose={(e) => {
        // O popup de ajuda fica dentro desta janela, e o fechamento dele também passa por aqui
        if (e.target !== e.currentTarget) return;
        save();
        onClose();
      }}
      // Espaço, setas e letras também são atalhos do player e dos jogos
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div className="flex max-h-[inherit] flex-col">
        <DragHandle className="flex shrink-0 items-center justify-between gap-3 py-3 pl-5 pr-3">
          <h2 id={`${id}-title`} className="flex items-center gap-1.5 text-base font-semibold">
            Professor e perfil
            <HelpButton title="Como o professor usa o perfil">
              <p>
                Em cada pergunta, o professor recebe o nome que você deu a ele, o seu nome, a sua história e as
                anotações. Com isso ele ajusta o nível, os exemplos e os exercícios.
              </p>
              <p>
                Quando você conta algo novo na conversa, ele anota aqui sozinho. Apague qualquer anotação que não
                quiser manter.
              </p>
              <h3>Aparência do professor</h3>
              <p>
                É só visual. O professor é o mesmo em todas e ensina qualquer estilo, seja qual for a escolhida.
              </p>
              <h3>Onde fica salvo</h3>
              <p>
                Só neste aparelho. Os textos seguem para o provedor de IA configurado junto com cada pergunta. Para
                levar o perfil a outro aparelho, use Exportar e Importar na Academia.
              </p>
            </HelpButton>
          </h2>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Fechar"
            title="Fechar"
            className="desk-btn shrink-0 desk-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </DragHandle>

        <div className="min-h-0 space-y-4 overflow-y-auto px-5 pb-4 text-[14px]">
          <TeacherGallery
            value={profile.teacherAvatar || DEFAULT_TEACHER_AVATAR}
            onChange={(teacherAvatar) => onSave({ teacherAvatar })}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-teacher`} className="mb-1 block text-[13px] font-medium desk-muted">
                Nome do professor
              </label>
              <input
                id={`${id}-teacher`}
                type="text"
                autoComplete="off"
                maxLength={MAX_NAME_CHARS}
                value={teacherName}
                onChange={(e) => setTeacherName(e.target.value)}
                onBlur={save}
                placeholder={defaultTeacherName(profile.teacherAvatar)}
                className="desk-input w-full px-3 py-2"
              />
            </div>
            <div>
              <label htmlFor={`${id}-student`} className="mb-1 block text-[13px] font-medium desk-muted">
                Seu nome
              </label>
              <input
                id={`${id}-student`}
                type="text"
                autoComplete="given-name"
                maxLength={MAX_NAME_CHARS}
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                onBlur={save}
                placeholder="Como quer ser chamado"
                className="desk-input w-full px-3 py-2"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-[13px] desk-muted">
              <label htmlFor={`${id}-story`} className="font-medium">
                Sua história
              </label>
              <span className="num text-[12px]">
                {story.length}/{MAX_STORY_CHARS}
              </span>
            </div>
            <textarea
              id={`${id}-story`}
              rows={7}
              maxLength={MAX_STORY_CHARS}
              value={story}
              onChange={(e) => setStory(e.target.value)}
              onBlur={save}
              placeholder="Há quanto tempo toca, qual é o seu baixo, de que estilos gosta, onde toca, o que quer aprender e quanto tempo tem por dia."
              className="desk-input block w-full resize-y px-3 py-2 leading-relaxed"
            />
          </div>

          <section aria-labelledby={`${id}-memories`}>
            <h3 id={`${id}-memories`} className="mb-1 text-[13px] font-medium desk-muted">
              O que o professor anotou
            </h3>
            {profile.memories.length === 0 ? (
              <p className="text-[13px] desk-dim">Nenhuma ainda.</p>
            ) : (
              <ul className="space-y-1.5">
                {profile.memories.map((fact) => (
                  <li key={fact} className="desk-card-muted flex items-center justify-between gap-2 py-1 pl-3 pr-1">
                    <span className="min-w-0 break-words">{fact}</span>
                    <button
                      type="button"
                      onClick={() => onSave({ memories: profile.memories.filter((m) => m !== fact) })}
                      aria-label={`Apagar anotação: ${fact}`}
                      title="Apagar anotação"
                      className="desk-btn shrink-0 desk-muted"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="flex items-center justify-between gap-3 border-t desk-border px-5 py-3">
          <p className="text-[12px] desk-muted">Salvo neste aparelho e enviado ao provedor de IA com as perguntas.</p>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="desk-btn-primary shrink-0 px-4 text-[13px] font-semibold"
          >
            Salvar
          </button>
        </div>
      </div>
    </dialog>
  );
};
