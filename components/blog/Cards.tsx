import Link from "@/components/Link";
import Doodle from "@/components/Doodle";
import Pic from "@/components/Pic";
import { postDate, postImage, type PostCard } from "@/lib/blogPost";
import "./blog.css";

/** Articles as cards: picture, topic, title, one line. `lead` makes the first one large (the blog's own page). */
export default function BlogCards({ list, lead = false }: { list: PostCard[]; lead?: boolean }) {
  return <ul className={`bl-cards${lead ? " lead" : ""}`}>{list.map((p, i) => (
    <li key={p.slug}><Link href={`/blog/${p.slug}`}>
      <Pic src={postImage(p.image)} width={1200} height={675} loading={lead && !i ? "eager" : "lazy"} lost={<span className="bl-lost"><Doodle d="paint" /></span>} />
      <span className="bl-meta">{p.topic} · {postDate(p.publish_at)}</span><b>{p.title}</b><small>{p.description}</small>
    </Link></li>))}</ul>;
}
