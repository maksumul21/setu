/**
 * Demo medicine catalogue: common generics used in Bangladeshi public facilities with
 * widely-sold local brand names. Each brand becomes one row in `medicines`.
 *
 * NOTE: For demo purposes only. Brand ↔ manufacturer data must be verified against the
 * DGDA registered-drug list before any real use.
 *
 * Format: [generic_name, strength, form, is_antibiotic, brands[]]
 */
export type CatalogRow = [string, string, string, boolean, string[]];

export const MEDICINE_CATALOG: CatalogRow[] = [
  // --- Analgesics / antipyretics / NSAIDs
  ['Paracetamol', '500 mg', 'tablet', false, ['Napa', 'Ace', 'Reset', 'Fast', 'Renova']],
  ['Paracetamol', '120 mg/5 ml', 'syrup', false, ['Napa', 'Ace']],
  ['Paracetamol + Caffeine', '500 mg + 65 mg', 'tablet', false, ['Napa Extra', 'Ace Plus']],
  ['Ibuprofen', '400 mg', 'tablet', false, ['Inflam', 'Profen']],
  ['Diclofenac Sodium', '50 mg', 'tablet', false, ['Clofenac', 'Voltalin']],
  ['Naproxen', '500 mg', 'tablet', false, ['Naprosyn', 'Napro-A']],
  ['Ketorolac', '10 mg', 'tablet', false, ['Rolac', 'Torax']],
  ['Aspirin', '75 mg', 'tablet', false, ['Ecosprin', 'Disprin CV']],
  ['Mefenamic Acid', '250 mg', 'capsule', false, ['Ponstan']],

  // --- Antibiotics
  ['Amoxicillin', '500 mg', 'capsule', true, ['Moxacil', 'Tycil', 'Fimoxyl', 'Amoxil']],
  ['Amoxicillin', '125 mg/5 ml', 'syrup', true, ['Moxacil', 'Tycil']],
  ['Amoxicillin + Clavulanic Acid', '625 mg', 'tablet', true, ['Moxaclav', 'Fimoxyclav', 'Clavam']],
  ['Azithromycin', '500 mg', 'tablet', true, ['Zimax', 'Azithrocin', 'Tridosil', 'Azin']],
  ['Azithromycin', '200 mg/5 ml', 'syrup', true, ['Zimax', 'Tridosil']],
  ['Ciprofloxacin', '500 mg', 'tablet', true, ['Ciprocin', 'Neofloxin', 'Cipro-A', 'Beuflox']],
  ['Levofloxacin', '500 mg', 'tablet', true, ['Levox', 'Leflox', 'Levoking']],
  ['Metronidazole', '400 mg', 'tablet', true, ['Flagyl', 'Amodis', 'Filmet', 'Metryl']],
  ['Metronidazole', '200 mg/5 ml', 'syrup', true, ['Amodis', 'Filmet']],
  ['Cefixime', '200 mg', 'capsule', true, ['Cef-3', 'Triocim', 'Emixef', 'Roxim']],
  ['Cefuroxime', '500 mg', 'tablet', true, ['Kilbac', 'Furocef', 'Cefotil']],
  ['Cefradine', '500 mg', 'capsule', true, ['Sefrad', 'Lebac']],
  ['Ceftriaxone', '1 g', 'injection', true, ['Ceftron', 'Arixon', 'Traxon']],
  ['Flucloxacillin', '500 mg', 'capsule', true, ['Fluclox', 'Phylopen']],
  ['Doxycycline', '100 mg', 'capsule', true, ['Doxicap', 'Doxacil']],
  ['Clarithromycin', '500 mg', 'tablet', true, ['Klaricid', 'Claricin', 'Remac']],
  ['Cotrimoxazole', '960 mg', 'tablet', true, ['Cotrim DS', 'Septrin DS']],
  ['Nitrofurantoin', '100 mg', 'capsule', true, ['Nitrofur', 'Furadantin']],
  ['Erythromycin', '500 mg', 'tablet', true, ['Erythrox', 'Etrocin']],

  // --- Antifungal / antiparasitic
  ['Fluconazole', '150 mg', 'capsule', false, ['Flugal', 'Omastin']],
  ['Clotrimazole', '1%', 'cream', false, ['Canesten', 'Clotrim']],
  ['Albendazole', '400 mg', 'tablet', false, ['Almex', 'Alben', 'Zentel']],
  ['Mebendazole', '100 mg', 'tablet', false, ['Ermox', 'Meben']],
  ['Ivermectin', '6 mg', 'tablet', false, ['Scabo', 'Iversul']],
  ['Permethrin', '5%', 'cream', false, ['Lice Off', 'Permin']],

  // --- GI
  ['Omeprazole', '20 mg', 'capsule', false, ['Seclo', 'Losectil', 'Opal', 'Omenix']],
  ['Esomeprazole', '20 mg', 'tablet', false, ['Sergel', 'Maxpro', 'Esonix', 'Nexum']],
  ['Esomeprazole', '40 mg', 'tablet', false, ['Sergel', 'Maxpro', 'Esonix']],
  ['Pantoprazole', '20 mg', 'tablet', false, ['Pantonix', 'Topra', 'Pantid']],
  ['Famotidine', '20 mg', 'tablet', false, ['Famotack', 'Famodin']],
  ['Antacid (Al + Mg hydroxide)', '250 mg + 400 mg', 'tablet', false, ['Antacid Plus', 'Entacyd Plus']],
  ['Antacid (Al + Mg hydroxide)', 'suspension', 'syrup', false, ['Entacyd Plus', 'Antacid Plus']],
  ['Domperidone', '10 mg', 'tablet', false, ['Motigut', 'Omidon', 'Domiren']],
  ['Ondansetron', '8 mg', 'tablet', false, ['Emistat', 'Onaseron', 'Anset']],
  ['Hyoscine Butylbromide', '10 mg', 'tablet', false, ['Buscopan', 'Hyoscin']],
  ['Drotaverine', '40 mg', 'tablet', false, ['Drotin', 'Dotarin']],
  ['Loperamide', '2 mg', 'capsule', false, ['Imotil', 'Loperin']],
  ['Lactulose', '3.35 g/5 ml', 'syrup', false, ['Avolac', 'Laxolac']],
  ['Oral Rehydration Salts', '20.5 g', 'sachet', false, ['Orsaline-N', 'ORS-Square', 'Orsol']],
  ['Zinc Sulfate', '20 mg', 'tablet', false, ['Zinc B', 'Zinkid']],
  ['Zinc Sulfate', '10 mg/5 ml', 'syrup', false, ['Zinc B', 'Baby Zinc']],

  // --- Allergy / respiratory
  ['Cetirizine', '10 mg', 'tablet', false, ['Alatrol', 'Atrizin', 'Cetizin']],
  ['Levocetirizine', '5 mg', 'tablet', false, ['Seasonix', 'Xyzal']],
  ['Fexofenadine', '120 mg', 'tablet', false, ['Fexo', 'Fenadin', 'Telfast']],
  ['Fexofenadine', '180 mg', 'tablet', false, ['Fexo', 'Fenadin']],
  ['Loratadine', '10 mg', 'tablet', false, ['Loratin', 'Clarityne']],
  ['Desloratadine', '5 mg', 'tablet', false, ['Deslor', 'Aerius']],
  ['Chlorpheniramine', '4 mg', 'tablet', false, ['Histacin', 'Piriton']],
  ['Montelukast', '10 mg', 'tablet', false, ['Monas', 'Montene', 'Odmon', 'Provair']],
  ['Montelukast', '4 mg', 'tablet', false, ['Monas', 'Montene']],
  ['Salbutamol', '4 mg', 'tablet', false, ['Sultolin', 'Brodil']],
  ['Salbutamol', '2 mg/5 ml', 'syrup', false, ['Sultolin', 'Brodil']],
  ['Salbutamol', '100 mcg', 'inhaler', false, ['Ventolin', 'Azmasol', 'Sultolin']],
  ['Ambroxol', '15 mg/5 ml', 'syrup', false, ['Ambrox', 'Mucosol']],
  ['Bromhexine', '8 mg', 'tablet', false, ['Bromex', 'Bisolvon']],
  ['Dextromethorphan', '10 mg/5 ml', 'syrup', false, ['Dextrim', 'Tusca']],

  // --- Diabetes
  ['Metformin', '500 mg', 'tablet', false, ['Comet', 'Bigmet', 'Glucomin', 'Informet']],
  ['Metformin', '850 mg', 'tablet', false, ['Comet', 'Bigmet']],
  ['Gliclazide', '80 mg', 'tablet', false, ['Comprid', 'Diamicron', 'Glucozid']],
  ['Glimepiride', '2 mg', 'tablet', false, ['Secrin', 'Amaryl', 'Diaryl']],
  ['Sitagliptin', '50 mg', 'tablet', false, ['Sitaglip', 'Januvia']],

  // --- Cardiovascular
  ['Amlodipine', '5 mg', 'tablet', false, ['Amdocal', 'Camlodin', 'Amlopin', 'Norvasc']],
  ['Losartan Potassium', '50 mg', 'tablet', false, ['Angilock', 'Osartil', 'Losart', 'Rosatan']],
  ['Losartan + Hydrochlorothiazide', '50 mg + 12.5 mg', 'tablet', false, ['Angilock Plus', 'Osartil Plus']],
  ['Atenolol', '50 mg', 'tablet', false, ['Tenoren', 'Atenol']],
  ['Bisoprolol', '5 mg', 'tablet', false, ['Bisocor', 'Concor']],
  ['Furosemide', '40 mg', 'tablet', false, ['Lasix', 'Fusid']],
  ['Hydrochlorothiazide', '25 mg', 'tablet', false, ['Hydrozide']],
  ['Atorvastatin', '10 mg', 'tablet', false, ['Atova', 'Anzitor', 'Lipitor']],
  ['Rosuvastatin', '10 mg', 'tablet', false, ['Rosuva', 'Rovast', 'Crestor']],
  ['Simvastatin', '20 mg', 'tablet', false, ['Simvas', 'Zocor']],
  ['Clopidogrel', '75 mg', 'tablet', false, ['Anclog', 'Clopid', 'Plavix']],
  ['Warfarin', '5 mg', 'tablet', false, ['Warin', 'Marfarin']],
  ['Glyceryl Trinitrate', '0.5 mg', 'tablet', false, ['Nitrocard']],

  // --- Steroids / others
  ['Prednisolone', '5 mg', 'tablet', false, ['Cortan', 'Precodil']],
  ['Dexamethasone', '0.5 mg', 'tablet', false, ['Oradexon', 'Decason']],
  ['Levothyroxine', '50 mcg', 'tablet', false, ['Thyrox', 'Euthyrox']],

  // --- Vitamins / minerals
  ['Calcium Carbonate + Vitamin D3', '500 mg + 200 IU', 'tablet', false, ['Calbo D', 'Ostocal D', 'Cal-D']],
  ['Ferrous Fumarate + Folic Acid', '200 mg + 0.2 mg', 'capsule', false, ['Feofol', 'Folfetab']],
  ['Folic Acid', '5 mg', 'tablet', false, ['Folison', 'Folic-5']],
  ['Vitamin B Complex', '—', 'tablet', false, ['B-50 Forte', 'Becosules']],
  ['Vitamin D3', '20000 IU', 'capsule', false, ['D-Rise', 'Dcal']],
];

/** Common Bangla/colloquial spoken names → generic, used by search and AI matching later. */
export const MEDICINE_ALIASES: Record<string, string> = {
  'প্যারাসিটামল': 'Paracetamol',
  'নাপা': 'Paracetamol',
  'অ্যামোক্সিসিলিন': 'Amoxicillin',
  'এজিথ্রোমাইসিন': 'Azithromycin',
  'সিপ্রোফ্লক্সাসিন': 'Ciprofloxacin',
  'মেট্রোনিডাজল': 'Metronidazole',
  'ওমিপ্রাজল': 'Omeprazole',
  'ইসোমিপ্রাজল': 'Esomeprazole',
  'সেটিরিজিন': 'Cetirizine',
  'মেটফরমিন': 'Metformin',
  'অ্যামলোডিপিন': 'Amlodipine',
  'লোসারটান': 'Losartan Potassium',
  'স্যালবিউটামল': 'Salbutamol',
  'স্যালাইন': 'Oral Rehydration Salts',
  'ওরস্যালাইন': 'Oral Rehydration Salts',
};
