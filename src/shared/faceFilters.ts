/**
 * @file src/shared/faceFilters.ts
 * @description Snapchat-style live funny face, AR prop, warp, and grade filter catalog.
 * Shared across the Camera Recorder, Publish Studio, and illustrated preview thumbnails.
 */

export type FaceFilterCategory = 'all' | 'funny' | 'ar' | 'fx' | 'color';

export type FaceFilterEffectKind =
  | 'none'
  | 'bulge_eyes'
  | 'fisheye'
  | 'alien_stretch'
  | 'wide_mouth'
  | 'clown_nose'
  | 'dog_ears'
  | 'cool_shades'
  | 'heart_eyes'
  | 'royal_crown'
  | 'demon_horns'
  | 'cyber_visor'
  | 'anime_blush'
  | 'halo_angel'
  | 'pixel_face'
  | 'glitch_pop'
  | 'kaleidoscope'
  | 'thermal'
  | 'vhs'
  | 'mirror_twin'
  | 'color_grade';

export interface FaceFilterDef {
  id: string;
  label: string;
  category: Exclude<FaceFilterCategory, 'all'>;
  kind: FaceFilterEffectKind;
  cssFilter: string;
  badgeText?: string;
}

export const FACE_FILTERS: readonly FaceFilterDef[] = [
  { id: 'none', label: 'Original', category: 'color', kind: 'none', cssFilter: 'none' },
  // Funny warp faces
  { id: 'fisheye', label: 'Megamind', category: 'funny', kind: 'fisheye', cssFilter: 'contrast(1.06) saturate(1.12)' },
  { id: 'bulge_eyes', label: 'Big Eyes', category: 'funny', kind: 'bulge_eyes', cssFilter: 'brightness(1.04) saturate(1.1)' },
  { id: 'alien_stretch', label: 'Alien', category: 'funny', kind: 'alien_stretch', cssFilter: 'hue-rotate(68deg) saturate(1.35) contrast(1.12)' },
  { id: 'wide_mouth', label: 'Goofy Wide', category: 'funny', kind: 'wide_mouth', cssFilter: 'contrast(1.05) saturate(1.12)' },
  { id: 'clown_nose', label: 'Clown', category: 'funny', kind: 'clown_nose', cssFilter: 'saturate(1.22) brightness(1.03)' },
  { id: 'mirror_twin', label: 'Twin', category: 'funny', kind: 'mirror_twin', cssFilter: 'contrast(1.05)' },
  // AR Props (Snapchat style)
  { id: 'dog_ears', label: 'Pup', category: 'ar', kind: 'dog_ears', cssFilter: 'brightness(1.05) saturate(1.12)' },
  { id: 'cool_shades', label: 'Shades', category: 'ar', kind: 'cool_shades', cssFilter: 'contrast(1.14) saturate(1.08)' },
  { id: 'heart_eyes', label: 'Hearts', category: 'ar', kind: 'heart_eyes', cssFilter: 'brightness(1.06) saturate(1.18)' },
  { id: 'royal_crown', label: 'Crown', category: 'ar', kind: 'royal_crown', cssFilter: 'sepia(0.1) saturate(1.15) brightness(1.04)' },
  { id: 'demon_horns', label: 'Devil', category: 'ar', kind: 'demon_horns', cssFilter: 'contrast(1.18) saturate(1.25) hue-rotate(-10deg)' },
  { id: 'cyber_visor', label: 'Visor', category: 'ar', kind: 'cyber_visor', cssFilter: 'contrast(1.2) saturate(1.25)' },
  { id: 'anime_blush', label: 'Blush', category: 'ar', kind: 'anime_blush', cssFilter: 'brightness(1.08) contrast(0.96) saturate(1.18)' },
  { id: 'halo_angel', label: 'Angel', category: 'ar', kind: 'halo_angel', cssFilter: 'brightness(1.12) contrast(0.96) saturate(1.06)' },
  // Creative FX
  { id: 'pixel_face', label: 'Pixel', category: 'fx', kind: 'pixel_face', cssFilter: 'contrast(1.16) saturate(1.2)' },
  { id: 'glitch_pop', label: 'Glitch', category: 'fx', kind: 'glitch_pop', cssFilter: 'contrast(1.22) saturate(1.3)' },
  { id: 'kaleidoscope', label: 'Kaleido', category: 'fx', kind: 'kaleidoscope', cssFilter: 'saturate(1.28) contrast(1.1)' },
  { id: 'thermal', label: 'Thermal', category: 'fx', kind: 'thermal', cssFilter: 'contrast(1.5) saturate(2) hue-rotate(175deg)' },
  { id: 'vhs', label: 'VHS 98', category: 'fx', kind: 'vhs', cssFilter: 'contrast(1.14) saturate(0.92) sepia(0.18)' },
  // Cinema grades
  { id: 'vivid_hd', label: 'Vivid HD', category: 'color', kind: 'color_grade', cssFilter: 'contrast(1.12) saturate(1.26) brightness(1.04)' },
  { id: 'warm_2000s', label: '2000s DV', category: 'color', kind: 'color_grade', cssFilter: 'sepia(0.18) saturate(1.22) contrast(1.08) brightness(1.03)' },
  { id: 'golden_hour', label: 'Golden', category: 'color', kind: 'color_grade', cssFilter: 'sepia(0.28) saturate(1.32) brightness(1.06)' },
  { id: 'crisp_bw', label: 'Noir B&W', category: 'color', kind: 'color_grade', cssFilter: 'grayscale(1) contrast(1.28)' },
  { id: 'cool_cinema', label: 'Cinema', category: 'color', kind: 'color_grade', cssFilter: 'contrast(1.14) saturate(0.92) hue-rotate(8deg)' },
];

export function getFaceFilterById(id: string | null | undefined): FaceFilterDef {
  return FACE_FILTERS.find((f) => f.id === id) || FACE_FILTERS[0];
}

export function getFaceFiltersByCategory(category: FaceFilterCategory): FaceFilterDef[] {
  if (category === 'all') return [...FACE_FILTERS];
  return FACE_FILTERS.filter((f) => f.category === category);
}
