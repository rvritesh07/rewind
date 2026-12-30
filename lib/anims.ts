// Lottie animations for the empty and waiting states, played by components/Anim.tsx. Free under the Lottie Simple
// License (lottiefiles.com), recoloured to the site's ink and yellow: "search not found" and "attachment" by Harshad,
// "No Wifi" by Dheerendra Chaturvedi, bookmark by Bryan Trang; the padlock (suspended account) and the robot that turns out to be a student (quick check) were drawn for Rewind. Each is its own chunk, loaded only where it shows.
export const ANIMS = {
  search: () => import("./anims/search.json"),
  paper: () => import("./anims/paper.json"),
  offline: () => import("./anims/offline.json"),
  save: () => import("./anims/save.json"),
  locked: () => import("./anims/locked.json"),
  check: () => import("./anims/check.json"),
};
export type AnimName = keyof typeof ANIMS;
// the frame shown to visitors who ask for reduced motion
export const STILL: Record<AnimName, number> = { search: 150, paper: 45, offline: 60, save: 49, locked: 0, check: 90 };
