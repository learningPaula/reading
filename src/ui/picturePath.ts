/** Path of a picture copied by `npm run pictures` (OpenMoji 17.0.0 SVG). */
export function picturePath(hexcode: string): string {
  return `${import.meta.env.BASE_URL}pictures/${hexcode}.svg`;
}
