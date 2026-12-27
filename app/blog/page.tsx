import { InfoPage } from "@/components/Info";
import BlogCards from "@/components/blog/Cards";
import { livePosts } from "@/lib/blog";

export const dynamic = "force-dynamic";
export const metadata = { alternates: { canonical: "/blog" }, title: "Blog: AI for study, exam news and study skills", description: "Clear, checked articles for Indian students: how to study with AI, what changed in your exams, and study methods that research backs." };

export default async function Blog() {
  const list = await livePosts().catch(() => []);
  return (
    <InfoPage title="Blog" lead="How to study with AI, what changed in your exams, and study methods that hold up." help={false}>
      {list.length ? <BlogCards list={list} lead /> : <p className="gd-foot">The first articles are on their way.</p>}
    </InfoPage>
  );
}
