// Données de démonstration (famille Vasseur) — proposées comme jeu d'essai dans
// un arbre encore vide.

const P = (id, name, sex, birth, bp, death, dp, job) => ({ id, name, sex, birth, bp, death, dp, job })
const E = (id, type, date, place, parts, title, note, source) => ({ id, type, date, place, parts, title, note, source })

export const seedPeople = [
  P('emile', 'Émile Vasseur', 'h', '1888-03-14', 'amiens', '1957-11-02', 'amiens', 'charron'),
  P('marguerite', 'Marguerite Chauvin', 'f', '1892-07-21', 'amiens', '1974-01-19', 'amiens', 'couturière'),
  P('henri', 'Henri Delcourt', 'h', '1890-05-08', 'nantes', '1916-06-23', 'verdun', 'instituteur'),
  P('jeanne', 'Jeanne Roussel', 'f', '1894-09-30', 'nantes', '1981-04-11', 'nantes', 'institutrice'),
  P('lucie', 'Lucie Vasseur', 'f', '1921-02-06', 'amiens', '2001-08-27', 'paris', 'libraire'),
  P('paul', 'Paul Vasseur', 'h', '1919-04-12', 'amiens', '1998-03-05', 'lyon', 'cheminot'),
  P('suzanne', 'Suzanne Delcourt', 'f', '1917-01-20', 'nantes', '2009-10-14', 'lyon', 'infirmière'),
  P('bernard', 'Bernard Vasseur', 'h', '1948-06-17', 'lyon', null, null, 'ingénieur'),
  P('martine', 'Martine Fabre', 'f', '1951-01-25', 'casa', null, null, 'architecte'),
  P('claire', 'Claire Vasseur', 'f', '1952-09-03', 'lyon', null, null, 'médecin'),
  P('thomas', 'Thomas Vasseur', 'h', '1979-11-08', 'lyon', null, null, 'développeur'),
  P('elodie', 'Élodie Vasseur', 'f', '1983-05-19', 'paris', null, null, 'journaliste')
]

export const seedPlaces = [
  { id: 'amiens', name: 'Amiens', region: 'Somme · France', pays: 'FR', lat: 49.9004, lon: 2.2901 },
  { id: 'verdun', name: 'Verdun', region: 'Meuse · France', pays: 'FR', lat: 49.1595, lon: 5.3829 },
  { id: 'paris', name: 'Paris 11ᵉ', region: 'Île-de-France · France', pays: 'FR', lat: 48.8534, lon: 2.3488 },
  { id: 'lyon', name: 'Lyon', region: 'Rhône · France', pays: 'FR', lat: 45.7485, lon: 4.8467 },
  { id: 'casa', name: 'Casablanca', region: 'Maroc', pays: 'MA', lat: 33.5883, lon: -7.6114 },
  { id: 'nantes', name: 'Nantes', region: 'Loire-Atlantique · France', pays: 'FR', lat: 47.2173, lon: -1.5534 }
]

const first = (id) => {
  const p = seedPeople.find(x => x.id === id)
  return p ? p.name : id
}
const nais = (id, who, date, place, pere, mere) => E('n_' + id, 'naissance', date, place,
  pere ? [[who, 'enfant'], [pere, 'père'], [mere, 'mère']] : [[who, 'enfant']],
  'naissance de ' + first(who), '', pere ? "acte d'état civil" : 'registre paroissial')
const dec = (id, who, date, place, note) => E('d_' + id, 'décès', date, place, [[who, 'défunt']], 'décès de ' + first(who), note || '', 'acte de décès')

export const seedEvents = [
  nais('emile', 'emile', '1888-03-14', 'amiens'),
  nais('marguerite', 'marguerite', '1892-07-21', 'amiens'),
  nais('henri', 'henri', '1890-05-08', 'nantes'),
  nais('jeanne', 'jeanne', '1894-09-30', 'nantes'),
  E('m1', 'mariage', '1913-06-28', 'amiens', [['emile', 'époux'], ['marguerite', 'épouse']], 'mariage Vasseur — Chauvin', "Cérémonie civile à la mairie d'Amiens, deux témoins du côté Chauvin.", 'registre des mariages'),
  E('m2', 'mariage', '1914-02-14', 'nantes', [['henri', 'époux'], ['jeanne', 'épouse']], 'mariage Delcourt — Roussel', 'Six mois avant la mobilisation générale.', 'registre des mariages'),
  E('mob1', 'mobilisation', '1914-08-03', 'nantes', [['henri', 'sujet']], "mobilisation d'Henri Delcourt", "41ᵉ régiment d'infanterie. Départ depuis la gare de Nantes.", 'livret militaire'),
  nais('lucie', 'lucie', '1921-02-06', 'amiens', 'emile', 'marguerite'),
  nais('paul', 'paul', '1919-04-12', 'amiens', 'emile', 'marguerite'),
  nais('suzanne', 'suzanne', '1917-01-20', 'nantes', 'henri', 'jeanne'),
  E('gue1', 'combat', '1916-02-21', 'verdun', [['henri', 'sujet']], 'bataille de Verdun', 'Secteur du bois des Caures. Blessé une première fois en mars, renvoyé au front en mai.', 'journal de marche'),
  dec('henri', 'henri', '1916-06-23', 'verdun', "Mort pour la France. Suzanne naîtra sept mois plus tard, sans l'avoir connu."),
  E('emb1', 'embauche', '1938-09-01', 'amiens', [['paul', 'sujet']], 'entrée à la SNCF', "Ajusteur au dépôt d'Amiens, puis conducteur à partir de 1949.", 'dossier de carrière'),
  E('dem1', 'déménagement', '1946-04-10', 'lyon', [['paul', 'sujet'], ['suzanne', 'sujet']], 'installation à Lyon', 'Mutation au dépôt de Lyon-Vaise, logement rue Marietton.', 'lettre familiale'),
  E('m3', 'mariage', '1947-05-24', 'lyon', [['paul', 'époux'], ['suzanne', 'épouse'], ['marguerite', 'témoin']], 'mariage Vasseur — Delcourt', 'Les deux branches se rejoignent : la Somme et la Loire-Atlantique.', 'registre des mariages'),
  nais('bernard', 'bernard', '1948-06-17', 'lyon', 'paul', 'suzanne'),
  nais('claire', 'claire', '1952-09-03', 'lyon', 'paul', 'suzanne'),
  nais('martine', 'martine', '1951-01-25', 'casa'),
  E('dem2', 'déménagement', '1962-07-02', 'lyon', [['martine', 'sujet']], 'départ de Casablanca', "La famille Fabre quitte le Maroc et s'installe à Lyon.", 'témoignage'),
  E('dip1', 'diplôme', '1972-06-30', 'lyon', [['bernard', 'sujet']], "diplôme d'ingénieur", 'École centrale de Lyon, promotion 1972.', 'diplôme'),
  E('m4', 'mariage', '1976-09-11', 'lyon', [['bernard', 'époux'], ['martine', 'épouse']], 'mariage Vasseur — Fabre', '', 'registre des mariages'),
  nais('thomas', 'thomas', '1979-11-08', 'lyon', 'bernard', 'martine'),
  nais('elodie', 'elodie', '1983-05-19', 'paris', 'bernard', 'martine'),
  dec('emile', 'emile', '1957-11-02', 'amiens'),
  dec('marguerite', 'marguerite', '1974-01-19', 'amiens'),
  dec('jeanne', 'jeanne', '1981-04-11', 'nantes'),
  dec('paul', 'paul', '1998-03-05', 'lyon'),
  dec('lucie', 'lucie', '2001-08-27', 'paris'),
  dec('suzanne', 'suzanne', '2009-10-14', 'lyon'),
  E('dip2', 'diplôme', '2002-06-21', 'lyon', [['thomas', 'sujet']], "master d'informatique", '', 'diplôme'),
  E('dem3', 'déménagement', '2005-03-15', 'paris', [['thomas', 'sujet']], 'installation à Paris', 'Rue Saint-Maur, dans le 11ᵉ.', 'bail'),
  E('emb2', 'embauche', '2009-01-12', 'paris', [['elodie', 'sujet']], 'première pige', 'Rubrique société.', 'contrat')
]
