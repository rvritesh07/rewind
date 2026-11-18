"use client";
// Profile photo, WhatsApp style: pick a picture, it's cut to a square, made small (320 px JPEG) and saved in the
// "avatars" bucket under the student's own folder. Removing it brings back the default (the Google photo or the letter).
import type { SupabaseClient, User } from "@supabase/supabase-js";

export const photoOf = (u: User | null | undefined) => (u?.user_metadata?.photo_url as string | undefined) || (u?.user_metadata?.avatar_url as string | undefined);

async function square(file: File, size = 320): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height), c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d")!; g.imageSmoothingQuality = "high";
  g.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, size, size); bmp.close?.();
  return new Promise((ok, bad) => c.toBlob((b) => (b ? ok(b) : bad(new Error("Could not read that picture"))), "image/jpeg", 0.85));
}
const pathOf = (url?: string) => url?.match(/\/avatars\/(.+)$/)?.[1];

export async function setPhoto(sb: SupabaseClient, user: User, file: File): Promise<User> {
  if (!/^image\//.test(file.type)) throw new Error("Please pick a photo");
  const blob = await square(file);
  const path = `${user.id}/${Date.now()}.jpg`;
  const up = await sb.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  if (up.error) throw new Error(up.error.message);
  const url = sb.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  const old = pathOf(user.user_metadata?.photo_url);
  const { data, error } = await sb.auth.updateUser({ data: { photo_url: url } });
  if (error) { await sb.storage.from("avatars").remove([path]); throw new Error(error.message); }
  if (old) await sb.storage.from("avatars").remove([old]);
  return data.user!;
}

export async function removePhoto(sb: SupabaseClient, user: User): Promise<User> {
  const old = pathOf(user.user_metadata?.photo_url);
  const { data, error } = await sb.auth.updateUser({ data: { photo_url: null } });
  if (error) throw new Error(error.message);
  if (old) await sb.storage.from("avatars").remove([old]);
  return data.user!;
}
