import React, { useMemo, useState } from 'react';
import {
  FileAudio,
  FileCode2,
  Gamepad2,
  Guitar,
  Music,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  CIFRA_SAMPLES,
  generateBasslineFromChords,
  parseCifraText,
} from '../music/cifraParser';
import { ParsedMusicFile, parseImportedMusicFile } from '../music/fileImporter';
import { parseAsciiTab, TAB_SAMPLES } from '../music/tabParser';
import { midiToNoteName } from '../music/tuning';
import {
  BasslineStyle,
  BassTuning,
  FretboardRegion,
  PlayableSong,
} from '../music/types';

type ImportMode = 'cifra' | 'tab' | 'file';

interface SongImporterViewProps {
  tuning: BassTuning;
  onLoadSong: (song: PlayableSong, destination: 'simulator' | 'minigame') => void;
}

export const SongImporterView: React.FC<SongImporterViewProps> = ({
  tuning,
  onLoadSong,
}) => {
  const [importMode, setImportMode] = useState<ImportMode>('cifra');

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

  const activeSong: PlayableSong | null =
    importMode === 'cifra'
      ? generatedCifraSong
      : importMode === 'tab'
        ? parsedTabSong.notes.length > 0
          ? parsedTabSong
          : null
        : builtFileSong;

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-800 bg-stone-900/70 p-4">
        <div>
          <h2 className="text-lg font-bold text-stone-100">
            Importador de Músicas, Cifras &amp; Tablaturas
          </h2>
          <p className="text-xs text-stone-400">
            Cole uma cifra (estilo Cifra Club), uma tablatura ASCII ou importe MIDI / MusicXML / Guitar Pro
            para estudar no braço e jogar no Bass Hero.
          </p>
        </div>

        <div className="flex rounded-xl border border-stone-700 bg-stone-950 p-1">
          <button
            type="button"
            onClick={() => setImportMode('cifra')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              importMode === 'cifra'
                ? 'bg-amber-500 text-stone-950 font-semibold'
                : 'text-stone-300 hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Colar Cifra
          </button>
          <button
            type="button"
            onClick={() => setImportMode('tab')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              importMode === 'tab'
                ? 'bg-amber-500 text-stone-950 font-semibold'
                : 'text-stone-300 hover:text-white'
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5" />
            Tablatura ASCII
          </button>
          <button
            type="button"
            onClick={() => setImportMode('file')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
              importMode === 'file'
                ? 'bg-amber-500 text-stone-950 font-semibold'
                : 'text-stone-300 hover:text-white'
            }`}
          >
            <FileAudio className="h-3.5 w-3.5" />
            MIDI / GP / XML
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Editor Panel */}
        <div className="lg:col-span-7 rounded-2xl border border-stone-800 bg-stone-900/60 p-4 space-y-4">
          {importMode === 'cifra' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-300">Exemplos Prontos:</span>
                <div className="flex flex-wrap gap-1.5">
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
                      className="rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-1 text-[11px] text-amber-300 hover:border-amber-500/60 cursor-pointer"
                    >
                      {sample.title}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Nome da Música</label>
                  <input
                    type="text"
                    value={cifraTitle}
                    onChange={(e) => setCifraTitle(e.target.value)}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">
                    Estilo da Linha de Baixo Gerada
                  </label>
                  <select
                    value={cifraStyle}
                    onChange={(e) => setCifraStyle(e.target.value as BasslineStyle)}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 outline-none focus:border-amber-500"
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

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">BPM</label>
                  <input
                    type="number"
                    min={45}
                    max={220}
                    value={cifraBpm}
                    onChange={(e) => setCifraBpm(Math.max(45, Math.min(220, Number(e.target.value) || 100)))}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 font-mono text-xs text-stone-100 outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Tempos / Acorde</label>
                  <select
                    value={beatsPerChord}
                    onChange={(e) => setBeatsPerChord(Number(e.target.value))}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 outline-none focus:border-amber-500"
                  >
                    <option value={2}>2 tempos</option>
                    <option value={4}>4 tempos (1 compasso)</option>
                    <option value={8}>8 tempos (2 compassos)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Região do Braço</label>
                  <select
                    value={region}
                    onChange={(e) => setRegion(e.target.value as FretboardRegion)}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 outline-none focus:border-amber-500"
                  >
                    <option value="low">Grave (Casas 0–5)</option>
                    <option value="mid">Média (Casas 5–9)</option>
                    <option value="high">Aguda (Casas 9–15)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-stone-400 mb-1">
                  Cole a Cifra abaixo (suporta acordes com barra ex: D/F#, 7M, m7(b5), [Refrão] e letra)
                </label>
                <textarea
                  rows={10}
                  value={cifraText}
                  onChange={(e) => setCifraText(e.target.value)}
                  placeholder="Ex:\n[Intro]\nG   D/F#   Em7   C9"
                  className="w-full rounded-xl border border-stone-700 bg-stone-950 p-3 font-mono text-xs text-stone-100 outline-none focus:border-amber-500 leading-relaxed"
                />
              </div>
            </>
          )}

          {importMode === 'tab' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-stone-300">Exemplos de Tablatura:</span>
                <div className="flex flex-wrap gap-1.5">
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
                      className="rounded-lg border border-stone-700 bg-stone-950 px-2.5 py-1 text-[11px] text-amber-300 hover:border-amber-500/60 cursor-pointer"
                    >
                      {s.title}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-[11px] text-stone-400 mb-1">Nome</label>
                  <input
                    type="text"
                    value={tabTitle}
                    onChange={(e) => setTabTitle(e.target.value)}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">BPM</label>
                  <input
                    type="number"
                    min={40}
                    max={220}
                    value={tabBpm}
                    onChange={(e) => setTabBpm(Math.max(40, Math.min(220, Number(e.target.value) || 100)))}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 font-mono text-xs text-stone-100 outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-stone-400 mb-1">Grade por Coluna</label>
                  <select
                    value={beatsPerColumn}
                    onChange={(e) => setBeatsPerColumn(Number(e.target.value))}
                    className="w-full rounded-lg border border-stone-700 bg-stone-950 px-3 py-2 text-xs text-stone-100 outline-none focus:border-amber-500"
                  >
                    <option value={0.25}>Semicolcheia (0.25t)</option>
                    <option value={0.5}>Colcheia (0.5t)</option>
                    <option value={1}>Semínima (1.0t)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-stone-400 mb-1">
                  Cole sua Tablatura ASCII (4, 5 ou 6 cordas, aceita h, p, /, x)
                </label>
                <textarea
                  rows={10}
                  value={tabText}
                  onChange={(e) => setTabText(e.target.value)}
                  className="w-full rounded-xl border border-stone-700 bg-stone-950 p-3 font-mono text-xs text-stone-100 outline-none focus:border-amber-500 leading-relaxed whitespace-pre"
                />
              </div>
            </>
          )}

          {importMode === 'file' && (
            <div className="space-y-4">
              <label
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const dropped = e.dataTransfer.files?.[0] ?? null;
                  void handleFileUpload(dropped);
                }}
                className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-stone-700 bg-stone-950/80 p-8 text-center transition-colors hover:border-amber-500/70 cursor-pointer"
              >
                <Upload className="h-9 w-9 text-amber-400 mb-3" />
                <span className="text-sm font-semibold text-stone-100">
                  {isParsingFile
                    ? 'Analisando partitura...'
                    : 'Clique ou arraste um arquivo MIDI, MusicXML ou Guitar Pro'}
                </span>
                <span className="mt-1 text-xs text-stone-400">
                  Formatos aceitos: .mid, .midi, .xml, .musicxml, .mxl, .gp, .gp3, .gp4, .gp5, .gpx
                </span>
                <input
                  type="file"
                  accept=".mid,.midi,.xml,.musicxml,.mxl,.gp,.gp3,.gp4,.gp5,.gpx"
                  onChange={(e) => void handleFileUpload(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
              </label>

              {fileError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                  {fileError}
                </div>
              )}

              {parsedFile && (
                <div className="rounded-xl border border-stone-800 bg-stone-950 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-stone-100">{parsedFile.title}</h4>
                      <p className="text-xs text-stone-400">
                        {parsedFile.fileName} • {parsedFile.bpm} BPM • {parsedFile.tracks.length} faixas
                      </p>
                    </div>
                    <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                      Carregado
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] text-stone-400 mb-1">
                      Selecione a faixa de Contrabaixo (detecção automática aplicada)
                    </label>
                    <select
                      value={selectedTrackIdx}
                      onChange={(e) => setSelectedTrackIdx(Number(e.target.value))}
                      className="w-full rounded-lg border border-stone-700 bg-stone-900 px-3 py-2 text-xs text-stone-100 outline-none focus:border-amber-500"
                    >
                      {parsedFile.tracks.map((tr) => (
                        <option key={tr.index} value={tr.index}>
                          {tr.isLikelyBass ? '★ [Baixo] ' : ''}
                          {tr.name} — {tr.instrumentName} ({tr.noteCount} notas)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Preview & Action Panel */}
        <div className="lg:col-span-5 rounded-2xl border border-stone-800 bg-stone-900/60 p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-amber-400">
              Pré-visualização do Arranjo no Braço ({tuning.shortLabel})
            </h3>

            {importMode === 'cifra' && (
              <div>
                <span className="text-[11px] text-stone-400 block mb-1.5">
                  Acordes reconhecidos ({parsedCifra.chords.length}):
                </span>
                {parsedCifra.chords.length === 0 ? (
                  <p className="text-xs text-rose-300">
                    Nenhum acorde válido identificado ainda. Digite cifras como G, Em7, D/F#, Cmaj7.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {parsedCifra.chords.map((ch, idx) => (
                      <span
                        key={`${ch.symbol}-${idx}`}
                        className="rounded-md border border-stone-700 bg-stone-950 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300"
                      >
                        {ch.symbol}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeSong ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-stone-300">
                  <span>Notas mapeadas: {activeSong.notes.length}</span>
                  <span className="font-mono text-stone-400">{activeSong.bpm} BPM</span>
                </div>

                <div className="max-h-64 overflow-y-auto rounded-xl border border-stone-800 bg-stone-950 p-2.5 space-y-1.5">
                  {activeSong.notes.slice(0, 32).map((n) => {
                    const strName = tuning.strings[n.stringIndex]?.shortName ?? '?';
                    return (
                      <div
                        key={n.id}
                        className="flex items-center justify-between rounded-lg bg-stone-900/80 px-2.5 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-12 font-mono text-[11px] text-amber-400 truncate">
                            {n.chordLabel ?? `t=${n.startBeat.toFixed(1)}`}
                          </span>
                          <span className="font-mono font-bold text-stone-100">
                            {midiToNoteName(n.midi)}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-stone-400">
                          Corda {strName} • Casa {n.fret} (Dedo {n.finger})
                        </span>
                      </div>
                    );
                  })}
                  {activeSong.notes.length > 32 && (
                    <p className="text-center text-[11px] text-stone-500 pt-1">
                      + {activeSong.notes.length - 32} notas adicionais...
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-stone-800 bg-stone-950/70 p-6 text-center text-xs text-stone-500">
                Preencha ou carregue uma música à esquerda para visualizar as posições no contrabaixo.
              </div>
            )}
          </div>

          {/* Primary Launch Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-stone-800">
            <button
              type="button"
              disabled={!activeSong}
              onClick={() => activeSong && onLoadSong(activeSong, 'simulator')}
              className="flex items-center justify-center gap-2 rounded-xl border border-stone-700 bg-stone-800 px-4 py-3 text-xs font-bold text-stone-100 hover:bg-stone-700 disabled:opacity-40 cursor-pointer"
            >
              <Guitar className="h-4 w-4 text-amber-400" />
              Estudar no Simulador
            </button>

            <button
              type="button"
              disabled={!activeSong}
              onClick={() => activeSong && onLoadSong(activeSong, 'minigame')}
              className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-3 text-xs font-bold text-stone-950 shadow-lg shadow-amber-500/20 hover:brightness-110 disabled:opacity-40 cursor-pointer"
            >
              <Gamepad2 className="h-4 w-4" />
              Jogar no Minigame
            </button>
          </div>
        </div>
      </div>

      {/* Quick tip */}
      <div className="flex items-center gap-2 rounded-xl border border-stone-800/80 bg-stone-900/40 px-4 py-2.5 text-xs text-stone-400">
        <Music className="h-4 w-4 shrink-0 text-amber-400" />
        <span>
          Todas as posições geradas respeitam a configuração atual de{' '}
          <strong className="text-stone-200">{tuning.name}</strong> e podem ser alternadas entre 4, 5 e 6
          cordas a qualquer momento.
        </span>
      </div>
    </div>
  );
};
