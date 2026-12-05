/**
 * Daily home-page hero. Same image for everyone on a given Cairo calendar day, changes at 00:00 Cairo time.
 * To add or remove an image, edit DAILY_HERO_IMAGES only. Use compressed .webp files already in /public.
 * Focal values (percent) keep the subject in frame when the wide photo is cropped: fx/fy on desktop, fxm/fym on phones.
 */
export interface DailyHeroImage {
  src: string;
  alt: string;
  fx: number;
  fy: number;
  fxm: number;
  fym: number;
}

export const DAILY_HERO_IMAGES: readonly DailyHeroImage[] = [
  { src: '/assets/hero-rotation/card-sea-trips.webp', alt: 'Traditional boat on turquoise water above a coral reef, Red Sea', fx: 50, fy: 25, fxm: 40, fym: 25 },
  { src: '/assets/hero-rotation/card-desert-trips.webp', alt: 'Quad bikes crossing desert dunes at sunset near Hurghada', fx: 50, fy: 70, fxm: 70, fym: 70 },
  { src: '/assets/hero-rotation/card-historical.webp', alt: 'Sunlit columns of the Karnak temple in Luxor', fx: 50, fy: 40, fxm: 50, fym: 40 },
  { src: '/assets/hero-rotation/card-horse-riding-beach.webp', alt: 'Horses walking along the shore at sunset', fx: 50, fy: 55, fxm: 45, fym: 55 },
  { src: '/assets/aistudio/wasla_cairo_giza_02.webp', alt: 'Travelers in front of the Giza pyramids', fx: 55, fy: 50, fxm: 62, fym: 50 },
  { src: '/assets/hero-rotation/luxor-temple-facade.webp', alt: 'Luxor Temple pylon, obelisk and avenue of sphinxes', fx: 50, fy: 20, fxm: 50, fym: 20 },
  { src: '/assets/aistudio/wasla_hero_red_sea.webp', alt: 'Boat on turquoise water at the Red Sea coast near Hurghada', fx: 50, fy: 55, fxm: 45, fym: 55 },
  { src: '/assets/aistudio/wasla_super_safari_02_dccb3900.webp', alt: 'Quad bike kicking up sand in the Egyptian desert at sunset', fx: 50, fy: 45, fxm: 45, fym: 45 },
  { src: '/assets/hero-rotation/card-city-tour.webp', alt: 'Hurghada marina promenade at sunset', fx: 50, fy: 60, fxm: 55, fym: 60 },
  { src: '/assets/aistudio/luxor/luxor-hero-v2.webp', alt: 'Traveler with a camera at the Temple of Hatshepsut in Luxor', fx: 40, fy: 22, fxm: 38, fym: 22 },
  { src: '/assets/aistudio/orange-bay/hero-orange-bay.webp', alt: 'Wooden pier over clear turquoise water at Orange Bay', fx: 55, fy: 50, fxm: 55, fym: 50 },
  { src: '/assets/aistudio/wasla_cairo_sphinx_hero.webp', alt: 'Traveler beside the Great Sphinx of Giza', fx: 50, fy: 12, fxm: 70, fym: 12 },
  { src: '/assets/hero-rotation/card-transfers.webp', alt: 'Private van outside a Hurghada resort', fx: 50, fy: 80, fxm: 55, fym: 80 },
  { src: '/assets/hero-rotation/camel-ride.webp', alt: 'Guest and decorated camel resting on a Hurghada beach', fx: 50, fy: 25, fxm: 50, fym: 25 },
  { src: '/assets/aistudio/dolphin-house/hero-dolphin-house.webp', alt: 'Snorkeler swimming beside dolphins at Dolphin House reef', fx: 50, fy: 50, fxm: 50, fym: 50 },
  { src: '/assets/aistudio/wasla_super_safari_03_2ab9d4b4.webp', alt: 'Quad safari convoy crossing golden desert dunes', fx: 45, fy: 55, fxm: 45, fym: 55 },
  { src: '/assets/aistudio/wasla_cairo_giza_16.webp', alt: 'Couple sitting in front of the Giza pyramids at sunset', fx: 50, fy: 50, fxm: 50, fym: 50 },
  { src: '/assets/hero-rotation/horse-riding.webp', alt: 'Horse riders on the shoreline at sunset', fx: 50, fy: 60, fxm: 50, fym: 60 },
  { src: '/assets/aistudio/hula-hula/hero-hula-hula.webp', alt: 'Beach bar and turquoise lagoon on Hula Hula Island', fx: 50, fy: 40, fxm: 50, fym: 40 },
  { src: '/assets/aistudio/wasla_quad_safari_hero_67d5c932.webp', alt: 'Two quad bikes on a desert track near Hurghada', fx: 50, fy: 30, fxm: 40, fym: 30 },
  { src: '/assets/hero-rotation/horse-carriage.webp', alt: 'Horse carriage ride through shallow sea water in Hurghada', fx: 50, fy: 50, fxm: 35, fym: 50 },
  { src: '/assets/aistudio/diving-boat/hero-diving-v2.webp', alt: 'Two divers ready to dive from a boat in the Red Sea', fx: 50, fy: 50, fxm: 50, fym: 50 },
  { src: '/assets/aistudio/wasla_speed_boat_hero_83af983b.webp', alt: 'Private speed boat on turquoise water near Hurghada', fx: 50, fy: 50, fxm: 50, fym: 50 },
];

const MS_PER_DAY = 86_400_000;

/** Number of whole Cairo calendar days since 1970-01-01 for the given instant. */
export function cairoDayNumber(nowMs: number): number {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(nowMs)).split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

export function dailyHeroFor(nowMs: number = Date.now(), images: readonly DailyHeroImage[] = DAILY_HERO_IMAGES): DailyHeroImage {
  return images[((cairoDayNumber(nowMs) % images.length) + images.length) % images.length];
}
