import React, { useMemo, useState } from 'react';
import {
  AudioWaveform,
  Download,
  FileAudio,
  FileCode2,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  AudioToMidiEngine,
  AudioToMidiResult,
  convertAudioFileToBassMidi,
} from '../audio/audioToMidi';
import {
  CIFRA_SAMPLES,
  generateBasslineFromChords,
  parseCifraText,
} from '../music/cifraParser';
import {
  createDemoMultiTrackMidiBuffer,
  ParsedMusicFile,
  parseImportedMusicFile,
  parseMidiFileBuffer,
} from '../music/fileImporter';
import { parseAsciiTab, TAB_SAMPLES } from '../music/tabParser';
import {
  BasslineStyle,
  BassTuning,
  FretboardRegion,
  PlayableSong,
} from '../music/types';
import { CifraLivePlayer } from './CifraLivePlayer';
import { ContextualAIButton } from './ContextualAIButton';
import { HelpButton } from './HelpButton';
import { SplitPane } from './layout/SplitPane';

type ImportMode = 'cifra' | 'tab' | 'file' | 'audio';

interface SongImporterViewProps {
  tuning: BassTuning;
  onLoadSong: (song: PlayableSong, destination: 'simulator' | 'minigame') => void;
  onAskAI?: (prompt: string) => void;
}

export const SongImporterView: React.FC<SongImporterViewProps> = ({
  tuning,
  onLoadSong,
  onAskAI,
}) => {
  const [importMode, setImportMode] = useState<ImportMode>('cifra');
  const [stageMode, setStageMode] = useState(false);

  // Cifra state
  const [cifraTitle, setCifraTitle] = useState(CIFRA_SAMPLES[0].title);
  const [cifraText, setCifraText] = useState(CIFRA_SAMPLES[0].text);
  const [cifraStyle, setCifraStyle] = useState<BasslineStyle>(CIFRA_SAMPLES[0].style);
  const [cifraBpm, setCifraBpm] = useState(CIFRA_SAMPLES[0].bpm);
  const [beatsPerChord, setBeatsPerChord] = useState<number>(4);
  const [region, setRegion] = useState<FretboardRegion>('low');

  // ASCII Tab state
  const [tabTitle, setTabTitle] = useState(TAB_SAMPLES[0].title);
  const [tabText, setTabText] = useState(TAB_SAMPLES[0].text);
  const [tabBpm, setTabBpm] = useState(TAB_SAMPLES[0].bpm);
  const [beatsPerColumn, setBeatsPerColumn] = useState(TAB_SAMPLES[0].beatsPerColumn);

  // File importer state
  const [parsedFile, setParsedFile] = useState<ParsedMusicFile | null>(null);
  const [selectedTrackIdx, setSelectedTrackIdx] = useState<number>(0);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isParsingFile, setIsParsingFile] = useState(false);

  // Audio MP3 -> MIDI converter state
  const [audioEngine, setAudioEngine] = useState<AudioToMidiEngine>('basic-pitch');
  const [isolateBassFilter, setIsolateBassFilter] = useState(true);
  const [audioSensitivity, setAudioSensitivity] = useState(0.55);
  const [audioBpmOverride, setAudioBpmOverride] = useState<string>('');
  const [audioBusy, setAudioBusy] = useState(false);
  const [audioProgress, setAudioProgress] = useState<{ pct: number; stage: string }>({
    pct: 0,
    stage: '',
  });
  const [audioError, setAudioError] = useState<string | null>(null);
  const [audioResult, setAudioResult] = useState<AudioToMidiResult | null>(null);

  const parsedCifra = useMemo(
    () => parseCifraText(cifraText, beatsPerChord),
    [cifraText, beatsPerChord]
  );

  const generatedCifraSong = useMemo(() => {
    if (parsedCifra.chords.length === 0) return null;
    return generateBasslineFromChords(parsedCifra, {
      title: cifraTitle.trim() || 'Cifra Importada',
      style: cifraStyle,
      bpm: cifraBpm,
      beatsPerChord,
      tuning,
      region,
    });
  }, [parsedCifra, cifraTitle, cifraStyle, cifraBpm, beatsPerChord, tuning, region]);

  const parsedTabSong = useMemo(() => {
    return parseAsciiTab(tabText, {
      title: tabTitle.trim() || 'Tablatura de Baixo',
      bpm: tabBpm,
      beatsPerColumn,
      tuning,
    });
  }, [tabText, tabTitle, tabBpm, beatsPerColumn, tuning]);

  const builtFileSong = useMemo(() => {
    if (!parsedFile) return null;
    return parsedFile.buildSongForTrack(selectedTrackIdx, tuning);
  }, [parsedFile, selectedTrackIdx, tuning]);

  const handleFileUpload = async (file: File | null) => {
    if (!file) return;
    setFileError(null);
    setIsParsingFile(true);
    try {
      const parsed = await parseImportedMusicFile(file);
      setParsedFile(parsed);
      setSelectedTrackIdx(parsed.recommendedTrackIndex);
    } catch (err) {
      setParsedFile(null);
      setFileError(err instanceof Error ? err.message : 'Erro ao processar arquivo.');
    } finally {
      setIsParsingFile(false);
    }
  };

  const handleLoadDemoMidi = () => {
    setFileError(null);
    try {
      const buffer = createDemoMultiTrackMidiBuffer();
      const parsed = parseMidiFileBuffer(buffer, 'Banda-Completa-Demo.mid');
      setParsedFile(parsed);
      setSelectedTrackIdx(parsed.recommendedTrackIndex);
    } catch (err) {
      setParsedFile(null);
      setFileError(err instanceof Error ? err.message : 'Erro ao gerar MIDI demo.');
    }
  };

  const handleAudioUpload = async (file: File | null) => {
    if (!file) return;
    setAudioError(null);
    setAudioResult(null);
    setAudioBusy(true);
    setAudioProgress({ pct: 5, stage: 'Iniciando conversão...' });
    try {
      const parsedBpm = Number(audioBpmOverride);
      const res = await convertAudioFileToBassMidi(file, {
        engine: audioEngine,
        isolateBassFilter,
        sensitivity: audioSensitivity,
        bpmOverride:
          audioBpmOverride.trim() && Number.isFinite(parsedBpm) ? parsedBpm : undefined,
        onProgress: (pct, stage) => setAudioProgress({ pct, stage }),
      });
      setAudioResult(res);
      setParsedFile(res.parsedFile);
      setSelectedTrackIdx(res.parsedFile.recommendedTrackIndex);
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Erro ao converter áudio para MIDI.');
    } finally {
      setAudioBusy(false);
    }
  };

  const handleDownloadConvertedMidi = () => {
    if (!audioResult) return;
    const blob = new Blob([audioResult.midiBuffer], { type: 'audio/midi' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = audioResult.fileName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const activeSong: PlayableSong | null =
    importMode === 'cifra'
      ? generatedCifraSong
      : importMode === 'tab'
        ? parsedTabSong.notes.length > 0
          ? parsedTabSong
          : null
        : builtFileSong;

  return (
    <div className="space-y-3">
      {/* Sub-navigation */}
      <div className="desk-card flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex items-center gap-1">
          <h2 className="text-base font-semibold">Músicas, Cifras &amp; Tablaturas</h2>
          <HelpButton title="Importar músicas">
            <p>
              Cole uma cifra (estilo Cifra Club) ou uma tablatura ASCII, ou importe MIDI, MusicXML ou Guitar Pro, para
              estudar no braço e jogar no Bass Hero.
            </p>
            <p>
              As posições geradas seguem a configuração atual, <strong>{tuning.name}</strong>. Você pode trocar entre
              4, 5 e 6 cordas a qualquer momento.
            </p>
          </HelpButton>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="desk-card-muted flex p-1 gap-0.5 flex-wrap">
            <button
              type="button"
              onClick={() => setImportMode('cifra')}
              className={`flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium ${
                importMode === 'cifra' ? 'desk-btn-accent font-semibold' : 'desk-muted'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Colar Cifra
            </button>
            <button
              type="button"
              onClick={() => setImportMode('tab')}
              className={`flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium ${
                importMode === 'tab' ? 'desk-btn-accent font-semibold' : 'desk-muted'
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Tablatura ASCII
            </button>
            <button
              type="button"
              onClick={() => setImportMode('file')}
              className={`flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium ${
                importMode === 'file' ? 'desk-btn-accent font-semibold' : 'desk-muted'
              }`}
            >
              <FileAudio className="h-3.5 w-3.5" />
              MIDI / GP / XML
            </button>
            <button
              type="button"
              onClick={() => setImportMode('audio')}
              className={`flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium ${
                importMode === 'audio' ? 'desk-btn-accent font-semibold' : 'desk-muted'
              }`}
            >
              <AudioWaveform className="h-3.5 w-3.5" />
              MP3 → MIDI (IA)
            </button>
          </div>

          {onAskAI && (
            <ContextualAIButton
              onClick={() =>
                onAskAI(
                  activeSong
                    ? `Estou trabalhando na música "${activeSong.title}" (${activeSong.bpm} BPM, ${activeSong.notes.length} notas) em Músicas & Cifras. Explique a harmonia e dê dicas de como criar um groove de contrabaixo mais musical para ela.`
                    : 'Me explique como escolher o melhor estilo de linha de baixo para uma cifra ou como preparar um MP3 para converter em MIDI.'
                )
              }
              title="Perguntar ao Professor IA sobre esta música ou importação"
            />
          )}
        </div>
      </div>

      <SplitPane
        id="importer"
        label="Divisor entre o editor e o player"
        defaultRatio={0.42}
        minFirst={300}
        minSecond={340}
        // O editor sai de cena no Modo Palco
        first={stageMode ? null : (
          <div className="desk-card p-3.5 space-y-3">
          {importMode === 'cifra' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold">Exemplos Prontos:</span>
                <div className="flex flex-wrap gap-1">
                  {CIFRA_SAMPLES.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => {
                        setCifraTitle(sample.title);
                        setCifraText(sample.text);
                        setCifraStyle(sample.style);
                        setCifraBpm(sample.bpm);
                      }}
                      className="desk-btn px-2 py-0.5 text-[12px] font-medium"
                      style={{ color: 'var(--accent)' }}
                    >
                      {sample.title}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[12px] desk-muted mb-1">Nome da Música</label>
                  <input
                    type="text"
                    value={cifraTitle}
                    onChange={(e) => setCifraTitle(e.target.value)}
                    className="desk-input w-full px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[12px] desk-muted mb-1">
                    Estilo da Linha de Baixo Gerada
                  </label>
                  <select
                    value={cifraStyle}
                    onChange={(e) => setCifraStyle(e.target.value as BasslineStyle)}
                    className="desk-input w-full px-2.5 py-1.5 text-xs"
                  >
                    <option value="roots">Tônicas (Iniciante)</option>
                    <option value="root-fifth">Tônica + Quinta (Pop / Rock)</option>
                    <option value="arpeggio">Arpejos Completos (1-3-5-7)</option>
                    <option value="walking">Walking Bass (Jazz / Blues)</option>
                    <option value="brazilian-bossa">Bossa Nova (Antecipado 2/4)</option>
                    <option value="brazilian-samba">Samba (Surdo + Ghost Notes)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[12px] desk-muted mb-1">BPM</label>
                  <input
                    type="number"
                    min={45}
                    max={220}
                    value={cifraBpm}
                    onChange={(e) => setCifraBpm(Math.max(45, Math.min(220, Number(e.target.value) || 100)))}
                    className="desk-input w-full px-2.5 py-1.5 num text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[12px] desk-muted mb-1">Tempos / Acorde</label>
                  <select
                    value={beatsPerChord}
                    onChange={(e) => setBeatsPerChord(Number(e.target.value))}
                    className="desk-input w-full px-2.5 py-1.5 text-xs"
                  >
                    <option value={2}>2 tempos</option>
                    <option value={4}>4 tempos (1 compasso)</option>
                    <option value={8}>8 tempos (2 compassos)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[12px] desk-muted mb-1">Região do Braço</label>
                  <select
                    value={region}
                    onChange={(e) => setRegion(e.target.value as FretboardRegion)}
                    className="desk-input w-full px-2.5 py-1.5 text-xs"
                  >
                    <option value="low">Grave (Casas 0–5)</option>
                    <option value="mid">Média (Casas 5–9)</option>
                    <option value="high">Aguda (Casas 9–15)</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center gap-1">
                  <label htmlFor="cifra-text" className="text-[12px] desk-muted">Cifra</label>
                  <HelpButton title="O que a cifra aceita">
                    <ul>
                      <li>Acordes com baixo invertido: D/F#</li>
                      <li>Extensões: 7M, m7(b5)</li>
                      <li>Seções entre colchetes: [Refrão]</li>
                      <li>Letra junto com os acordes</li>
                    </ul>
                  </HelpButton>
                </div>
                <textarea
                  id="cifra-text"
                  rows={10}
                  value={cifraText}
                  onChange={(e) => setCifraText(e.target.value)}
                  placeholder="Ex:\n[Intro]\nG   D/F#   Em7   C9"
                  className="desk-input w-full p-2.5 font-mono text-xs leading-relaxed"
                />
              </div>
            </>
          )}

          {importMode === 'tab' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold">Exemplos de Tablatura:</span>
                <div className="flex flex-wrap gap-1">
                  {TAB_SAMPLES.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setTabTitle(s.title);
                        setTabText(s.text);
                        setTabBpm(s.bpm);
                        setBeatsPerColumn(s.beatsPerColumn);
                      }}
                      className="desk-btn px-2 py-0.5 text-[12px] font-medium"
                      style={{ color: 'var(--accent)' }}
                    >
                      {s.title}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-1">
                  <label className="block text-[12px] desk-muted mb-1">Nome</label>
                  <input
                    type="text"
                    value={tabTitle}
                    onChange={(e) => setTabTitle(e.target.value)}
                    className="desk-input w-full px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[12px] desk-muted mb-1">BPM</label>
                  <input
                    type="number"
                    min={40}
                    max={220}
                    value={tabBpm}
                    onChange={(e) => setTabBpm(Math.max(40, Math.min(220, Number(e.target.value) || 100)))}
                    className="desk-input w-full px-2.5 py-1.5 num text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[12px] desk-muted mb-1">Grade por Coluna</label>
                  <select
                    value={beatsPerColumn}
                    onChange={(e) => setBeatsPerColumn(Number(e.target.value))}
                    className="desk-input w-full px-2.5 py-1.5 text-xs"
                  >
                    <option value={0.25}>Semicolcheia (0.25t)</option>
                    <option value={0.5}>Colcheia (0.5t)</option>
                    <option value={1}>Semínima (1.0t)</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center gap-1">
                  <label htmlFor="tab-text" className="text-[12px] desk-muted">Tablatura ASCII</label>
                  <HelpButton title="O que a tablatura aceita">
                    <p>Tablaturas de 4, 5 ou 6 cordas, com estes símbolos:</p>
                    <ul>
                      <li><strong>h</strong>: hammer-on</li>
                      <li><strong>p</strong>: pull-off</li>
                      <li><strong>/</strong>: slide</li>
                      <li><strong>x</strong>: ghost note</li>
                    </ul>
                  </HelpButton>
                </div>
                <textarea
                  id="tab-text"
                  rows={10}
                  value={tabText}
                  onChange={(e) => setTabText(e.target.value)}
                  className="desk-input w-full p-2.5 font-mono text-xs leading-relaxed whitespace-pre"
                />
              </div>
            </>
          )}

          {importMode === 'file' && (
            <div className="space-y-3">
              <div className="desk-card-muted flex flex-wrap items-center justify-between gap-2 p-2.5">
                <span className="flex items-center gap-1 text-[13px] font-medium">
                  Importar arquivo
                  <HelpButton title="Importar arquivo">
                    <p>
                      Formatos aceitos: .mid, .midi, .xml, .musicxml, .mxl, .gp, .gp3, .gp4, .gp5 e .gpx. Há arquivos
                      .mid no BitMidi e no Wikimedia.
                    </p>
                    <p>
                      A faixa de contrabaixo é detectada automaticamente. Para ver isso funcionando sem ter um arquivo,
                      use o MIDI de teste com a banda completa.
                    </p>
                  </HelpButton>
                </span>
                <button
                  type="button"
                  onClick={handleLoadDemoMidi}
                  className="desk-btn flex items-center gap-1.5 px-2.5 py-1 text-[12px] font-semibold"
                  style={{ color: 'var(--accent)' }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Testar com banda completa
                </button>
              </div>

              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0] ?? null;
                  void handleFileUpload(dropped);
                }}
                className="desk-card-muted flex flex-col items-center justify-center border-2 border-dashed p-7 text-center transition-colors cursor-pointer"
              >
                <Upload className="h-8 w-8 mb-2.5" style={{ color: 'var(--accent)' }} />
                <span className="text-sm font-semibold">
                  {isParsingFile
                    ? 'Analisando partitura...'
                    : 'Clique ou arraste um arquivo MIDI, MusicXML ou Guitar Pro'}
                </span>
                <input
                  type="file"
                  accept=".mid,.midi,.xml,.musicxml,.mxl,.gp,.gp3,.gp4,.gp5,.gpx"
                  onChange={(e) => void handleFileUpload(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
              </label>

              {fileError && (
                <div
                  className="rounded-md border p-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--danger-soft)',
                    borderColor: 'var(--danger)',
                    color: 'var(--danger)',
                  }}
                >
                  {fileError}
                </div>
              )}

              {parsedFile && (
                <div className="desk-card-muted p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-semibold">{parsedFile.title}</h4>
                      <p className="text-xs desk-muted">
                        {parsedFile.fileName} • {parsedFile.bpm} BPM • {parsedFile.tracks.length} faixas
                      </p>
                    </div>
                    <span
                      className="rounded border px-2 py-0.5 text-[12px] font-semibold"
                      style={{
                        backgroundColor: 'var(--success-soft)',
                        borderColor: 'var(--success)',
                        color: 'var(--success)',
                      }}
                    >
                      Carregado
                    </span>
                  </div>

                  <div>
                    <label className="block text-[12px] desk-muted mb-1">
                      Faixa de contrabaixo
                    </label>
                    <select
                      value={selectedTrackIdx}
                      onChange={(e) => setSelectedTrackIdx(Number(e.target.value))}
                      className="desk-input w-full px-2.5 py-1.5 text-xs"
                    >
                      {parsedFile.tracks.map((tr) => (
                        <option key={tr.index} value={tr.index}>
                          {tr.isLikelyBass ? '★ [Baixo] ' : tr.isPercussion ? '[Bateria] ' : ''}
                          {tr.name} — {tr.instrumentName} ({tr.noteCount} notas)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}

          {importMode === 'audio' && (
            <div className="space-y-3">
              <div className="flex items-center gap-1 text-[13px] font-medium">
                Converter áudio em MIDI
                <HelpButton title="Converter áudio em MIDI">
                  <p>
                    Converte arquivos .mp3, .wav, .m4a, .ogg, .flac ou .aac no próprio navegador, sem enviar seu áudio
                    para um servidor. O resultado é um .MID pronto para o Simulador.
                  </p>
                  <h3>Isolar frequências graves</h3>
                  <p>
                    Funciona melhor com o baixo isolado. Em MP3 de banda completa, mantenha o filtro de graves ligado:
                    ele reduz guitarras e vocais.
                  </p>
                </HelpButton>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[12px] desk-muted mb-1">Motor de Transcrição</label>
                  <select
                    value={audioEngine}
                    onChange={(e) => setAudioEngine(e.target.value as AudioToMidiEngine)}
                    className="desk-input w-full px-2.5 py-1.5 text-xs"
                  >
                    <option value="basic-pitch">Spotify Basic Pitch (IA — ~1 MB local)</option>
                    <option value="dsp-yin">DSP Rápido Baixo (YIN — instantâneo)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[12px] desk-muted mb-1">BPM (opcional)</label>
                  <input
                    type="number"
                    min={40}
                    max={220}
                    value={audioBpmOverride}
                    onChange={(e) => setAudioBpmOverride(e.target.value)}
                    placeholder="Auto-detectar"
                    className="desk-input w-full px-2.5 py-1.5 num text-xs"
                  />
                </div>
              </div>

              <label className="desk-card-muted flex items-center gap-2 p-2.5 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={isolateBassFilter}
                  onChange={(e) => setIsolateBassFilter(e.target.checked)}
                  style={{ accentColor: 'var(--accent)' }}
                />
                Isolar frequências graves (36 a 280 Hz)
              </label>

              <div>
                <div className="flex justify-between text-[12px] mb-1">
                  <span className="desk-muted">Sensibilidade de detecção</span>
                  <span className="num" style={{ color: 'var(--accent)' }}>
                    {Math.round(audioSensitivity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={0.9}
                  step={0.05}
                  value={audioSensitivity}
                  onChange={(e) => setAudioSensitivity(parseFloat(e.target.value))}
                  className="w-full"
                  style={{ accentColor: 'var(--accent)' }}
                />
              </div>

              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleAudioUpload(e.dataTransfer.files?.[0] ?? null);
                }}
                className="desk-card-muted flex flex-col items-center justify-center border-2 border-dashed p-6 text-center transition-colors cursor-pointer"
              >
                {audioBusy ? (
                  <Loader2
                    className="h-8 w-8 mb-2 animate-spin"
                    style={{ color: 'var(--accent)' }}
                  />
                ) : (
                  <AudioWaveform className="h-8 w-8 mb-2" style={{ color: 'var(--accent)' }} />
                )}
                <span className="text-sm font-semibold">
                  {audioBusy
                    ? audioProgress.stage || 'Convertendo...'
                    : 'Clique ou arraste um MP3 / WAV / M4A para converter em MIDI'}
                </span>
                <input
                  type="file"
                  disabled={audioBusy}
                  accept=".mp3,.wav,.m4a,.ogg,.flac,.aac,audio/*"
                  onChange={(e) => void handleAudioUpload(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
              </label>

              {audioBusy && (
                <div className="space-y-1">
                  <div
                    className="h-2 w-full rounded-full overflow-hidden"
                    style={{ backgroundColor: 'var(--border-subtle)' }}
                  >
                    <div
                      className="h-full transition-all duration-150"
                      style={{
                        width: `${audioProgress.pct}%`,
                        backgroundColor: 'var(--primary-action)',
                      }}
                    />
                  </div>
                  <p className="text-[12px] desk-muted num">
                    {audioProgress.pct}% — {audioProgress.stage}
                  </p>
                </div>
              )}

              {audioError && (
                <div
                  className="rounded-md border p-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--danger-soft)',
                    borderColor: 'var(--danger)',
                    color: 'var(--danger)',
                  }}
                >
                  {audioError}
                </div>
              )}

              {audioResult && (
                <div className="desk-card-muted p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-semibold">{audioResult.fileName}</h4>
                      <p className="text-[12px] desk-muted num">
                        {audioResult.noteCount} notas • {audioResult.bpm} BPM •{' '}
                        {Math.round(audioResult.durationSec)}s • Motor:{' '}
                        {audioResult.engineUsed === 'basic-pitch'
                          ? 'Spotify Basic Pitch (IA)'
                          : 'DSP YIN'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadConvertedMidi}
                      className="desk-btn-primary flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Baixar .MID
                    </button>
                  </div>
                  {audioResult.fallbackReason && (
                    <p className="text-[12px]" style={{ color: 'var(--warning)' }}>
                      Aviso: IA indisponível neste dispositivo ({audioResult.fallbackReason}); usado DSP
                      Rápido automaticamente.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
          </div>
        )}
        second={
          activeSong ? (
            <CifraLivePlayer
              song={activeSong}
              tuning={tuning}
              parsedCifra={importMode === 'cifra' ? parsedCifra : null}
              stageMode={stageMode}
              onToggleStageMode={() => setStageMode((s) => !s)}
              onOpenSimulator={() => onLoadSong(activeSong, 'simulator')}
              onOpenMinigame={() => onLoadSong(activeSong, 'minigame')}
            />
          ) : (
            <div className="desk-card p-8 text-center text-[13px] desk-muted">
              A música importada aparece aqui para ouvir e acompanhar.
            </div>
          )
        }
      />
    </div>
  );
};
