# Repertório & Riffs

Os itens ficam em `src/music/repertoire.ts` e aparecem na Biblioteca, agrupados por estilo.

## Tipos

| Tipo | O que é |
| --- | --- |
| Riff | Frase principal, nota a nota |
| Riff aproximado | Frase reconhecível, com ritmo ou notas de passagem simplificados |
| Base harmônica | Fundamentais dos acordes (às vezes com a quinta). Não é a linha de baixo gravada |
| Melodia | Tema adaptado para o baixo |

## Direito autoral

O repositório e o site são públicos. Regra adotada:

- Obra protegida: só a frase curta do riff ou a sequência de acordes, com título e autor. Sem letra,
  sem música completa e sem cópia de arquivos de tablatura, MIDI ou Guitar Pro de terceiros.
- Melodia completa: só obra em domínio público (tradicional ou autor morto há mais de 70 anos,
  Lei 9.610/98, art. 41).

Trecho curto não é licença automática. Antes de uso comercial (venda, curso pago), as obras
protegidas precisam de avaliação jurídica ou licenciamento.

## O que foi conferido em fonte (dezembro de 2026)

Tablaturas públicas costumam trazer a ordem das notas, mas não a duração. Por isso a conferência
abaixo separa notas de ritmo. O que não está listado foi escrito de conhecimento geral e deve ser
conferido de ouvido.

| Música | Conferido | Fonte |
| --- | --- | --- |
| Billie Jean | notas, tom, andamento | bigbasstabs.com, hooktheory.com |
| Day Tripper | notas e ritmo (parte final do 2º compasso com menos certeza), andamento | bigbasstabs.com, hooktheory.com |
| Peter Gunn | notas | bigbasstabs.com |
| Oh, Pretty Woman | notas do 1º compasso | bigbasstabs.com |
| Seven Nation Army | tom, andamento, sequência dos graus | hooktheory.com |
| Under Pressure | notas (Ré e Lá) | ethanhein.com |
| Money | compasso 7/4, andamento, região do braço | gear4music.com |
| Smooth Criminal | ordem das notas, tom, andamento; ritmo aproximado | bigbasstabs.com, guitartabs.cc, hooktheory.com |
| Another One Bites the Dust | ordem das notas; ritmo aproximado | bigbasstabs.com, bonedo.de |
| Stand By Me | notas de passagem, acordes; ritmo e oitavas aproximados | guitartabs.cc, hooktheory.com |
| With or Without You | posições e andamento | gear4music.com |
| Every Breath You Take, No Woman No Cry, Viva la Vida, Smells Like Teen Spirit, Hotel California, Don't Stop Believin', Creep | acordes, tom, andamento | hooktheory.com |
| Last Christmas, Feliz Navidad, Happy Xmas | acordes, tom, andamento; duração de cada acorde não conferida | hooktheory.com |
| Beat It | acordes Em e D | bonedo.de |
| Zombie | posições e andamento | gear4music.com |
| Que País É Este, Tempo Perdido | acordes; andamento é de estudo | cifras.com.br, ukutabs.com |

## Como adicionar

- `tab`: posições em 4 cordas padrão, `A7/1.5` = corda A, casa 7, uma batida e meia. `r/1` = pausa.
- `melody`: alturas, `F#2/1`. A digitação é calculada.
- `harmony`: `[cifra, fundamental, batidas]`.

Os testes em `src/music/__tests__/repertoire.test.ts` conferem compassos fechados e notas.
