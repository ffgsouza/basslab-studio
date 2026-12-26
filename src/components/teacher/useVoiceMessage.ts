import { useCallback, useEffect, useRef, useState } from 'react';
import { AIConfigState } from '../../ai/aiClient';
import { transcribeAudio } from '../../ai/speechToText';
import { pauseForVoice } from '../../audio/voiceFocus';
import { loadVoiceDevice, MAX_VOICE_SEC, saveVoiceDevice, VoiceRecorder } from '../../audio/voiceRecorder';

export type VoicePhase =
  | 'idle'
  | 'starting'
  | 'recording'
  /** Áudio pronto e guardado: a gravação chegou ao limite ou a transcrição falhou. */
  | 'held'
  | 'transcribing';

interface VoiceMessageOptions {
  config: AIConfigState;
  /** Painel aberto. Fechar descarta a gravação. */
  active: boolean;
  onText: (text: string) => void;
  onError: (message: string | null) => void;
}

/** Mensagem falada para o professor: grava, transcreve e entrega o texto. */
export function useVoiceMessage(options: VoiceMessageOptions) {
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [recorder, setRecorder] = useState<VoiceRecorder | null>(null);
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });
  const recorderRef = useRef<VoiceRecorder | null>(null);
  const wavRef = useRef<ArrayBuffer | null>(null);
  /** Muda a cada início e descarte: o que terminar depois disso é ignorado. */
  const sessionRef = useRef(0);

  const takeRecorder = useCallback(() => {
    const current = recorderRef.current;
    recorderRef.current = null;
    setRecorder(null);
    return current;
  }, []);

  const cancel = useCallback(() => {
    sessionRef.current++;
    takeRecorder()?.cancel();
    wavRef.current = null;
    setPhase('idle');
  }, [takeRecorder]);

  const start = useCallback(
    async (deviceId = loadVoiceDevice()) => {
      cancel();
      const session = sessionRef.current;
      optionsRef.current.onError(null);
      setPhase('starting');
      pauseForVoice();
      try {
        const next = await VoiceRecorder.start(deviceId);
        if (session !== sessionRef.current) {
          next.cancel();
          return;
        }
        recorderRef.current = next;
        setRecorder(next);
        setPhase('recording');
      } catch (err) {
        if (session !== sessionRef.current) return;
        setPhase('idle');
        optionsRef.current.onError(err instanceof Error ? err.message : 'Não consegui abrir o microfone.');
      }
    },
    [cancel]
  );

  const chooseDevice = useCallback(
    (deviceId: string) => {
      saveVoiceDevice(deviceId);
      void start(deviceId);
    },
    [start]
  );

  /** Encerra a gravação e guarda o áudio. */
  const finish = useCallback(async (): Promise<boolean> => {
    const session = sessionRef.current;
    const current = takeRecorder();
    if (!current) return wavRef.current !== null;
    try {
      const wav = await current.stop();
      if (session !== sessionRef.current) return false;
      wavRef.current = wav;
      return true;
    } catch (err) {
      if (session === sessionRef.current) {
        setPhase('idle');
        optionsRef.current.onError(err instanceof Error ? err.message : 'Não consegui gravar o áudio.');
      }
      return false;
    }
  }, [takeRecorder]);

  const send = useCallback(async () => {
    const session = sessionRef.current;
    optionsRef.current.onError(null);
    setPhase('transcribing');
    if (!(await finish()) || !wavRef.current) return;
    try {
      const text = await transcribeAudio(optionsRef.current.config, wavRef.current);
      if (session !== sessionRef.current) return;
      wavRef.current = null;
      setPhase('idle');
      optionsRef.current.onText(text);
    } catch (err) {
      if (session !== sessionRef.current) return;
      setPhase('held');
      optionsRef.current.onError(
        err instanceof TypeError
          ? 'Sem conexão para enviar o áudio. Ele está guardado: tente de novo.'
          : err instanceof Error
            ? err.message
            : 'Não consegui transcrever o áudio.'
      );
    }
  }, [finish]);

  const holdAtLimit = useCallback(async () => {
    setPhase('transcribing');
    if (!(await finish())) return;
    setPhase('held');
    optionsRef.current.onError('Limite de 2 minutos: envie ou descarte o áudio.');
  }, [finish]);

  useEffect(() => {
    if (!recorder) return;
    const left = MAX_VOICE_SEC - recorder.elapsedSec();
    const timer = window.setTimeout(() => void holdAtLimit(), left * 1000);
    return () => window.clearTimeout(timer);
  }, [recorder, holdAtLimit]);

  const { active } = options;
  useEffect(() => {
    if (!active) return;
    return cancel;
  }, [active, cancel]);

  return { phase, recorder, start, chooseDevice, send, cancel };
}
