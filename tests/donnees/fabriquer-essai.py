"""Fabrique tests/donnees/comparateur-essai.json (données d'ESSAI, jamais publiées) à partir du vrai comparateur :
20 questions du test rapide (`boussole`) et 30 du test approfondi (`boussole_approfondi`), chacune avec une `aide`.
Les questions en plus sont des copies de vraies questions (id suffixé « -essai-N », texte suivi de « (essai) »), avec
les mêmes positions relevées : aucune position n'est inventée. Les textes d'aide sont des textes d'essai, sauf ceux
repris de docs/exemples/candidats/comparateur.json.
Chaque option reçoit des notes d'axes d'ESSAI (`options[].axes`, contrat du 19/12/2026) : un axe par thème, de −2 à 2
dans l'ordre des options ; ce ne sont pas des choix de la rédaction. Fabrique aussi tests/donnees/profils-essai.json :
les 2 profils de docs/exemples/candidats/profils.json et 15 « Profil d'essai n° N » pour les autres combinaisons.

Usage, depuis web/ : python3 tests/donnees/fabriquer-essai.py <vrai comparateur.json> <glossaire.json>
"""
import json, sys, unicodedata

vrai = json.load(open(sys.argv[1]))
gloss = json.load(open(sys.argv[2]))['termes']
exemples = {q['id']: q.get('aide') for q in json.load(open('../docs/exemples/candidats/comparateur.json'))['questions'] if q.get('aide')}

def norme(t):
    return unicodedata.normalize('NFD', t).encode('ascii', 'ignore').decode().lower()

def termes(q):
    texte = norme(' '.join([q['question'], q.get('contexte') or ''] + [o['libelle'] for o in q['options']]))
    ids = []
    for t in gloss:
        if any(len(f) > 3 and norme(f) in texte for f in [t['terme'], *t.get('variantes', [])]):
            ids.append(t['id'])
    return ids[:3]

def aide(q):
    if q['id'] in exemples:
        return exemples[q['id']]
    return {'texte': 'Texte d’aide d’essai : ici, la rédaction explique en deux ou trois phrases les mots de la question et ce que change chaque réponse, sans nommer de candidat.', 'termes': termes(q)}

qs = [dict(q) for q in vrai['questions']]
rapides = [q for q in qs if q.get('boussole')][:20]
autres = [q for q in qs if not q.get('boussole')]
for q in rapides:
    q['aide'] = aide(q)
approf = []
for q in autres:
    q = dict(q); q['boussole_approfondi'] = True; q['aide'] = aide(q); approf.append(q)
n = 1
while len(approf) < 30:
    base = rapides[(n - 1) % len(rapides)]
    q = json.loads(json.dumps(base))
    q.pop('boussole', None)
    q['id'] = f"{base['id']}-essai-{n}"
    q['question'] = f"{base['question']} (essai)"
    q['boussole_approfondi'] = True
    approf.append(q)
    n += 1
AXE_DU_THEME = {'economie_emploi': 'economie', 'services_publics': 'economie', 'ecologie': 'ecologie',
                'international': 'europe', 'securite': 'societe', 'autres': 'societe'}
for i, q in enumerate(rapides + approf):
    axe = AXE_DU_THEME.get(q.get('axe'), 'societe')
    opts = [o for o in q['options'] if o['id'] != 'autre']
    if q.get('ordonnee') and len(opts) > 1:
        notes = [round(-2 + 4 * k / (len(opts) - 1)) for k in range(len(opts))]
    else:
        notes = [[-1, 1, 0, -2, 2][(i + k) % 5] for k in range(len(opts))]
    sens = -1 if i % 3 == 2 else 1
    q['options'] = [dict(o) for o in q['options']]
    for o in q['options']:
        o['axes'] = {axe: sens * notes[opts.index(next(x for x in opts if x['id'] == o['id']))]} if o['id'] != 'autre' else {}

exemples_profils = json.load(open('../docs/exemples/candidats/profils.json'))['profils']
profils = []
num = 1
for k in range(16):
    signes = [(-1 if (k >> b) & 1 == 0 else 1) for b in range(4)]
    proto = dict(zip(['economie', 'societe', 'europe', 'ecologie'], [0.6 * x for x in signes]))
    connu = next((p for p in exemples_profils if p['prototype'] == proto), None)
    if connu:
        profils.append(connu); continue
    profils.append({'id': f'essai-{num}', 'nom': f'Profil d’essai n° {num}',
                    'description': 'Description d’essai : la rédaction écrit ici deux phrases sur les idées de ce profil, sans nom de parti ni de candidat.',
                    'prototype': proto, 'familles_proches': ['gauche', 'centre_gauche'] if signes[0] < 0 else ['centre_droit', 'droite']})
    num += 1
profils += [p for p in exemples_profils if p not in profils]
json.dump({'schema_version': 1, 'mis_a_jour': '2026-12-19T10:00:00+01:00', 'essai': 'Profils d’essai : jamais publiés.', 'profils': profils},
          open('tests/donnees/profils-essai.json', 'w'), ensure_ascii=False, indent=1)

sortie = {'schema_version': 1, 'mis_a_jour': vrai.get('mis_a_jour'), 'essai': 'Données d’essai pour les tests locaux du site (?essai) : jamais publiées.', 'questions': rapides + approf}
json.dump(sortie, open('tests/donnees/comparateur-essai.json', 'w'), ensure_ascii=False, indent=1)
print(len(rapides), len(approf))
