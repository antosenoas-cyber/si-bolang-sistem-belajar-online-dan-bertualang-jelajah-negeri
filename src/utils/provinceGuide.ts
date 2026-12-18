import { ProvinceProfile } from '../types.ts';

interface DefaultGuideMeta {
  name: string;
  title: string;
}

const DEFAULT_GUIDES: Record<string, DefaultGuideMeta> = {
  aceh: { name: 'Teuku Raka', title: 'Pemandu Muda Serambi Mekkah' },
  sumut: { name: 'Uli Sinaga', title: 'Sahabat Danau Toba' },
  sumbar: { name: 'Putri Minang', title: 'Pemandu Rumah Gadang' },
  riau: { name: 'Hang Tuah Kecil', title: 'Sahabat Sungai Siak' },
  kepri: { name: 'Laksamana Dika', title: 'Pemandu Pulau Penyengat' },
  jambi: { name: 'Gadis Pinang', title: 'Sahabat Candi Muaro Jambi' },
  sumsel: { name: 'Kemal Ampera', title: 'Pemandu Sungai Musi' },
  babel: { name: 'Laskar Timah', title: 'Sahabat Pantai Belitung' },
  bengkulu: { name: 'Raflesia Sari', title: 'Pemandu Benteng Marlborough' },
  lampung: { name: 'Siger Bagus', title: 'Sahabat Way Kambas' },
  banten: { name: 'Kang Jawara', title: 'Pemandu Kesultanan Banten' },
  jakarta: { name: 'Abang Dimas', title: 'Sahabat Monas & Betawi' },
  jabar: { name: 'Neng Geulis Citra', title: 'Pemandu Angklung Sunda' },
  jateng: { name: 'Mas Bagus Arjuna', title: 'Sahabat Borobudur' },
  yogya: { name: 'Mbak Sekar', title: 'Pemandu Keraton Yogyakarta' },
  jatim: { name: 'Cak Bromo', title: 'Sahabat Gunung Bromo' },
  bali: { name: 'Bli Made', title: 'Pemandu Pulau Dewata' },
  ntb: { name: 'Lalu Sasak', title: 'Sahabat Rinjani & Mandalika' },
  ntt: { name: 'Nona Komodo', title: 'Pemandu Labuan Bajo' },
  kalbar: { name: 'Ajang Khatulistiwa', title: 'Sahabat Tugu Khatulistiwa' },
  kalteng: { name: 'Bawi Dayak', title: 'Pemandu Sungai Kahayan' },
  kalsel: { name: 'Acil Intan', title: 'Sahabat Pasar Terapung' },
  kaltim: { name: 'Awang Mahakam', title: 'Pemandu Pesut Mahakam' },
  kaltara: { name: 'Tidung Kayan', title: 'Sahabat Utara Borneo' },
  sulut: { name: 'Keke Bunaken', title: 'Pemandu Taman Laut Bunaken' },
  gorontalo: { name: 'Otanaha Budi', title: 'Sahabat Benteng Otanaha' },
  sulteng: { name: 'Tadulako Arif', title: 'Pemandu Lembah Bada' },
  sulbar: { name: 'Sandeq Mira', title: 'Sahabat Perahu Mandar' },
  sulsel: { name: 'Daeng Phinisi', title: 'Pemandu Pantai Losari' },
  sultra: { name: 'Wakatobi Nina', title: 'Sahabat Kepulauan Wakatobi' },
  maluku: { name: 'Bung Ambon', title: 'Pemandu Negeri Rempah' },
  malut: { name: 'Nona Ternate', title: 'Sahabat Pulau Cengkeh' },
  papua: { name: 'Pace Yosua', title: 'Pemandu Teluk Cenderawasih' },
  papuabarat: { name: 'Mace Raja Ampat', title: 'Sahabat Kepala Burung' },
  papuaselatan: { name: 'Sahabat Asmat', title: 'Pemandu Gerbang Merauke' },
  papuatengah: { name: 'Kawan Cartenz', title: 'Pemandu Pegunungan Tengah' },
  papuapegunungan: { name: 'Noken Wamena', title: 'Sahabat Lembah Baliem' },
  papuabaratdaya: { name: 'Bintang Sorong', title: 'Pemandu Raja Ampat' },
};

export interface ResolvedProvinceGuide {
  name: string;
  title: string;
  avatarUrl?: string;
  greeting: string;
  tourTopics: {
    intro: string;
    highlight: string;
    foodAndArt: string;
  };
}

export function resolveProvinceGuide(
  prov: ProvinceProfile,
  studentFirstName?: string
): ResolvedProvinceGuide {
  const fallback = DEFAULT_GUIDES[prov.id] || {
    name: `Sahabat ${prov.name}`,
    title: `Pemandu Wisata ${prov.name}`,
  };
  const name = prov.guideName?.trim() || fallback.name;
  const studentCall = studentFirstName ? ` ${studentFirstName}` : ' Petualang';
  const defaultGreeting = `Halo${studentCall}! Aku ${name}, sahabat barumu di ${prov.name}. Yuk kita jelajahi ${prov.traditionalHouse}, mengenal ${prov.traditionalClothes}, dan mencicipi ${prov.traditionalFood}!`;

  return {
    name,
    title: fallback.title,
    avatarUrl: prov.guideAvatarUrl?.trim() || undefined,
    greeting: prov.guideGreeting?.trim() || defaultGreeting,
    tourTopics: {
      intro: prov.guideGreeting?.trim() || defaultGreeting,
      highlight: `Tahukah kamu? Di ${prov.name} (${prov.capital}), rumah adat kami bernama ${prov.traditionalHouse}, pakaian adatnya ${prov.traditionalClothes}, dan masyarakat di sini berbicara dalam ${prov.localLanguage}.`,
      foodAndArt: `Jangan lupa nikmati ${prov.traditionalFood} setelah menyaksikan ${prov.traditionalDance}! Kami juga menjaga warisan ${prov.traditionalWeapon} sebagai bagian sejarah daerah kami.`,
    },
  };
}
