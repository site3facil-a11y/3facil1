export type MetroBelemCityKey = 'belem' | 'ananindeua' | 'icoaraci' | 'marituba' | 'benevides';

export const METRO_BELEM_STREETS: Record<MetroBelemCityKey, string[]> = {
  belem: [
    'Av. Nazaré, Belém/PA',
    'Av. Governador José Malcher, Belém/PA',
    'Av. Almirante Barroso, Belém/PA',
    'Av. Presidente Vargas, Belém/PA',
    'Av. Magalhães Barata, Belém/PA',
    'Av. Duque de Caxias, Belém/PA',
    'Av. Conselheiro Furtado, Belém/PA',
    'Av. Gentil Bittencourt, Belém/PA',
    'Av. Visconde de Souza Franco (Doca), Belém/PA',
    'Av. Augusto Montenegro, Belém/PA',
    'Av. Pedro Álvares Cabral, Belém/PA',
    'Av. Romulo Maiorana, Belém/PA',
    'Rua Boaventura da Silva, Belém/PA',
    'Rua Antônio Barreto, Belém/PA',
    'Tv. Quintino Bocaiúva, Belém/PA',
    'Tv. Padre Eutíquio, Belém/PA',
  ],
  ananindeua: [
    'Rod. BR-316, Ananindeua/PA',
    'Av. Mário Covas, Ananindeua/PA',
    'Av. Independência, Ananindeua/PA',
    'Av. Cidade Nova, Ananindeua/PA',
    'Estrada da Providência, Ananindeua/PA',
    'Estrada do Icuí-Guajará, Ananindeua/PA',
    'Av. Três Corações, Ananindeua/PA',
    'Av. Dom Vicente Zico, Ananindeua/PA',
    'Av. Arterial 18, Ananindeua/PA',
  ],
  icoaraci: [
    'Rua Manoel Barata, Icoaraci, Belém/PA',
    'Rua Siqueira Mendes, Icoaraci, Belém/PA',
    'Av. Lopo de Castro, Icoaraci, Belém/PA',
    'Av. Dr. Lopo de Castro, Icoaraci, Belém/PA',
    'Rua Coronel Juvêncio Sarmento, Icoaraci, Belém/PA',
    'Estrada do Outeiro, Icoaraci, Belém/PA',
    'Tv. Soledade, Icoaraci, Belém/PA',
  ],
  marituba: [
    'Rod. BR-316, Marituba/PA',
    'Av. João Paulo II, Marituba/PA',
    'Rua Cláudio Barbosa da Silva, Marituba/PA',
    'Estrada da Pirelli, Marituba/PA',
    'Av. Fernando Guilhon, Marituba/PA',
    'Rua da Paz, Marituba/PA',
  ],
  benevides: [
    'Rod. BR-316, Benevides/PA',
    'Av. Joaquim Pereira de Queiroz, Benevides/PA',
    'Av. Augusto Meira Filho, Benfica, Benevides/PA',
    'Rua Paulino de Brito, Benevides/PA',
    'Estrada de Murinin, Benevides/PA',
    'Estrada de Santa Bárbara, Benevides/PA',
  ],
};

export const METRO_BELEM_NEIGHBORHOODS: Record<MetroBelemCityKey, string[]> = {
  belem: [
    'Nazaré',
    'Umarizal',
    'Marco',
    'Batista Campos',
    'Pedreira',
    'São Brás',
    'Reduto',
    'Campina',
    'Cidade Velha',
    'Jurunas',
    'Cremação',
    'Guamá',
    'Telégrafo',
    'Sacramenta',
    'Souza',
    'Parque Verde',
    'Tapanã',
    'Mangueirão',
    'Bengui',
    'Cabanagem',
    'Marambaia',
    'Val-de-Cans',
  ],
  ananindeua: [
    'Cidade Nova',
    'Coqueiro',
    'Icuí-Guajará',
    'Águas Lindas',
    'Águas Brancas',
    'Atalaia',
    'Guanabara',
    'Jaderlândia',
    'Levilândia',
    'Maguari',
    'Paar',
    'Providência',
    'Centro (Ananindeua)',
  ],
  icoaraci: [
    'Cruzeiro (Icoaraci)',
    'Ponta Grossa (Icoaraci)',
    'Campina de Icoaraci',
    'Agulha (Icoaraci)',
    'Maracacuera (Icoaraci)',
    'Águas Negras (Icoaraci)',
    'Parque Guajará (Icoaraci)',
    'Paracuri (Icoaraci)',
  ],
  marituba: [
    'Centro (Marituba)',
    'Almir Gabriel',
    'Bela Vista (Marituba)',
    'Decouville',
    'Dom Aristides',
    'Mirizal',
    'Nova União',
    'Novo Horizonte (Marituba)',
    'São José (Marituba)',
    'Uriboca',
  ],
  benevides: [
    'Centro (Benevides)',
    'Benfica',
    'Murinin',
    'Santa Maria (Benevides)',
    'Flores (Benevides)',
    'Independente (Benevides)',
    'Liberdade (Benevides)',
    'Santos Dumont (Benevides)',
  ],
};

export const METRO_BELEM_CITIES = [
  'Belém/PA',
  'Ananindeua/PA',
  'Icoaraci, Belém/PA',
  'Marituba/PA',
  'Benevides/PA',
];

const DEFAULT_ORDER: MetroBelemCityKey[] = [
  'belem',
  'ananindeua',
  'icoaraci',
  'marituba',
  'benevides',
];

function normalizeText(value?: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function resolveMetroCityKey(cityOrCityState?: string): MetroBelemCityKey {
  const norm = normalizeText(cityOrCityState);
  if (norm.includes('ananindeua')) return 'ananindeua';
  if (norm.includes('icoaraci')) return 'icoaraci';
  if (norm.includes('marituba')) return 'marituba';
  if (norm.includes('benevides')) return 'benevides';
  return 'belem';
}

function getOrderedKeys(cityInput?: string): MetroBelemCityKey[] {
  const primary = resolveMetroCityKey(cityInput);
  return [primary, ...DEFAULT_ORDER.filter((k) => k !== primary)];
}

/**
 * Retorna sugestões de ruas/avenidas priorizando a cidade/UF preenchida no formulário
 * e em seguida Belém e Região Metropolitana (Ananindeua, Icoaraci, Marituba e Benevides).
 */
export function getAddressSuggestions(cityInput?: string, stateInput?: string): string[] {
  const cityNorm = normalizeText(cityInput);
  const stateNorm = normalizeText(stateInput);

  // Se o usuário informou explicitamente outra cidade fora da RMB/PA, não força ruas erradas antes do contexto
  const isMetroOrDefault =
    !cityNorm ||
    DEFAULT_ORDER.some((k) => cityNorm.includes(k)) ||
    stateNorm === 'pa' ||
    cityNorm.includes('/pa');

  if (!isMetroOrDefault) {
    return [];
  }

  return getOrderedKeys(cityInput).flatMap((k) => METRO_BELEM_STREETS[k]);
}

/**
 * Retorna sugestões de bairros priorizando a cidade/UF preenchida no formulário
 * e em seguida Belém e Região Metropolitana (Ananindeua, Icoaraci, Marituba e Benevides).
 */
export function getNeighborhoodSuggestions(cityInput?: string, stateInput?: string): string[] {
  const cityNorm = normalizeText(cityInput);
  const stateNorm = normalizeText(stateInput);

  const isMetroOrDefault =
    !cityNorm ||
    DEFAULT_ORDER.some((k) => cityNorm.includes(k)) ||
    stateNorm === 'pa' ||
    cityNorm.includes('/pa');

  if (!isMetroOrDefault) {
    return [];
  }

  return getOrderedKeys(cityInput).flatMap((k) => METRO_BELEM_NEIGHBORHOODS[k]);
}

export function getMetroStreetPlaceholder(cityInput?: string): string {
  if (!String(cityInput || '').trim()) {
    return 'Ex: Rua Principal, 123';
  }
  const key = resolveMetroCityKey(cityInput);
  switch (key) {
    case 'ananindeua':
      return 'Ex: Av. Mário Covas, 1500';
    case 'icoaraci':
      return 'Ex: Rua Manoel Barata, 450';
    case 'marituba':
      return 'Ex: Rod. BR-316, KM 12';
    case 'benevides':
      return 'Ex: Av. Joaquim Pereira de Queiroz, 200';
    default:
      return String(cityInput).toLowerCase().includes('bel')
        ? 'Ex: Av. Nazaré, 1200'
        : 'Ex: Rua Principal, 123';
  }
}

export function getMetroNeighborhoodPlaceholder(cityInput?: string): string {
  if (!String(cityInput || '').trim()) {
    return 'Ex: Centro';
  }
  const key = resolveMetroCityKey(cityInput);
  switch (key) {
    case 'ananindeua':
      return 'Ex: Cidade Nova, Coqueiro';
    case 'icoaraci':
      return 'Ex: Cruzeiro, Ponta Grossa';
    case 'marituba':
      return 'Ex: Centro, Nova União';
    case 'benevides':
      return 'Ex: Benfica, Centro';
    default:
      return String(cityInput).toLowerCase().includes('bel')
        ? 'Ex: Nazaré, Umarizal, Marco'
        : 'Ex: Centro';
  }
}
