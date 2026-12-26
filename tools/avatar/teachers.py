"""Aparência 3D de cada professor da galeria (src/profile/teacherAvatars.ts).

Só entram recursos básicos do MakeHuman (CC0). Dreads, gorro, óculos, brincos, faixa,
flor e barba são criados em gear.py. Personagens originais: não retratar músicos reais.
"""

MAN = {
    'universal-male-young-averagemuscle-averageweight': 0.75,
    'universal-male-young-maxmuscle-averageweight': 0.25,
}
WOMAN = {'universal-female-young-averagemuscle-averageweight': 1.0}

TEE_M, TEE_F = 'male_casualsuit06', 'female_casualsuit01'
CURLY_BROWN = '#2a1a12'

TEACHERS = {
    'reggae-homem': dict(
        shape={**MAN, 'african-male-young': 1.0}, skin='young_african_male/textures/young_darkskinned_male_diffuse.png',
        tone='#8a5636', clothes=TEE_M, top='#5d6b3a', bottom='#4a4436', hair=None, hair_color='#2a1810',
        brows='eyebrow001', gear=['locs', 'rasta_cap'], beard='full', beard_color='#1d1411'),
    'reggae-mulher': dict(
        shape={**WOMAN, 'african-female-young': 1.0}, skin='young_african_female/textures/young_darkskinned_female_diffuse.png',
        tone='#a9693f', clothes=TEE_F, top='#f0e6d0', bottom='#3f4a63', hair=None, hair_color='#4a2b1b',
        brows='eyebrow010', gear=['locs', 'topknot', 'headband', 'hoops'], band=['#2f9e5b', '#f2c230', '#c8362b']),
    'rock-homem': dict(
        shape={**MAN, 'caucasian-male-young': 1.0}, skin='young_caucasian_male/textures/young_lightskinned_male_diffuse2.png',
        tone='#dfae8c', clothes=TEE_M, top='#212126', bottom='#2f3f5c', hair='long01', hair_color='#6b4a33',
        brows='eyebrow001', gear=[], beard='stubble', beard_color='#4a2f20'),
    'rock-mulher': dict(
        shape={**WOMAN, 'asian-female-young': 0.6, 'caucasian-female-young': 0.4},
        skin='young_asian_female/textures/young_lightskinned_female_diffuse3.png',
        tone='#ecc4a6', clothes=TEE_F, top='#2f4668', bottom='#22232b', hair='bob01', hair_color='#1b191f',
        streak='#d0304f', fringe=0.3, brows='eyebrow010', gear=[]),
    'jazz-homem': dict(
        shape={**MAN, 'african-male-old': 0.7, 'african-male-young': 0.3},
        skin='old_african_male/textures/old_darkskinned_male_diffuse.png',
        tone='#6f4530', clothes='male_elegantsuit01', top='#39415f', bottom='#39415f', hair=None, hair_color='#8a8683',
        brows='eyebrow001', brow_color='#6f6a68', hat=('fedora', '#38405a', '#a8323a'), gear=['glasses'], frame='#17171b',
        beard='full', beard_color='#c9c6c2'),
    'jazz-mulher': dict(
        shape={**WOMAN, 'caucasian-female-young': 1.0},
        skin='young_caucasian_female/textures/young_lightskinned_female_diffuse.png',
        tone='#e0ad8a', clothes=TEE_F, top='#1c1c24', bottom='#33343f', hair='bob02', hair_color='#b0502a', fringe=0.34,
        brows='eyebrow010', brow_color='#6b3320', gear=['glasses'], frame='#d9a64a'),
    'samba-homem': dict(
        shape={**MAN, 'african-male-young': 0.5, 'caucasian-male-young': 0.5},
        skin='middleage_african_male/textures/middleage_darkskinned_male_diffuse.png',
        tone='#b0744a', clothes=TEE_M, top='#f2eee4', bottom='#d9d2c2', hair=None, hair_color='#17110e',
        brows='eyebrow001', hat=('fedora', '#f4efe3', '#1b1b20'), gear=[], beard='moustache', beard_color='#20140e'),
    'samba-mulher': dict(
        shape={**WOMAN, 'african-female-young': 1.0}, skin='young_african_female/textures/young_darkskinned_female_diffuse.png',
        tone='#7a4a30', clothes=TEE_F, top='#eeb52f', bottom='#f1ede2', hair=None, hair_color=CURLY_BROWN,
        brows='eyebrow010', gear=['curls', 'hoops', 'flower']),
    'funk-homem': dict(
        shape={**MAN, 'african-male-young': 1.0}, skin='young_african_male/textures/young_darkskinned_male_diffuse.png',
        tone='#7d4c31', clothes=TEE_M, top='#7b3aa0', bottom='#33283f', hair=None, hair_color='#1c1310',
        brows='eyebrow001', gear=['afro', 'glasses', 'lens'], frame='#e0ac50', lens='#ff8a2b',
        beard='goatee', beard_color='#17100d'),
    'funk-mulher': dict(
        shape={**WOMAN, 'african-female-young': 0.8, 'caucasian-female-young': 0.2},
        skin='young_african_female/textures/young_darkskinned_female_diffuse.png',
        tone='#b87a50', clothes=TEE_F, top='#e0559a', bottom='#3b2a5c', hair=None, hair_color='#2a1812',
        brows='eyebrow010', gear=['puffs', 'hoops']),
    'worship-homem': dict(
        shape={**MAN, 'caucasian-male-young': 1.0}, skin='young_caucasian_male/textures/young_lightskinned_male_diffuse.png',
        tone='#cf9a72', clothes=TEE_M, top='#5f87a8', bottom='#2d3442', hair='short01', hair_color='#2a1e18',
        brows='eyebrow001', gear=[], beard='short', beard_color='#2a1c15'),
    'worship-mulher': dict(
        shape={**WOMAN, 'caucasian-female-young': 1.0},
        skin='young_caucasian_female/textures/young_lightskinned_female_diffuse2.png',
        tone='#e8bb98', clothes=TEE_F, top='#2f7f78', bottom='#46587a', hair='long01', hair_color='#cda468',
        brows='eyebrow010', brow_color='#7a5230', gear=[]),
}
