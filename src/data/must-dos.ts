import { categoryForOsm } from './places';
import { isBuiltInCategory, type Category, type Memory } from './journey';
import type { Destination } from './destinations';
import { normalize } from './gazetteer';

// Must-dos for a trip being planned. Two layers:
//   1. A small hand-picked list for the places our travelers go most (below).
//   2. "See" and "Do" listings from Wikivoyage for anywhere else (src/lib/wikivoyage.ts).
// Every line is a plain description of what the place is. No "best in the world" claims unless a
// source backs them, and none of the picks below make one.

export const mustDoTags = ['Beach', 'Surfing', 'Diving', 'Nature', 'Trek', 'Adventure', 'Food', 'Markets', 'Culture', 'Temples', 'Nightlife'] as const;
export type MustDoTag = typeof mustDoTags[number];

export interface MustDo {
  id: string; name: string; why: string; tag: MustDoTag;
  coordinates: [number, number]; region: string; country: string;
  // Where the line came from: our own list, or a Wikivoyage page (linked for attribution).
  source: 'wanderme' | 'wikivoyage';
}

type PickRow = [name: string, region: string, lat: number, lng: number, tag: MustDoTag, why: string];
interface CuratedDestination { country: string; names: string[]; picks: PickRow[] }

// Coordinates are to the town or landmark, close enough to pin; travelers can move a stop later.
const curated: CuratedDestination[] = [
  { country: 'Thailand', names: ['Thailand'], picks: [
    ['Grand Palace and Wat Phra Kaew', 'Bangkok', 13.7500, 100.4913, 'Culture', 'The old royal palace in Bangkok, home of the Emerald Buddha.'],
    ['Phi Phi Islands', 'Krabi', 7.7407, 98.7784, 'Beach', 'Limestone islands with day boats from Phuket and Krabi; Maya Bay is here.'],
    ['Railay Beach', 'Krabi', 8.0110, 98.8378, 'Adventure', 'Beaches reached only by boat, known for rock climbing on the cliffs.'],
    ['Surf lessons at Kata Beach', 'Phuket', 7.8206, 98.2976, 'Surfing', 'Phuket gets surfable waves in the monsoon, roughly May to October. Good for beginners.'],
    ['Similan Islands', 'Phang Nga', 8.6500, 97.6430, 'Diving', 'A marine national park for diving and snorkelling, open about mid October to mid May.'],
    ['Doi Suthep', 'Chiang Mai', 18.8048, 98.9216, 'Temples', 'A hilltop temple above Chiang Mai, up 300 or so steps.'],
    ['Chatuchak Weekend Market', 'Bangkok', 13.7999, 100.5505, 'Markets', 'Bangkok’s huge weekend market for food, clothes and souvenirs.'],
  ] },
  { country: 'Thailand', names: ['Bangkok', 'Krung Thep Maha Nakhon'], picks: [
    ['Grand Palace and Wat Phra Kaew', 'Bangkok', 13.7500, 100.4913, 'Culture', 'The old royal palace, home of the Emerald Buddha. Cover shoulders and knees.'],
    ['Wat Pho', 'Bangkok', 13.7465, 100.4927, 'Temples', 'Temple of the giant reclining Buddha, and a traditional Thai massage school.'],
    ['Wat Arun', 'Bangkok', 13.7437, 100.4888, 'Temples', 'Riverside temple, a short ferry across the Chao Phraya from Wat Pho.'],
    ['Yaowarat street food', 'Bangkok', 13.7404, 100.5096, 'Food', 'Chinatown’s main road fills with food stalls after dark.'],
    ['Chatuchak Weekend Market', 'Bangkok', 13.7999, 100.5505, 'Markets', 'Thousands of stalls, open Saturday and Sunday.'],
  ] },
  { country: 'Thailand', names: ['Phuket'], picks: [
    ['Surf lessons at Kata Beach', 'Phuket', 7.8206, 98.2976, 'Surfing', 'Waves come with the monsoon, roughly May to October. Surf schools rent boards.'],
    ['Big Buddha', 'Phuket', 7.8276, 98.3128, 'Temples', 'A 45 metre white marble Buddha on a hilltop with island views.'],
    ['Old Phuket Town', 'Phuket', 7.8846, 98.3880, 'Culture', 'Colourful Sino-Portuguese shophouses, cafés and a Sunday walking street.'],
    ['Phang Nga Bay', 'Phang Nga', 8.2747, 98.5009, 'Nature', 'Limestone towers in the sea, by boat or kayak. James Bond Island is here.'],
    ['Phi Phi Islands', 'Krabi', 7.7407, 98.7784, 'Beach', 'A day boat trip from Phuket; snorkel stops and Maya Bay.'],
    ['Promthep Cape', 'Phuket', 7.7623, 98.3054, 'Nature', 'The island’s southern tip, a popular sunset spot.'],
  ] },
  { country: 'Thailand', names: ['Krabi'], picks: [
    ['Railay Beach', 'Krabi', 8.0110, 98.8378, 'Adventure', 'Reached only by boat; rock climbing, Phra Nang cave beach.'],
    ['Four Islands boat trip', 'Krabi', 7.9650, 98.8090, 'Beach', 'Long-tail boats to Poda, Chicken Island and Tup Island sandbars.'],
    ['Tiger Cave Temple', 'Krabi', 8.1263, 98.9237, 'Temples', 'About 1,260 steps up to a viewpoint over Krabi.'],
    ['Hong Islands', 'Krabi', 8.0780, 98.6770, 'Nature', 'A lagoon ringed by cliffs, by boat or kayak.'],
    ['Emerald Pool', 'Krabi', 7.9230, 99.2620, 'Nature', 'A natural hot spring pool in the forest.'],
  ] },
  { country: 'Thailand', names: ['Chiang Mai'], picks: [
    ['Doi Suthep', 'Chiang Mai', 18.8048, 98.9216, 'Temples', 'Hilltop temple overlooking the city.'],
    ['Wat Chedi Luang', 'Chiang Mai', 18.7869, 98.9865, 'Temples', 'A ruined 15th century chedi in the old city.'],
    ['Sunday Walking Street', 'Chiang Mai', 18.7877, 98.9933, 'Markets', 'Food and crafts along Ratchadamnoen Road every Sunday evening.'],
    ['Elephant Nature Park', 'Chiang Mai', 19.2160, 98.8590, 'Nature', 'A rescue sanctuary with no riding; book ahead.'],
    ['Doi Inthanon', 'Chiang Mai', 18.5885, 98.4870, 'Trek', 'Thailand’s highest mountain, with waterfalls and trails.'],
  ] },
  { country: 'India', names: ['Goa'], picks: [
    ['Basilica of Bom Jesus, Old Goa', 'Goa', 15.5009, 73.9116, 'Culture', 'Part of the Churches and Convents of Goa UNESCO World Heritage Site.'],
    ['Fontainhas', 'Goa', 15.4970, 73.8330, 'Culture', 'Panaji’s old Latin Quarter of painted Portuguese-era houses.'],
    ['Anjuna Flea Market', 'Goa', 15.5736, 73.7407, 'Markets', 'Wednesday market by the beach, in season (about November to April).'],
    ['Surf lessons at Morjim', 'Goa', 15.6290, 73.7210, 'Surfing', 'Small, gentle waves in North Goa; local schools teach beginners.'],
    ['Dudhsagar Falls', 'Goa', 15.3144, 74.3143, 'Nature', 'A tall waterfall on the Goa and Karnataka border, fullest after the monsoon.'],
    ['Palolem Beach', 'Goa', 15.0100, 74.0232, 'Beach', 'A calm crescent beach in South Goa, good for kayaking.'],
    ['Scuba at Grande Island', 'Goa', 15.3580, 73.7700, 'Diving', 'Beginner dives and snorkelling off the coast near Vasco.'],
  ] },
  { country: 'India', names: ['Kerala'], picks: [
    ['Alleppey backwaters houseboat', 'Kerala', 9.4981, 76.3388, 'Nature', 'Overnight houseboats through canals and lakes.'],
    ['Munnar tea gardens', 'Kerala', 10.0889, 77.0595, 'Nature', 'Hills covered in tea estates; walks and a tea museum.'],
    ['Fort Kochi', 'Kerala', 9.9680, 76.2420, 'Culture', 'Chinese fishing nets, old churches and a Kathakali show in the evening.'],
    ['Surfing at Varkala', 'Kerala', 8.7330, 76.7030, 'Surfing', 'Cliff-top town with surf schools on the beach below.'],
    ['Periyar Tiger Reserve', 'Kerala', 9.6040, 77.1610, 'Nature', 'Boat rides and guided walks near Thekkady.'],
  ] },
  { country: 'Indonesia', names: ['Bali'], picks: [
    ['Surf lessons at Kuta Beach', 'Bali', -8.7180, 115.1690, 'Surfing', 'Sandy beach breaks where most Bali surf schools start beginners.'],
    ['Uluwatu', 'Bali', -8.8291, 115.0849, 'Surfing', 'Reef breaks for experienced surfers, and a cliff temple with an evening Kecak dance.'],
    ['Tegallalang rice terraces', 'Bali', -8.4325, 115.2795, 'Nature', 'Stepped rice fields north of Ubud.'],
    ['Mount Batur sunrise trek', 'Bali', -8.2420, 115.3750, 'Trek', 'A pre-dawn hike up an active volcano, about two hours up.'],
    ['Tirta Empul', 'Bali', -8.4153, 115.3153, 'Temples', 'A water temple where visitors bathe in the holy springs.'],
    ['Nusa Penida', 'Bali', -8.7509, 115.4746, 'Beach', 'Island day trip by boat; Kelingking cliff and manta snorkelling.'],
  ] },
  { country: 'Sri Lanka', names: ['Sri Lanka'], picks: [
    ['Sigiriya', 'Central Province', 7.9570, 80.7603, 'Culture', 'A rock fortress with frescoes, a UNESCO World Heritage Site.'],
    ['Surfing at Arugam Bay', 'Eastern Province', 6.8400, 81.8360, 'Surfing', 'East coast surf town; the season runs roughly April to October.'],
    ['Nine Arches Bridge, Ella', 'Uva Province', 6.8768, 81.0608, 'Nature', 'A colonial railway bridge in tea country; take the train from Kandy.'],
    ['Temple of the Tooth, Kandy', 'Central Province', 7.2936, 80.6413, 'Temples', 'Houses a tooth relic of the Buddha.'],
    ['Galle Fort', 'Southern Province', 6.0260, 80.2170, 'Culture', 'A walled old town by the sea, a UNESCO World Heritage Site.'],
    ['Yala National Park', 'Southern Province', 6.3720, 81.5200, 'Nature', 'Jeep safaris; leopards are often seen here.'],
  ] },
  { country: 'Maldives', names: ['Maldives'], picks: [
    ['Hanifaru Bay, Baa Atoll', 'Baa Atoll', 5.1700, 73.1400, 'Diving', 'Snorkel with manta rays, mainly June to November.'],
    ['Surfing at Thulusdhoo', 'Kaafu Atoll', 4.3740, 73.6500, 'Surfing', 'A local island near Malé with a well known reef break.'],
    ['Maafushi', 'Kaafu Atoll', 3.9430, 73.4900, 'Beach', 'A local island with guesthouses, a cheaper base than a resort.'],
    ['Malé fish market', 'Malé', 4.1770, 73.5070, 'Food', 'The capital’s morning market, close to the ferry terminal.'],
  ] },
  { country: 'India', names: ['Manali', 'Himachal Pradesh'], picks: [
    ['Paragliding at Solang Valley', 'Himachal Pradesh', 32.3166, 77.1570, 'Adventure', 'Tandem flights above the valley, snow in winter.'],
    ['Hadimba Temple', 'Himachal Pradesh', 32.2480, 77.1810, 'Temples', 'A wooden temple in a cedar forest.'],
    ['Old Manali', 'Himachal Pradesh', 32.2580, 77.1820, 'Food', 'Cafés and guesthouses along the river.'],
    ['Atal Tunnel to Sissu', 'Himachal Pradesh', 32.4040, 77.1490, 'Nature', 'Drive under the Rohtang Pass to the Lahaul valley.'],
    ['Kheerganga trek', 'Himachal Pradesh', 32.0050, 77.4980, 'Trek', 'A day hike in the Parvati valley to hot springs.'],
  ] },
  { country: 'India', names: ['Ladakh', 'Leh'], picks: [
    ['Pangong Tso', 'Ladakh', 33.7590, 78.6640, 'Nature', 'A high-altitude lake that changes colour through the day. Needs a permit.'],
    ['Nubra Valley via Khardung La', 'Ladakh', 34.6000, 77.5500, 'Nature', 'Over a high mountain pass to sand dunes and Diskit monastery.'],
    ['Leh Palace', 'Ladakh', 34.1660, 77.5860, 'Culture', 'A 17th century palace above the old town.'],
    ['Thiksey Monastery', 'Ladakh', 34.0560, 77.6670, 'Temples', 'Hilltop monastery; morning prayers are open to visitors.'],
  ] },
  { country: 'India', names: ['Rajasthan', 'Jaipur', 'Udaipur', 'Jodhpur', 'Jaisalmer'], picks: [
    ['Amber Fort', 'Rajasthan', 26.9855, 75.8513, 'Culture', 'A hilltop fort palace outside Jaipur.'],
    ['Hawa Mahal', 'Rajasthan', 26.9239, 75.8267, 'Culture', 'Jaipur’s pink sandstone “palace of winds”.'],
    ['City Palace, Udaipur', 'Rajasthan', 24.5764, 73.6835, 'Culture', 'A palace on Lake Pichola; take a boat at sunset.'],
    ['Mehrangarh Fort', 'Rajasthan', 26.2979, 73.0186, 'Culture', 'A fort over Jodhpur’s blue old city.'],
    ['Sam Sand Dunes', 'Rajasthan', 26.8400, 70.5000, 'Adventure', 'Camel rides and desert camps outside Jaisalmer.'],
  ] },
  { country: 'India', names: ['Andaman and Nicobar Islands', 'Andaman Islands', 'Andaman', 'Havelock Island', 'Swaraj Dweep'], picks: [
    ['Radhanagar Beach', 'Andaman and Nicobar Islands', 11.9840, 92.9510, 'Beach', 'A long white sand beach on Swaraj Dweep (Havelock).'],
    ['Scuba diving at Havelock', 'Andaman and Nicobar Islands', 12.0000, 92.9600, 'Diving', 'Dive schools run beginner courses and reef dives.'],
    ['Cellular Jail, Port Blair', 'Andaman and Nicobar Islands', 11.6740, 92.7480, 'Culture', 'A colonial prison, now a memorial with an evening light show.'],
    ['Natural Bridge, Neil Island', 'Andaman and Nicobar Islands', 11.8170, 93.0470, 'Nature', 'A rock arch reached at low tide on Shaheed Dweep (Neil).'],
  ] },
  { country: 'India', names: ['Rishikesh', 'Uttarakhand'], picks: [
    ['White-water rafting on the Ganga', 'Uttarakhand', 30.1290, 78.3300, 'Adventure', 'Half-day runs from Shivpuri back to town, roughly September to June.'],
    ['Ganga aarti at Triveni Ghat', 'Uttarakhand', 30.1030, 78.2970, 'Culture', 'An evening river ceremony with lamps and chanting.'],
    ['Beatles Ashram', 'Uttarakhand', 30.1050, 78.3130, 'Culture', 'The ashram the Beatles stayed at in 1968, now covered in murals.'],
    ['Laxman Jhula area', 'Uttarakhand', 30.1270, 78.3290, 'Food', 'Cafés, yoga schools and river views around the suspension bridge.'],
  ] },
  { country: 'United Arab Emirates', names: ['Dubai'], picks: [
    ['Burj Khalifa', 'Dubai', 25.1972, 55.2744, 'Culture', 'The world’s tallest building; book the observation deck ahead.'],
    ['Desert safari', 'Dubai', 24.8200, 55.6800, 'Adventure', 'Dune drives, sandboarding and a camp dinner in the evening.'],
    ['Old Dubai souks and abra ride', 'Dubai', 25.2680, 55.2970, 'Markets', 'Cross the creek by wooden boat to the gold and spice souks.'],
    ['Dubai Fountain', 'Dubai', 25.1975, 55.2796, 'Culture', 'Free evening fountain shows by the Dubai Mall.'],
  ] },
  { country: 'Singapore', names: ['Singapore'], picks: [
    ['Gardens by the Bay', 'Singapore', 1.2816, 103.8636, 'Nature', 'Supertree Grove light show every evening, plus two glass conservatories.'],
    ['Hawker centre dinner', 'Singapore', 1.2803, 103.8448, 'Food', 'Maxwell and Lau Pa Sat are central; cheap local dishes.'],
    ['Sentosa', 'Singapore', 1.2494, 103.8303, 'Beach', 'Island with beaches, Universal Studios and an aquarium.'],
    ['Night Safari', 'Singapore', 1.4021, 103.7880, 'Nature', 'A zoo you visit after dark by tram and on foot.'],
  ] },
  { country: 'Vietnam', names: ['Vietnam', 'Viet Nam'], picks: [
    ['Ha Long Bay cruise', 'Quảng Ninh', 20.9101, 107.1839, 'Nature', 'Limestone islands, a UNESCO World Heritage Site; overnight boats from Hanoi.'],
    ['Hoi An Ancient Town', 'Quảng Nam', 15.8801, 108.3380, 'Culture', 'Lantern-lit old trading port; tailors make clothes in a day or two.'],
    ['Hanoi Old Quarter street food', 'Hanoi', 21.0340, 105.8500, 'Food', 'Phở, bún chả and egg coffee on small stools.'],
    ['Sapa rice terrace trek', 'Lào Cai', 22.3364, 103.8438, 'Trek', 'Walks through hill villages and terraces.'],
    ['Cu Chi Tunnels', 'Ho Chi Minh City', 11.1430, 106.4640, 'Culture', 'Wartime tunnels outside Ho Chi Minh City.'],
  ] },
  { country: 'Nepal', names: ['Nepal'], picks: [
    ['Everest Base Camp trek', 'Koshi Province', 28.0026, 86.8528, 'Trek', 'About 12 days return from Lukla; best in spring and autumn.'],
    ['Paragliding at Sarangkot, Pokhara', 'Gandaki Province', 28.2440, 83.9480, 'Adventure', 'Tandem flights over Phewa Lake with Himalayan views.'],
    ['Kathmandu Durbar Square', 'Bagmati Province', 27.7042, 85.3067, 'Culture', 'Old royal palace square, part of a UNESCO World Heritage Site.'],
    ['Boudhanath Stupa', 'Bagmati Province', 27.7215, 85.3620, 'Temples', 'One of the largest stupas in the world, ringed by monasteries.'],
    ['Chitwan National Park', 'Bagmati Province', 27.5291, 84.3542, 'Nature', 'Jungle safaris; rhinos are common here.'],
  ] },
  { country: 'India', names: ['Meghalaya', 'Shillong', 'Cherrapunji', 'Sohra'], picks: [
    ['Double-decker root bridge, Nongriat', 'Meghalaya', 25.2490, 91.6730, 'Trek', 'A bridge grown from tree roots, about 3,500 steps down from Tyrna.'],
    ['Umngot River, Dawki', 'Meghalaya', 25.1860, 92.0190, 'Nature', 'Boat rides on very clear water near the Bangladesh border.'],
    ['Mawlynnong', 'Meghalaya', 25.2020, 91.9160, 'Culture', 'A tidy village with a living root bridge nearby.'],
    ['Nohkalikai Falls', 'Meghalaya', 25.2750, 91.6860, 'Nature', 'A very tall plunge waterfall near Sohra, fullest in the monsoon.'],
  ] },
  { country: 'India', names: ['Puducherry', 'Pondicherry', 'Pondy'], picks: [
    ['French Quarter', 'Puducherry', 11.9330, 79.8350, 'Culture', 'Yellow colonial houses, bakeries and the seafront promenade.'],
    ['Auroville', 'Tamil Nadu', 12.0070, 79.8106, 'Culture', 'An experimental township; book ahead to see the Matrimandir inside.'],
    ['Surfing at Serenity Beach', 'Puducherry', 11.9670, 79.8480, 'Surfing', 'A beach break north of town with surf schools.'],
    ['Paradise Beach', 'Puducherry', 11.8950, 79.8270, 'Beach', 'A sandbar beach reached by boat from Chunnambar.'],
  ] },
];

const slug = (text: string) => normalize(text).replace(/\s+/g, '-');

function toMustDo(pick: PickRow, country: string): MustDo {
  const [name, region, lat, lng, tag, why] = pick;
  return { id: `wm-${slug(name)}`, name, why, tag, coordinates: [lat, lng], region, country, source: 'wanderme' };
}

// Our hand-picked must-dos for a destination: by its own name first, then by its country
// (a town in Thailand we haven't listed still gets the Thailand list).
export function curatedMustDos(destination: Pick<Destination, 'name' | 'country'> | null | undefined): MustDo[] {
  if (!destination) return [];
  const name = normalize(destination.name); const country = normalize(destination.country);
  const sameCountry = (entry: CuratedDestination) => !country || normalize(entry.country) === country;
  const byName = curated.find(entry => sameCountry(entry) && entry.names.some(n => normalize(n) === name));
  const byCountry = byName ? null : curated.find(entry => country && normalize(entry.country) === country && entry.names.some(n => normalize(n) === country));
  const entry = byName ?? byCountry;
  return entry ? entry.picks.map(pick => toMustDo(pick, entry.country)) : [];
}

export function hasCuratedMustDos(destination: Pick<Destination, 'name' | 'country'> | null | undefined): boolean {
  return curatedMustDos(destination).length > 0;
}

// Our picks first, then Wikivoyage's, skipping anything already listed under a similar name.
export function mergeMustDos(picks: MustDo[], more: MustDo[], limit = 8): MustDo[] {
  const seen = picks.map(pick => normalize(pick.name));
  const extra = more.filter(item => { const key = normalize(item.name); return key && !seen.some(s => s.includes(key) || key.includes(s)); });
  return [...picks, ...extra].slice(0, limit);
}

// A tag becomes the stop's category: built-in where one fits, otherwise its own (e.g. "Surfing").
const tagCategory: Record<MustDoTag, Category> = {
  Beach: 'Beach', Surfing: 'Surfing', Diving: 'Diving', Nature: 'Nature', Trek: 'Nature', Adventure: 'Adventure',
  Food: 'Food', Markets: 'Food', Culture: 'Hidden Gem', Temples: 'Hidden Gem', Nightlife: 'Hidden Gem',
};
export function categoryForTag(tag: MustDoTag, name = ''): Category {
  const category = tagCategory[tag];
  // Wikivoyage listings only say "see" or "do"; let the name decide when it is clearer (a beach, a park).
  return isBuiltInCategory(category) && category === 'Hidden Gem' && name ? categoryForOsm('', name) : category;
}

// One tap: a must-do becomes a stop in the plan, with its line as the "why go" note.
export function mustDoToPlace(item: MustDo, date = ''): Memory {
  return {
    id: crypto.randomUUID(), place: item.name, country: item.country, region: item.region,
    location: [item.region, item.country].filter(Boolean).join(', '), coordinates: item.coordinates,
    category: item.source === 'wikivoyage' ? categoryForOsm('', item.name) : categoryForTag(item.tag, item.name), date, title: '', story: item.why, photo: '', tag: 'Must-do',
  };
}
