export interface CameroonTown {
  name: string;
  region: string;
  lat: number;
  lng: number;
}

export const CAMEROON_TOWNS: CameroonTown[] = [
  { name: 'Bamenda', region: 'North-West', lat: 5.9597, lng: 10.1460 },
  { name: 'Douala', region: 'Littoral', lat: 4.0511, lng: 9.7679 },
  { name: 'Yaoundé', region: 'Centre', lat: 3.8480, lng: 11.5021 },
  { name: 'Buea', region: 'South-West', lat: 4.1527, lng: 9.2410 },
  { name: 'Limbe', region: 'South-West', lat: 4.0242, lng: 9.2149 },
  { name: 'Bafoussam', region: 'West', lat: 5.4778, lng: 10.4176 },
  { name: 'Garoua', region: 'North', lat: 9.3014, lng: 13.3977 },
  { name: 'Kumba', region: 'South-West', lat: 4.6363, lng: 9.4469 },
  { name: 'Maroua', region: 'Far North', lat: 10.5910, lng: 14.3159 },
  { name: 'Ngaoundéré', region: 'Adamawa', lat: 7.3167, lng: 13.5833 },
  { name: 'Bertoua', region: 'East', lat: 4.5773, lng: 13.6846 },
  { name: 'Ebolowa', region: 'South', lat: 2.9000, lng: 11.1500 },
  { name: 'Kribi', region: 'South', lat: 2.9373, lng: 9.9077 },
  { name: 'Nkongsamba', region: 'Littoral', lat: 4.9547, lng: 9.9404 },
  { name: 'Edéa', region: 'Littoral', lat: 3.8000, lng: 10.1333 },
  { name: 'Dschang', region: 'West', lat: 5.4439, lng: 10.0533 },
  { name: 'Mbouda', region: 'West', lat: 5.6261, lng: 10.2542 },
  { name: 'Foumban', region: 'West', lat: 5.7266, lng: 10.8987 },
  { name: 'Foumbot', region: 'West', lat: 5.5080, lng: 10.6325 },
  { name: 'Bafang', region: 'West', lat: 5.1571, lng: 10.1771 },
  { name: 'Bangangté', region: 'West', lat: 5.1408, lng: 10.5253 },
  { name: 'Bandjoun', region: 'West', lat: 5.3757, lng: 10.4133 },
  { name: 'Baham', region: 'West', lat: 5.3340, lng: 10.3881 },
  { name: 'Bana', region: 'West', lat: 5.1460, lng: 10.2750 },
  { name: 'Melong', region: 'Littoral', lat: 5.1218, lng: 9.9614 },
  { name: 'Loum', region: 'Littoral', lat: 4.7182, lng: 9.7351 },
  { name: 'Mbanga', region: 'Littoral', lat: 4.5016, lng: 9.5671 },
  { name: 'Manjo', region: 'Littoral', lat: 4.8428, lng: 9.8217 },
  { name: 'Penja', region: 'Littoral', lat: 4.6391, lng: 9.6799 },
  { name: 'Njombé', region: 'Littoral', lat: 4.5833, lng: 9.6500 },
  { name: 'Tiko', region: 'South-West', lat: 4.0750, lng: 9.3600 },
  { name: 'Mutengene', region: 'South-West', lat: 4.0913, lng: 9.3144 },
  { name: 'Muyuka', region: 'South-West', lat: 4.2898, lng: 9.4103 },
  { name: 'Mamfe', region: 'South-West', lat: 5.7513, lng: 9.3137 },
  { name: 'Tombel', region: 'South-West', lat: 4.7440, lng: 9.6690 },
  { name: 'Bangem', region: 'South-West', lat: 5.0830, lng: 9.7670 },
  { name: 'Ekondo-Titi', region: 'South-West', lat: 4.6500, lng: 9.0167 },
  { name: 'Mundemba', region: 'South-West', lat: 4.9479, lng: 8.8724 },
  { name: 'Fontem', region: 'South-West', lat: 5.4685, lng: 9.8818 },
  { name: 'Kumbo', region: 'North-West', lat: 6.2000, lng: 10.6667 },
  { name: 'Nkambe', region: 'North-West', lat: 6.6333, lng: 10.6667 },
  { name: 'Wum', region: 'North-West', lat: 6.3833, lng: 10.0667 },
  { name: 'Ndop', region: 'North-West', lat: 5.9990, lng: 10.4530 },
  { name: 'Mbengwi', region: 'North-West', lat: 6.0167, lng: 10.0000 },
  { name: 'Fundong', region: 'North-West', lat: 6.2500, lng: 10.2667 },
  { name: 'Bali', region: 'North-West', lat: 5.8874, lng: 10.0118 },
  { name: 'Batibo', region: 'North-West', lat: 5.8333, lng: 9.8500 },
  { name: 'Santa', region: 'North-West', lat: 5.8000, lng: 10.1667 },
  { name: 'Bambili', region: 'North-West', lat: 5.9980, lng: 10.2580 },
  { name: 'Mbalmayo', region: 'Centre', lat: 3.5167, lng: 11.5000 },
  { name: 'Bafia', region: 'Centre', lat: 4.7500, lng: 11.2333 },
  { name: 'Obala', region: 'Centre', lat: 4.1667, lng: 11.5333 },
  { name: 'Mfou', region: 'Centre', lat: 3.7167, lng: 11.6333 },
  { name: 'Nanga-Eboko', region: 'Centre', lat: 4.6833, lng: 12.3667 },
  { name: 'Eséka', region: 'Centre', lat: 3.6500, lng: 10.7667 },
  { name: 'Akonolinga', region: 'Centre', lat: 3.7667, lng: 12.2500 },
  { name: 'Sangmélima', region: 'South', lat: 2.9333, lng: 11.9833 },
  { name: 'Ambam', region: 'South', lat: 2.3833, lng: 11.2833 },
  { name: 'Campo', region: 'South', lat: 2.3667, lng: 9.8167 },
  { name: 'Batouri', region: 'East', lat: 4.4333, lng: 14.3667 },
  { name: 'Abong-Mbang', region: 'East', lat: 3.9833, lng: 13.1833 },
  { name: 'Yokadouma', region: 'East', lat: 3.5167, lng: 15.0500 },
  { name: 'Garoua-Boulaï', region: 'East', lat: 5.8833, lng: 14.5500 },
  { name: 'Meiganga', region: 'Adamawa', lat: 6.5167, lng: 14.3000 },
  { name: 'Tibati', region: 'Adamawa', lat: 6.4667, lng: 12.6333 },
  { name: 'Banyo', region: 'Adamawa', lat: 6.7500, lng: 11.8167 },
  { name: 'Tignère', region: 'Adamawa', lat: 7.3667, lng: 12.6500 },
  { name: 'Guider', region: 'North', lat: 9.9333, lng: 13.9500 },
  { name: 'Figuil', region: 'North', lat: 9.7500, lng: 13.9667 },
  { name: 'Poli', region: 'North', lat: 8.4756, lng: 13.2410 },
  { name: 'Touboro', region: 'North', lat: 7.7667, lng: 15.3667 },
  { name: 'Kousséri', region: 'Far North', lat: 12.0769, lng: 15.0306 },
  { name: 'Mokolo', region: 'Far North', lat: 10.7424, lng: 13.8023 },
  { name: 'Yagoua', region: 'Far North', lat: 10.3411, lng: 15.2329 },
  { name: 'Mora', region: 'Far North', lat: 11.0461, lng: 14.1401 },
  { name: 'Kaélé', region: 'Far North', lat: 10.1092, lng: 14.4508 },
];

export const CAMEROON_TOWN_NAMES: string[] = CAMEROON_TOWNS.map((t) => t.name);

export function getTownCoordinates(townName: string): { lat: number; lng: number } | null {
  const clean = townName.trim().toLowerCase();
  const match = CAMEROON_TOWNS.find((t) => t.name.toLowerCase() === clean);
  return match ? { lat: match.lat, lng: match.lng } : null;
}

export function calculateTownDistanceKm(townA: string, townB: string): number | null {
  if (!townA || !townB) return null;
  if (townA.trim().toLowerCase() === townB.trim().toLowerCase()) return 0;
  const coordsA = getTownCoordinates(townA);
  const coordsB = getTownCoordinates(townB);
  if (!coordsA || !coordsB) return null;

  const R = 6371;
  const dLat = ((coordsB.lat - coordsA.lat) * Math.PI) / 180;
  const dLng = ((coordsB.lng - coordsA.lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((coordsA.lat * Math.PI) / 180) *
      Math.cos((coordsB.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}
