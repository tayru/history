// Neighbouring photos and a reference to a text alone do not count.
export function hasPhotoSource(o) {
  return Boolean(
    o.pastId || o.regionUrl || o.gallery || o.templeLinks?.length || o.imperialPhotos?.length ||
    o.domophotoBuilding || o.externalPhotos?.length || o.story?.photoLink ||
    o.story?.photoReport || o.story?.sourceHasPhoto
  );
}
