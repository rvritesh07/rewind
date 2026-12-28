import { sendPicture } from "@/lib/sendPicture";

// An article's uploaded picture (lib/blogText pictureUrl), at an address robots.txt leaves open.
export const dynamic = "force-dynamic";
export const GET = async (_req: Request, { params }: { params: Promise<{ name: string }> }) => sendPicture(`r2/notify/${(await params).name}`);
