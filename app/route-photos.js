export function isRoutePhoto(photo) {
  return typeof photo === "string" && photo.length <= 64000
    && /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(photo);
}

export function validRoutePhotos(photos) {
  if (!photos || typeof photos !== "object" || Array.isArray(photos)) return false;
  const entries = Object.entries(photos);
  return entries.every(([route, photo]) => route.trim() && route.length <= 120 && isRoutePhoto(photo))
    && entries.reduce((size, [, photo]) => size + photo.length, 0) <= 1000000;
}
