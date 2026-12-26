# Galeria de professores

A aparência do professor é só visual: a IA, a memória e o que ele ensina são os mesmos em todas. O único dado da
aparência que chega à IA é o gênero, para a concordância ("fale de si no feminino").

| Arquivo | Papel |
| --- | --- |
| `src/profile/teacherAvatars.ts` | Lista de estilos e aparência padrão. Cada estilo tem um homem e uma mulher. |
| `src/components/teacher/avatarArt.tsx` | Cores, cabelo, roupa e acessórios de cada personagem. |
| `src/components/teacher/TeacherAvatar.tsx` | Rosto comum e gestos: piscar, mexer a cabeça, pensar e falar. |

Para criar um estilo, acrescente-o em `TEACHER_STYLES`; o TypeScript aponta os dois desenhos que faltam em
`AVATAR_ART`. A versão 3D, que toca com as mãos ligadas, sai de `tools/avatar/teachers.py`: veja
[baixista-3d.md](baixista-3d.md). Os personagens são originais: não retratar músicos reais.

Os gestos são transições curtas disparadas por temporizador, e não animações CSS infinitas, para não disputar
processamento com o áudio e o baixista 3D. Fora da tela, ou com "reduzir movimento" ligado no aparelho, param.
