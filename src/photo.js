// One shape for every product / category photo on the whole site: 4:5 (portrait).
// The cropper makes photos in exactly this shape and every card, page and thumbnail shows it in the same shape,
// so a photo looks identical (and is never cut) on phones, tablets and PCs.
export const PHOTO_RATIO = 4 / 5
export const PHOTO_LARGE = { w: 1000, h: 1250 }
export const PHOTO_SMALL = { w: 480, h: 600 }
export const MAX_SOURCE_BYTES = 30 * 1024 * 1024 // refuse absurdly large originals before decoding them
