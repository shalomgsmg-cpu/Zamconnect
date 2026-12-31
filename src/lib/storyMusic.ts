export interface StorySong {
  id: string;
  name: string;
  shortName: string;
  url: string;
  genre: string;
}

export const FEATURED_STORY_SONGS: StorySong[] = [
  {
    id: 'happy_vibes',
    name: 'Happy Vibes - Free Beat 1',
    shortName: 'Happy Vibes',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
    genre: 'Upbeat',
  },
  {
    id: 'chill_day',
    name: 'Chill Day - Free Beat 2',
    shortName: 'Chill Day',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
    genre: 'Lofi / Chill',
  },
  {
    id: 'amapiano',
    name: 'Amapiano Style - Free Beat 6',
    shortName: 'Amapiano',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3',
    genre: 'Amapiano',
  },
];

export const ALL_STORY_SONGS: StorySong[] = [
  ...FEATURED_STORY_SONGS,
  {
    id: 'zambia_vibes',
    name: 'Zambia Vibes - Free Beat 5',
    shortName: 'Zambia Vibes',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3',
    genre: 'Afrobeat',
  },
  {
    id: 'afro_beat',
    name: 'Afro Beat - Free Beat 9',
    shortName: 'Afro Beat',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-9.mp3',
    genre: 'Afrobeat',
  },
  {
    id: 'party_time',
    name: 'Party Time - Free Beat 3',
    shortName: 'Party Time',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
    genre: 'Party',
  },
  {
    id: 'love_story',
    name: 'Love Story - Free Beat 4',
    shortName: 'Love Story',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3',
    genre: 'Acoustic / Love',
  },
  {
    id: 'gospel_joy',
    name: 'Gospel Joy - Free Beat 7',
    shortName: 'Gospel Joy',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3',
    genre: 'Gospel',
  },
  {
    id: 'hip_hop_flow',
    name: 'Hip Hop Flow - Free Beat 8',
    shortName: 'Hip Hop Flow',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3',
    genre: 'Hip Hop',
  },
  {
    id: 'slow_jam',
    name: 'Slow Jam - Free Beat 10',
    shortName: 'Slow Jam',
    url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-10.mp3',
    genre: 'R&B / Slow',
  },
];
