import { sendPicture } from "@/lib/sendPicture";

// The picture of a phone notification: the phone fetches it when the notification arrives. Only r2/notify/<uuid>.jpg
// (pictures an admin added to an announcement, meant for everyone). Sent from this address itself, not a redirect to
// R2: Chrome on Android drops a notification picture that sits behind a cross-site redirect. The bucket stays private.
export const dynamic = "force-dynamic";
export const GET = (req: Request) => sendPicture(new URL(req.url).searchParams.get("p") || "");
