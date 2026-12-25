import React, { useRef, useState } from 'react';
import { fitSidePanels, HANDLE_PX, loadSplit, MAIN_MIN_PX, saveSplit } from '../../layout/splitSizes';
import { useElementSize } from '../../layout/useElementSize';
import { SplitHandle } from './SplitHandle';

const LIBRARY = { id: 'library', initial: 264, min: 200, max: 480 };
const AGENT = { id: 'agent', initial: 390, min: 300, max: 640 };

interface WorkspaceLayoutProps {
  nav: React.ReactNode;
  library: React.ReactNode;
  libraryOpen: boolean;
  agent: React.ReactNode;
  agentOpen: boolean;
  children: React.ReactNode;
}

/**
 * Trilho, Biblioteca, área de estudo e Professor IA. As larguras ficam aqui, e não no App,
 * para o arraste não redesenhar a tela inteira. Os painéis leem --library-w e --agent-w.
 */
export const WorkspaceLayout: React.FC<WorkspaceLayoutProps> = ({
  nav,
  library,
  libraryOpen,
  agent,
  agentOpen,
  children,
}) => {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const { width: available } = useElementSize(rowRef);
  const [libraryWidth, setLibraryWidth] = useState(() => loadSplit(LIBRARY.id) ?? LIBRARY.initial);
  const [agentWidth, setAgentWidth] = useState(() => loadSplit(AGENT.id) ?? AGENT.initial);

  const fitted = fitSidePanels(
    available,
    { open: libraryOpen, width: libraryWidth, min: LIBRARY.min },
    { open: agentOpen, width: agentWidth, min: AGENT.min }
  );
  const room = available - MAIN_MIN_PX - (libraryOpen ? HANDLE_PX : 0) - (agentOpen ? HANDLE_PX : 0);

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      {nav}
      <div
        ref={rowRef}
        className="flex min-w-0 flex-1 overflow-hidden"
        style={{ '--library-w': `${fitted.library}px`, '--agent-w': `${fitted.agent}px` } as React.CSSProperties}
      >
        {library}
        {libraryOpen && (
          <SplitHandle
            className="max-lg:hidden"
            label="Largura da Biblioteca"
            value={fitted.library}
            min={LIBRARY.min}
            max={Math.min(LIBRARY.max, room - (agentOpen ? fitted.agent : 0))}
            onChange={(next, done) => {
              setLibraryWidth(next);
              if (done) saveSplit(LIBRARY.id, next);
            }}
            onReset={() => {
              setLibraryWidth(LIBRARY.initial);
              saveSplit(LIBRARY.id, null);
            }}
          />
        )}
        {children}
        {agentOpen && (
          <SplitHandle
            className="max-lg:hidden"
            label="Largura do Professor IA"
            invert
            value={fitted.agent}
            min={AGENT.min}
            max={Math.min(AGENT.max, room - (libraryOpen ? fitted.library : 0))}
            onChange={(next, done) => {
              setAgentWidth(next);
              if (done) saveSplit(AGENT.id, next);
            }}
            onReset={() => {
              setAgentWidth(AGENT.initial);
              saveSplit(AGENT.id, null);
            }}
          />
        )}
        {agent}
      </div>
    </div>
  );
};
