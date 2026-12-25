import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, LogIn, LogOut } from 'lucide-react';
import { ChatGPTStatus, getChatGPTStatus, logoutChatGPT } from '../ai/aiClient';

/** Login com a conta do ChatGPT. Só funciona no app aberto pelo próprio PC (npm run local). */
export const ChatGPTAccountBox: React.FC = () => {
  // undefined = consultando; null = este endereço não tem o login local
  const [status, setStatus] = useState<ChatGPTStatus | null | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(() => {
    void getChatGPTStatus().then(setStatus);
  }, []);

  useEffect(() => {
    refresh();
    // O login acontece em outra aba: confere de novo quando a pessoa volta para o app.
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refresh]);

  const handleLogout = async () => {
    try {
      const revoked = await logoutChatGPT();
      setNotice(
        revoked
          ? null
          : 'Saiu neste computador, mas a OpenAI não confirmou o encerramento. Remova o BassLab nas configurações do ChatGPT.'
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Falha ao sair da conta.');
    }
    refresh();
  };

  if (status === undefined) {
    return <p className="text-[11px] desk-muted">Verificando a conta do ChatGPT…</p>;
  }

  if (status === null) {
    return (
      <div className="desk-card-muted p-3 text-xs space-y-1">
        <p className="font-medium">Disponível só no app aberto pelo seu computador.</p>
        <p className="desk-muted">
          A OpenAI exige que a conta fique na sua máquina, não em um site publicado. No PC, na pasta do
          projeto, rode <code className="font-mono">npm run local</code> e entre por lá.
        </p>
      </div>
    );
  }

  return (
    <div className="desk-card-muted p-3 text-xs space-y-2">
      {status.connected ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            Usando o plano do ChatGPT{status.email && <strong> ({status.email})</strong>}
          </span>
          <div className="flex flex-wrap gap-2">
            <a
              href="https://chatgpt.com/settings/usage"
              target="_blank"
              rel="noreferrer"
              className="desk-btn inline-flex items-center gap-1 px-2.5 py-1"
            >
              Gerenciar uso
              <ExternalLink className="h-3 w-3" />
            </a>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="desk-btn inline-flex items-center gap-1 px-2.5 py-1"
            >
              <LogOut className="h-3 w-3" />
              Sair
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/chatgpt/login"
            target="_blank"
            rel="noreferrer"
            className="desk-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 font-semibold"
          >
            <LogIn className="h-3.5 w-3.5" />
            Continuar com o ChatGPT
          </a>
          {status.canReconnect && (
            <a
              href="/api/chatgpt/login?outra-conta"
              target="_blank"
              rel="noreferrer"
              className="desk-btn px-2.5 py-1.5"
            >
              Usar outra conta
            </a>
          )}
        </div>
      )}
      {notice && <p style={{ color: 'var(--warning)' }}>{notice}</p>}
    </div>
  );
};
