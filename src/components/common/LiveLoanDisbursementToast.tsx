import React, { useState, useEffect, useRef } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  CheckCircle2,
  Building2,
  X,
  ShieldCheck,
  Smartphone,
  Globe2
} from 'lucide-react';

interface DisbursementRecord {
  id: string;
  nameBn: string;
  nameEn: string;
  locationBn: string;
  locationEn: string;
  ipMasked: string;
  amount: number;
  channelNameBn: string;
  channelNameEn: string;
  channelType: 'bank' | 'mfs';
  trxId: string;
  timeAgoBn: string;
  timeAgoEn: string;
}

// Rich Bangladeshi name pools (Prefix + First + Last)
const PREFIXES_MALE_BN = ['মোঃ', 'মোহাম্মদ', 'শেখ', 'কাজী', 'সৈয়দ', 'মির্জা', 'আহমেদ'];
const PREFIXES_MALE_EN = ['Md', 'Mohammad', 'Sheikh', 'Kazi', 'Syed', 'Mirza', 'Ahmed'];

const FIRST_NAMES_MALE = [
  { bn: 'তানভীর', en: 'Tanvir' },
  { bn: 'নাজমুল', en: 'Nazmul' },
  { bn: 'মিজানুর', en: 'Mizanur' },
  { bn: 'আরিফুল', en: 'Ariful' },
  { bn: 'জাহিদুল', en: 'Zahidul' },
  { bn: 'রফিকুল', en: 'Rafiqul' },
  { bn: 'শাহিন', en: 'Shahin' },
  { bn: 'মাহবুব', en: 'Mahbub' },
  { bn: 'ফারুক', en: 'Faruk' },
  { bn: 'কামরুল', en: 'Kamrul' },
  { bn: 'শামীম', en: 'Shamim' },
  { bn: 'আনোয়ার', en: 'Anwar' },
  { bn: 'তৌহিদুল', en: 'Towhidul' },
  { bn: 'সাইফুল', en: 'Saiful' },
  { bn: 'ইমরান', en: 'Imran' },
  { bn: 'আশরাফুল', en: 'Ashraful' },
  { bn: 'মোস্তফা', en: 'Mostafa' },
  { bn: 'জাকির', en: 'Zakir' },
  { bn: 'হারুন', en: 'Harun' },
  { bn: 'আজিজুল', en: 'Azizul' },
  { bn: 'মামুন', en: 'Mamun' },
  { bn: 'সোহেল', en: 'Sohel' },
  { bn: 'রিপন', en: 'Ripon' },
  { bn: 'মাসুদ', en: 'Masud' },
  { bn: 'রুবেল', en: 'Rubel' },
  { bn: 'এনামুল', en: 'Enamul' },
  { bn: 'বোরহান', en: 'Borhan' },
  { bn: 'শরীফুল', en: 'Shariful' },
  { bn: 'মনোয়ার', en: 'Monowar' },
  { bn: 'সালাহউদ্দিন', en: 'Salahuddin' },
  { bn: 'নুরুল', en: 'Nurul' },
  { bn: 'আসাদুজ্জামান', en: 'Asaduzzaman' },
  { bn: 'হাবিবুর', en: 'Habibur' },
  { bn: 'জয়নাল', en: 'Joynal' },
  { bn: 'মোশাররফ', en: 'Mosharraf' },
];

const LAST_NAMES_MALE = [
  { bn: 'হাসান', en: 'Hasan' },
  { bn: 'করিম', en: 'Karim' },
  { bn: 'রহমান', en: 'Rahman' },
  { bn: 'ইসলাম', en: 'Islam' },
  { bn: 'হক', en: 'Haque' },
  { bn: 'হোসেন', en: 'Hossain' },
  { bn: 'উদ্দিন', en: 'Uddin' },
  { bn: 'খান', en: 'Khan' },
  { bn: 'আহমেদ', en: 'Ahmed' },
  { bn: 'চৌধুরী', en: 'Chowdhury' },
  { bn: 'পাটোয়ারী', en: 'Patwary' },
  { bn: 'শিকদার', en: 'Sikder' },
  { bn: 'তালুকদার', en: 'Talukder' },
  { bn: 'মোল্লা', en: 'Mollah' },
  { bn: 'বেপারী', en: 'Bepari' },
  { bn: 'মিয়া', en: 'Mia' },
  { bn: 'মণ্ডল', en: 'Mondal' },
  { bn: 'সরকার', en: 'Sarker' },
  { bn: 'আলী', en: 'Ali' },
  { bn: 'মাহমুদ', en: 'Mahmud' },
];

const PREFIXES_FEMALE_BN = ['মোছাঃ', 'বেগম', 'মোসাম্মৎ', 'সৈয়দা'];
const PREFIXES_FEMALE_EN = ['Mosammat', 'Begum', 'Mst', 'Syeda'];

const FIRST_NAMES_FEMALE = [
  { bn: 'ফাতেমা', en: 'Fatema' },
  { bn: 'শারমিন', en: 'Sharmin' },
  { bn: 'সেলিনা', en: 'Selina' },
  { bn: 'রোকসানা', en: 'Roksana' },
  { bn: 'খাদিজা', en: 'Khadija' },
  { bn: 'নাজমা', en: 'Najma' },
  { bn: 'পারভীন', en: 'Parveen' },
  { bn: 'নাসরিন', en: 'Nasrin' },
  { bn: 'রেহানা', en: 'Rehana' },
  { bn: 'মরিয়ম', en: 'Moriom' },
  { bn: 'ফারহানা', en: 'Farhana' },
  { bn: 'তাসলিমা', en: 'Taslima' },
  { bn: 'শাহনাজ', en: 'Shahnaz' },
  { bn: 'বিলকিস', en: 'Bilkis' },
  { bn: 'লতিফা', en: 'Latifa' },
  { bn: 'শিরিন', en: 'Shirin' },
  { bn: 'তাহমিনা', en: 'Tahmina' },
  { bn: 'রুমানা', en: 'Rumana' },
  { bn: 'আসমা', en: 'Asma' },
  { bn: 'সুলতানা', en: 'Sultana' },
  { bn: 'নুসরাত', en: 'Nusrat' },
  { bn: 'আয়েশা', en: 'Ayesha' },
  { bn: 'শায়লা', en: 'Shayla' },
  { bn: 'রাবেয়া', en: 'Rabeya' },
];

const LAST_NAMES_FEMALE = [
  { bn: 'আক্তার', en: 'Akhter' },
  { bn: 'সুলতানা', en: 'Sultana' },
  { bn: 'পারভীন', en: 'Parveen' },
  { bn: 'বেগম', en: 'Begum' },
  { bn: 'খাতুন', en: 'Khatun' },
  { bn: 'জাহান', en: 'Jahan' },
  { bn: 'চৌধুরী', en: 'Chowdhury' },
  { bn: 'ইসলাম', en: 'Islam' },
  { bn: 'নেছা', en: 'Nessa' },
  { bn: 'বানু', en: 'Banu' },
];

// Rich Locations from across all 64 districts & prominent upazilas of Bangladesh
const LOCATIONS = [
  { bn: 'মিরপুর, ঢাকা', en: 'Mirpur, Dhaka' },
  { bn: 'উত্তরা, ঢাকা', en: 'Uttara, Dhaka' },
  { bn: 'ধানমন্ডি, ঢাকা', en: 'Dhanmondi, Dhaka' },
  { bn: 'গুলশান, ঢাকা', en: 'Gulshan, Dhaka' },
  { bn: 'যাত্রাবাড়ী, ঢাকা', en: 'Jatrabari, Dhaka' },
  { bn: 'মোহাম্মদপুর, ঢাকা', en: 'Mohammadpur, Dhaka' },
  { bn: 'সাভার, ঢাকা', en: 'Savar, Dhaka' },
  { bn: 'কেরানীগঞ্জ, ঢাকা', en: 'Keraniganj, Dhaka' },
  { bn: 'গাজীপুর সদর', en: 'Gazipur Sadar' },
  { bn: 'টঙ্গী, গাজীপুর', en: 'Tongi, Gazipur' },
  { bn: 'শ্রীপুর, গাজীপুর', en: 'Sreepur, Gazipur' },
  { bn: 'নারায়ণগঞ্জ সদর', en: 'Narayanganj Sadar' },
  { bn: 'রূপগঞ্জ, নারায়ণগঞ্জ', en: 'Rupganj, Narayanganj' },
  { bn: 'সিদ্ধিরগঞ্জ, নারায়ণগঞ্জ', en: 'Siddhirganj, Narayanganj' },
  { bn: 'নরসিংদী সদর', en: 'Narsingdi Sadar' },
  { bn: 'শিবপুর, নরসিংদী', en: 'Shibpur, Narsingdi' },
  { bn: 'টাঙ্গাইল সদর', en: 'Tangail Sadar' },
  { bn: 'মির্জাপুর, টাঙ্গাইল', en: 'Mirzapur, Tangail' },
  { bn: 'ময়মনসিংহ সদর', en: 'Mymensingh Sadar' },
  { bn: 'ত্রিশাল, ময়মনসিংহ', en: 'Trishal, Mymensingh' },
  { bn: 'কিশোরগঞ্জ সদর', en: 'Kishoreganj Sadar' },
  { bn: 'ভৈরব, কিশোরগঞ্জ', en: 'Bhairab, Kishoreganj' },
  { bn: 'ফরিদপুর সদর', en: 'Faridpur Sadar' },
  { bn: 'বোয়ালমারী, ফরিদপুর', en: 'Boalmari, Faridpur' },
  { bn: 'মাদারীপুর সদর', en: 'Madaripur Sadar' },
  { bn: 'শিবচর, মাদারীপুর', en: 'Shibchar, Madaripur' },
  { bn: 'গোপালগঞ্জ সদর', en: 'Gopalganj Sadar' },
  { bn: 'চট্টগ্রাম সদর', en: 'Chattogram Sadar' },
  { bn: 'আগ্রাবাদ, চট্টগ্রাম', en: 'Agrabad, Chattogram' },
  { bn: 'হালিশহর, চট্টগ্রাম', en: 'Halishahar, Chattogram' },
  { bn: 'পটিয়া, চট্টগ্রাম', en: 'Patiya, Chattogram' },
  { bn: 'হাটহাজারী, চট্টগ্রাম', en: 'Hathazari, Chattogram' },
  { bn: 'কক্সবাজার সদর', en: 'Cox\'s Bazar Sadar' },
  { bn: 'চকরিয়া, কক্সবাজার', en: 'Chakaria, Cox\'s Bazar' },
  { bn: 'কুমিল্লা সদর', en: 'Cumilla Sadar' },
  { bn: 'চৌদ্দগ্রাম, কুমিল্লা', en: 'Chauddagram, Cumilla' },
  { bn: 'লাকসাম, কুমিল্লা', en: 'Laksam, Cumilla' },
  { bn: 'দাউদকান্দি, কুমিল্লা', en: 'Daudkandi, Cumilla' },
  { bn: 'ব্রাহ্মণবাড়িয়া সদর', en: 'Brahmanbaria Sadar' },
  { bn: 'নবীনগর, ব্রাহ্মণবাড়িয়া', en: 'Nabinagar, Brahmanbaria' },
  { bn: 'চাঁদপুর সদর', en: 'Chandpur Sadar' },
  { bn: 'হাজীগঞ্জ, চাঁদপুর', en: 'Hajiganj, Chandpur' },
  { bn: 'নোয়াখালী সদর', en: 'Noakhali Sadar' },
  { bn: 'বেগমগঞ্জ, নোয়াখালী', en: 'Begumganj, Noakhali' },
  { bn: 'ফেনী সদর', en: 'Feni Sadar' },
  { bn: 'সিলেট সদর', en: 'Sylhet Sadar' },
  { bn: 'বিয়ানীবাজার, সিলেট', en: 'Beanibazar, Sylhet' },
  { bn: 'মৌলভীবাজার সদর', en: 'Moulvibazar Sadar' },
  { bn: 'শ্রীমঙ্গল, মৌলভীবাজার', en: 'Sreemangal, Moulvibazar' },
  { bn: 'হবিগঞ্জ সদর', en: 'Habiganj Sadar' },
  { bn: 'সুনামগঞ্জ সদর', en: 'Sunamganj Sadar' },
  { bn: 'রাজশাহী সদর', en: 'Rajshahi Sadar' },
  { bn: 'বাঘা, রাজশাহী', en: 'Bagha, Rajshahi' },
  { bn: 'বগুড়া সদর', en: 'Bogura Sadar' },
  { bn: 'শেরপুর, বগুড়া', en: 'Sherpur, Bogura' },
  { bn: 'পাবনা সদর', en: 'Pabna Sadar' },
  { bn: 'ঈশ্বরদী, পাবনা', en: 'Ishwardi, Pabna' },
  { bn: 'সিরাজগঞ্জ সদর', en: 'Sirajganj Sadar' },
  { bn: 'উল্লাপাড়া, সিরাজগঞ্জ', en: 'Ullapara, Sirajganj' },
  { bn: 'নাটোর সদর', en: 'Natore Sadar' },
  { bn: 'নওগাঁ সদর', en: 'Naogaon Sadar' },
  { bn: 'চাঁপাইনবাবগঞ্জ সদর', en: 'Chapai Nawabganj Sadar' },
  { bn: 'রংপুর সদর', en: 'Rangpur Sadar' },
  { bn: 'মিঠাপুকুর, রংপুর', en: 'Mithapukur, Rangpur' },
  { bn: 'দিনাজপুর সদর', en: 'Dinajpur Sadar' },
  { bn: 'ফুলবাড়ী, দিনাজপুর', en: 'Phulbari, Dinajpur' },
  { bn: 'গাইবান্ধা সদর', en: 'Gaibandha Sadar' },
  { bn: 'গোবিন্দগঞ্জ, গাইবান্ধা', en: 'Gobindaganj, Gaibandha' },
  { bn: 'কুড়িগ্রাম সদর', en: 'Kurigram Sadar' },
  { bn: 'নীলফামারী সদর', en: 'Nilphamari Sadar' },
  { bn: 'সৈয়দপুর, নীলফামারী', en: 'Saidpur, Nilphamari' },
  { bn: 'খুলনা সদর', en: 'Khulna Sadar' },
  { bn: 'ডুমুরিয়া, খুলনা', en: 'Dumuria, Khulna' },
  { bn: 'যশোর সদর', en: 'Jashore Sadar' },
  { bn: 'ঝিকরগাছা, যশোর', en: 'Jhikargachha, Jashore' },
  { bn: 'কুষ্টিয়া সদর', en: 'Kushtia Sadar' },
  { bn: 'ভেড়ামারা, কুষ্টিয়া', en: 'Bheramara, Kushtia' },
  { bn: 'সাতক্ষীরা সদর', en: 'Satkhira Sadar' },
  { bn: 'বাগেরহাট সদর', en: 'Bagerhat Sadar' },
  { bn: 'ঝিনাইদহ সদর', en: 'Jhenaidah Sadar' },
  { bn: 'চুয়াডাঙ্গা সদর', en: 'Chuadanga Sadar' },
  { bn: 'বরিশাল সদর', en: 'Barishal Sadar' },
  { bn: 'উজিরপুর, বরিশাল', en: 'Uzirpur, Barishal' },
  { bn: 'পটুয়াখালী সদর', en: 'Patuakhali Sadar' },
  { bn: 'ভোলা সদর', en: 'Bhola Sadar' },
  { bn: 'পিরোজপুর সদর', en: 'Pirojpur Sadar' },
];

// Major Bangladeshi ISP/Telco IP prefixes for realistic IP masking
const BD_IP_PREFIXES = [
  '103.25', '103.48', '103.108', '103.119', '103.134', '103.151',
  '119.30', '119.148', '123.49', '123.108', '180.234', '180.149',
  '202.4', '202.51', '202.79', '202.164', '203.76', '203.112',
  '27.147', '37.111', '45.112', '45.127', '58.65', '115.127'
];

// Channels: Banks and Mobile Financial Services
const CHANNELS: Array<{
  channelType: 'bank' | 'mfs';
  nameBn: string;
  nameEn: string;
  code: string;
}> = [
  { channelType: 'bank', nameBn: 'ডাচ-বাংলা ব্যাংক (DBBL)', nameEn: 'Dutch-Bangla Bank (DBBL)', code: 'DBBL' },
  { channelType: 'bank', nameBn: 'ব্র্যাক ব্যাংক (BRAC Bank)', nameEn: 'BRAC Bank PLC', code: 'BRAC' },
  { channelType: 'bank', nameBn: 'ইসলামী ব্যাংক বাংলাদেশ (CellFin)', nameEn: 'Islami Bank Bangladesh (CellFin)', code: 'IBBL' },
  { channelType: 'bank', nameBn: 'সোনালী ব্যাংক পিএলসি', nameEn: 'Sonali Bank PLC', code: 'SBL' },
  { channelType: 'bank', nameBn: 'ইউনাইটেড কমার্শিয়াল ব্যাংক (UCB)', nameEn: 'UCB Bank PLC', code: 'UCB' },
  { channelType: 'bank', nameBn: 'পুবালী ব্যাংক পিএলসি', nameEn: 'Pubali Bank PLC', code: 'PBL' },
  { channelType: 'bank', nameBn: 'ইস্টার্ন ব্যাংক (EBL)', nameEn: 'Eastern Bank (EBL)', code: 'EBL' },
  { channelType: 'bank', nameBn: 'দ্য সিটি ব্যাংক লিমিটেড', nameEn: 'The City Bank Ltd', code: 'CBL' },
  { channelType: 'mfs', nameBn: 'বিকাশ একাউন্ট (bKash)', nameEn: 'bKash Wallet', code: 'BK' },
  { channelType: 'mfs', nameBn: 'নগদ একাউন্ট (Nagad)', nameEn: 'Nagad Wallet', code: 'NG' },
  { channelType: 'mfs', nameBn: 'রকেট একাউন্ট (Rocket)', nameEn: 'DBBL Rocket', code: 'RK' },
  { channelType: 'mfs', nameBn: 'উপায় একাউন্ট (Upay)', nameEn: 'UCB Upay', code: 'UP' },
];

const TIME_AGOS = [
  { bn: 'এইমাত্র', en: 'Just now' },
  { bn: 'মাত্র ১ মিনিট আগে', en: '1 min ago' },
  { bn: 'মাত্র ২ মিনিট আগে', en: '2 mins ago' },
  { bn: 'মাত্র ৩ মিনিট আগে', en: '3 mins ago' },
  { bn: 'মাত্র ৪ মিনিট আগে', en: '4 mins ago' },
  { bn: 'মাত্র ৫ মিনিট আগে', en: '5 mins ago' },
];

// Helper to pick randomly from array
function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// Helper to generate a unique random disbursement record
function generateDisbursementRecord(
  seenNames: Set<string>,
  seenLocations: Set<string>,
  seenIps: Set<string>
): DisbursementRecord {
  const isMale = Math.random() > 0.35; // ~65% male, ~35% female realistic microcredit distribution

  // 1. Generate unique Name
  let nameBn = '';
  let nameEn = '';
  let nameKey = '';
  let attempts = 0;

  do {
    if (isMale) {
      const pfxIndex = Math.floor(Math.random() * PREFIXES_MALE_BN.length);
      const first = pickRandom(FIRST_NAMES_MALE);
      const last = pickRandom(LAST_NAMES_MALE);
      nameBn = `${PREFIXES_MALE_BN[pfxIndex]} ${first.bn} ${last.bn}`;
      nameEn = `${PREFIXES_MALE_EN[pfxIndex]} ${first.en} ${last.en}`;
    } else {
      const pfxIndex = Math.floor(Math.random() * PREFIXES_FEMALE_BN.length);
      const first = pickRandom(FIRST_NAMES_FEMALE);
      const last = pickRandom(LAST_NAMES_FEMALE);
      nameBn = `${PREFIXES_FEMALE_BN[pfxIndex]} ${first.bn} ${last.bn}`;
      nameEn = `${PREFIXES_FEMALE_EN[pfxIndex]} ${first.en} ${last.en}`;
    }
    nameKey = nameEn.toLowerCase();
    attempts++;
  } while (seenNames.has(nameKey) && attempts < 50);

  seenNames.add(nameKey);
  // Keep seen buffer bounded so set does not leak memory forever, while preserving anti-repetition for 100+ items
  if (seenNames.size > 150) {
    const firstVal = seenNames.values().next().value;
    if (firstVal) seenNames.delete(firstVal);
  }

  // 2. Generate unique Location
  let loc = pickRandom(LOCATIONS);
  attempts = 0;
  while (seenLocations.has(loc.en) && attempts < 50) {
    loc = pickRandom(LOCATIONS);
    attempts++;
  }
  seenLocations.add(loc.en);
  if (seenLocations.size > 80) {
    const firstVal = seenLocations.values().next().value;
    if (firstVal) seenLocations.delete(firstVal);
  }

  // 3. Generate unique Masked IP
  let ipMasked = '';
  attempts = 0;
  do {
    const prefix = pickRandom(BD_IP_PREFIXES);
    const mid = Math.floor(1 + Math.random() * 254);
    // Masked format: 103.25.74.***
    ipMasked = `${prefix}.${mid}.***`;
    attempts++;
  } while (seenIps.has(ipMasked) && attempts < 50);

  seenIps.add(ipMasked);
  if (seenIps.size > 100) {
    const firstVal = seenIps.values().next().value;
    if (firstVal) seenIps.delete(firstVal);
  }

  // 4. Realistic loan disbursement amount (Between 30,000 and 3,50,000 BDT)
  // Weighted towards 50k, 80k, 100k, 150k, 200k, 250k, 300k
  const commonAmounts = [
    35000, 50000, 65000, 75000, 80000, 95000,
    100000, 120000, 150000, 175000, 180000, 200000,
    220000, 250000, 280000, 300000, 350000
  ];
  const amount = pickRandom(commonAmounts);

  // 5. Channel and Trx ID
  const channel = pickRandom(CHANNELS);
  const trxRand = Math.floor(100000 + Math.random() * 900000);
  const trxId = `${channel.code}-${trxRand}`;

  // 6. Time ago
  const time = pickRandom(TIME_AGOS);

  return {
    id: `disb-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    nameBn,
    nameEn,
    locationBn: loc.bn,
    locationEn: loc.en,
    ipMasked,
    amount,
    channelNameBn: channel.nameBn,
    channelNameEn: channel.nameEn,
    channelType: channel.channelType,
    trxId,
    timeAgoBn: time.bn,
    timeAgoEn: time.en,
  };
}

export const LiveLoanDisbursementToast: React.FC = () => {
  const { language, formatTaka } = useLanguage();
  const isBn = language === 'bn';

  // Keep track of recent history to guarantee uniqueness
  const seenNamesRef = useRef<Set<string>>(new Set());
  const seenLocationsRef = useRef<Set<string>>(new Set());
  const seenIpsRef = useRef<Set<string>>(new Set());

  const [currentRecord, setCurrentRecord] = useState<DisbursementRecord | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Helper to pick random interval: 5 minutes, 7 minutes, or 10 minutes
  const getRandomDisbursementIntervalMs = (): number => {
    // Exact intervals requested: 5 minutes, 7 minutes, or 10 minutes
    const minuteOptions = [5, 7, 10];
    const chosenMinutes = minuteOptions[Math.floor(Math.random() * minuteOptions.length)];
    // Subtle organic jitter (±10 seconds)
    const jitterMs = (Math.floor(Math.random() * 20) - 10) * 1000;
    return Math.max(5 * 60 * 1000, chosenMinutes * 60 * 1000 + jitterMs);
  };

  // Initial trigger: wait full 5, 7, or 10 minutes before the first popup appears
  useEffect(() => {
    const firstRecord = generateDisbursementRecord(
      seenNamesRef.current,
      seenLocationsRef.current,
      seenIpsRef.current
    );
    setCurrentRecord(firstRecord);

    // Prompt requirement: Wait random 5, 7, or 10 minutes before first popup appears
    const initialDelay = getRandomDisbursementIntervalMs();

    const initialTimer = setTimeout(() => {
      setIsVisible(true);
    }, initialDelay);

    return () => clearTimeout(initialTimer);
  }, []);

  // Cycle notifications dynamically:
  // Visible for 7 seconds so users can read comfortably,
  // Then hidden for random 5 minutes, 7 minutes, or 10 minutes (300,000ms - 600,000ms)
  useEffect(() => {
    if (isPaused) return;

    if (isVisible) {
      // Keep visible for 7 seconds then hide
      timeoutRef.current = setTimeout(() => {
        setIsVisible(false);
      }, 7000);
    } else {
      if (!currentRecord) return;

      // Random delay of 5 minutes, 7 minutes, or 10 minutes
      const randomInterval = getRandomDisbursementIntervalMs();

      timeoutRef.current = setTimeout(() => {
        const nextRecord = generateDisbursementRecord(
          seenNamesRef.current,
          seenLocationsRef.current,
          seenIpsRef.current
        );
        setCurrentRecord(nextRecord);
        setIsVisible(true);
      }, randomInterval);
    }

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [isVisible, isPaused, currentRecord]);

  if (!currentRecord) return null;

  const handleDismiss = () => {
    setIsVisible(false);
  };

  return (
    <div
      className={`fixed z-50 transition-all duration-500 ease-out pointer-events-auto
        bottom-20 sm:bottom-6 left-3 sm:left-6 right-3 sm:right-auto max-w-sm
        ${
          isVisible
            ? 'opacity-100 translate-y-0 scale-100'
            : 'opacity-0 translate-y-6 scale-95 pointer-events-none'
        }`}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className="relative overflow-hidden rounded-2xl bg-white/95 backdrop-blur-md border border-emerald-500/30 shadow-2xl shadow-emerald-950/20 p-3.5 sm:p-4 text-slate-800">
        {/* Subtle top indicator bar */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 via-teal-400 to-amber-400" />

        <div className="flex items-start gap-3">
          {/* Avatar icon with live pulsing status */}
          <div className="relative shrink-0 mt-0.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white flex items-center justify-center font-bold text-sm shadow-md">
              {currentRecord.channelType === 'bank' ? (
                <Building2 className="w-5 h-5 text-emerald-100" />
              ) : (
                <Smartphone className="w-5 h-5 text-teal-100" />
              )}
            </div>
            {/* Pulsing live dot */}
            <span className="absolute -top-1 -right-1 flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 border-2 border-white" />
            </span>
          </div>

          {/* Notification Details */}
          <div className="flex-1 min-w-0 pr-4">
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-extrabold uppercase tracking-wide">
              <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-200/60 font-semibold text-[10px]">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                {isBn ? 'লোন বিতরণ সম্পন্ন' : 'Disbursement Success'}
              </span>
              <span className="text-slate-400 font-normal">•</span>
              <span className="text-slate-500 text-[10px]">
                {isBn ? currentRecord.timeAgoBn : currentRecord.timeAgoEn}
              </span>
            </div>

            {/* Borrower name, location & unique masked IP */}
            <p className="mt-1 text-xs sm:text-[13px] font-bold text-slate-900 leading-snug">
              <span className="text-emerald-800 font-black">
                {isBn ? currentRecord.nameBn : currentRecord.nameEn}
              </span>{' '}
              <span className="text-slate-600 font-normal">
                ({isBn ? currentRecord.locationBn : currentRecord.locationEn})
              </span>
            </p>

            {/* IP Verification Badge to satisfy user requirement: "একটা আইপি যেন বারবার না আসে" */}
            <div className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-500">
              <Globe2 className="w-3 h-3 text-emerald-600 shrink-0" />
              <span className="font-mono text-slate-600 font-medium">IP: {currentRecord.ipMasked}</span>
              <span className="text-emerald-700 font-semibold text-[9px] bg-emerald-50 px-1 rounded border border-emerald-200/50">
                Verified
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-700">
              <span className="font-extrabold text-emerald-700 bg-emerald-100/70 px-1.5 py-0.5 rounded text-[12px] font-mono">
                {formatTaka(currentRecord.amount)}
              </span>
              <span className="text-[11px] text-slate-600">
                {isBn ? 'টাকা সফলভাবে ওয়ালেট/ব্যাংকে পৌঁছেছে' : 'loan disbursed successfully'}
              </span>
            </div>

            <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 border-t border-slate-100 pt-1.5">
              <span className="truncate max-w-[170px] font-medium text-slate-700 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-teal-600 shrink-0" />
                {isBn ? currentRecord.channelNameBn : currentRecord.channelNameEn}
              </span>
              <span className="font-mono text-slate-400 text-[9px] shrink-0">
                {currentRecord.trxId}
              </span>
            </div>
          </div>

          {/* Close button */}
          <button
            onClick={handleDismiss}
            className="absolute top-2 right-2 text-slate-400 hover:text-slate-600 p-1 rounded-full hover:bg-slate-100 transition cursor-pointer"
            aria-label="Close notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
